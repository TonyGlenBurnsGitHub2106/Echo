<#
.SYNOPSIS
    Brings Echo up to date: pull, download the newest release, database, restart. Story 5653.

.DESCRIPTION
      1. Finds the newest Echo release on GitHub and checks its SIGNATURE against the release key this
         Echo trusts (config\release-public-key.xml; Story 5653 / Story 5765, audit fence-4). An unsigned
         release, or one signed by any other key, is refused and nothing is changed. The first time, the
         key that came with this Echo (scripts\release-public-key.xml) is pinned there and that is said.
         A release that is not newer than the running Echo is refused too, unless -Force.
      2. Moves this folder (a git clone) to the release's own commit and no further, so the scripts this
         update runs are the ones that came with the signed release -- never whatever was pushed since
         (skipped with -NoPull, or when this folder is not a git clone). One that cannot fast-forward
         stops here and changes nothing.
      3. Downloads the release's echo.jar into target\download and checks its sha256 (the signed one).
         Nothing is compiled, so this computer needs no JDK or Maven for it. If this Echo already runs
         that program and step 2 brought nothing new, it says "already up to date" and stops (-Force
         goes on anyway).
      4. Backs the database up first (scripts\Backup-EchoDatabase.ps1), unless -NoBackup.
      5. scripts\Install-EchoDatabase.ps1 -- new tables, procedures and triggers. Rows are kept.
      6. Stops Echo, moves the old target\echo.jar to target\previous\, puts the new one in its
         place and starts Echo. If the new one does not answer, the old one is put back and started.

    -Build compiles from source instead of downloading (the old way; needs a JDK). It does a plain
    git pull and checks no signature: it is for the development computer, never the work one.
    -TrustNewKey (at the keyboard only; Settings -> Update Echo never passes it) replaces the key this
    Echo trusts with the one on GitHub -- only for when the publishing key was really replaced.
    Every run writes logs\update-<date>.log and logs\update-state.json, which Settings -> Update Echo
    reads to show how the update went.

    Uses the SQL Server and Java the installer recorded in config\echo-install.json.
#>
[CmdletBinding()]
param(
    [switch]$NoPull,
    [switch]$NoBackup,
    [switch]$Build,
    [switch]$Force,
    # Story 5653 / Story 5765 (audit fence-4): trust the release key now on GitHub instead of the pinned one.
    [switch]$TrustNewKey,
    [string]$AdminSqlUser,
    [string]$AdminSqlPassword
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'EchoCommon.ps1')
$info = Read-EchoInstall $root

# ---- progress for Settings -> Update Echo (Story 5653) ------------------------------------------
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$statePath = Join-Path $logDir 'update-state.json'
$startedAt = (Get-Date).ToString('s')
$logName = "update-$stamp.log"
$releaseTag = ''

function Write-UpdateState([string]$State, [string]$Message) {
    $s = [ordered]@{
        state    = $State
        message  = $Message
        started  = $startedAt
        finished = $(if ($State -eq 'running') { '' } else { (Get-Date).ToString('s') })
        pid      = [string]$PID
        log      = $logName
        release  = $releaseTag
    }
    [IO.File]::WriteAllText($statePath, ($s | ConvertTo-Json))
}

# One update at a time.
if (Test-Path $statePath) {
    try {
        $prev = Get-Content $statePath -Raw | ConvertFrom-Json
        if ($prev.state -eq 'running' -and $prev.pid -and [int]$prev.pid -ne $PID -and (Get-Process -Id ([int]$prev.pid) -ErrorAction SilentlyContinue)) {
            throw "An update is already running (process $($prev.pid)). Let it finish first."
        }
    } catch [System.ArgumentException] { }
}

# Story 5653: check before anything changes that this window may stop Echo (Tony, 2026-10-26:
# "The script should tell me that I am not running as admin, not fail because I did not.").
$lockedBy = Get-EchoProcessNeedingAdmin $root
if ($lockedBy) {
    Write-Host ''
    Write-Host "Echo is running as administrator (process $lockedBy), and this window is not." -ForegroundColor Yellow
    Write-Host 'Nothing was changed. Close this window, right-click update-echo.cmd and choose' -ForegroundColor Yellow
    Write-Host '"Run as administrator".' -ForegroundColor Yellow
    exit 2
}

# Windows can hold a jar for a moment after its Java has gone; try a move for a few seconds.
function Move-EchoFile([string]$From, [string]$To) {
    for ($try = 1; ; $try++) {
        try { Move-Item -Path $From -Destination $To -ErrorAction Stop; return }
        catch { if ($try -ge 20) { throw "Could not move $From to $To -- $($_.Exception.Message)" }; Start-Sleep -Milliseconds 500 }
    }
}

$transcribing = $false
$echoStopped = $false
$previous = $null
if ($AdminSqlPassword) { $logName = '' }   # never write a password into a log
else { Start-Transcript -Path (Join-Path $logDir $logName) | Out-Null; $transcribing = $true }
Write-UpdateState 'running' 'Updating Echo.'

$exitCode = 0
try {
    $isClone = Test-Path (Join-Path $root '.git')
    $sql = @{ SqlServer = $info.sqlServer; Database = $info.database }
    if ($AdminSqlUser) { $sql.SqlUser = $AdminSqlUser; $sql.SqlPassword = $AdminSqlPassword }
    $jar = Join-Path $root 'target\echo.jar'

    if ($Build) {
        # Story 5653 / Story 5765 (audit fence-4): the development path keeps the plain pull (no signature).
        if (-not $NoPull -and $isClone) {
            Write-Host '== git pull'
            $out = & cmd /c "git -C `"$root`" pull --ff-only 2>&1"
            $out | ForEach-Object { Write-Host "  $_" }
            if ($LASTEXITCODE -ne 0) { throw 'git pull could not fast-forward. Nothing was changed; sort out the local changes first.' }
        }
        # Story 7012: the Startup shortcut follows Settings -> Start with Windows (on unless switched off), so an
        # update makes a missing one and never undoes the choice. (5653: it also repoints an old start-echo.cmd one.)
        try { Write-Host "  $(Sync-EchoStartupShortcut $root)" } catch { Write-Host "  could not check the Startup shortcut: $($_.Exception.Message)" -ForegroundColor Yellow }
        if (-not $NoBackup) { Write-Host '== backup'; & (Join-Path $PSScriptRoot 'Backup-EchoDatabase.ps1') @sql }
        Write-Host '== database'
        & (Join-Path $PSScriptRoot 'Install-EchoDatabase.ps1') @sql
        Write-Host '== build and restart'
        & (Join-Path $PSScriptRoot 'Stop-Echo.ps1')
        $echoStopped = $true
        Invoke-EchoBuild -Root $root -JavaHome $info.javaHome
        & (Join-Path $PSScriptRoot 'Start-Echo.ps1')
        Write-UpdateState 'done' 'Echo was built from source and restarted.'
    } else {
        # ---- Story 5653 / Story 5765 (audit fence-4): only a release signed by the trusted key ----------
        Write-Host '== release key'
        if ($TrustNewKey) {
            if (-not $isClone) { throw '-TrustNewKey reads the key from GitHub, and this folder is not a git clone. Nothing was changed.' }
            $trusted = Get-EchoUpstreamPublicKey $root
            Write-Host "  -TrustNewKey: checking this update against GitHub's release key $(Get-EchoKeyFingerprint $trusted)" -ForegroundColor Yellow
        } else {
            $trusted = Initialize-EchoReleaseTrust $root
            if (-not $trusted) { throw 'This Echo has no release key to check updates against (scripts\release-public-key.xml is missing). Nothing was changed.' }
        }
        Write-Host '== newest release'
        $release = Get-EchoLatestRelease (Get-EchoGitHubRepo $root)
        $releaseTag = $release.Tag
        Write-Host "  release $($release.Tag) (Echo $($release.Version))"
        Assert-EchoReleaseSigned $release $trusted
        if ($TrustNewKey) { Save-EchoPinnedPublicKey $root $trusted }   # only once a release has proved it
        $sameProgram = (Get-EchoFileSha256 $jar) -eq $release.Sha256
        if (-not $sameProgram) {
            $runningVersion = Get-EchoJarVersion $jar
            $ran = Read-EchoRelease $root
            if (-not $runningVersion -and $ran -and $ran.version) { $runningVersion = [string]$ran.version }
            Assert-EchoReleaseIsNewer $release $runningVersion -Force:$Force
        }
        # The clone goes to the signed release's commit, so the scripts below are that release's.
        $pulledSomething = $false
        if (-not $NoPull -and $isClone) {
            Write-Host '== the scripts of that release'
            $pulledSomething = [bool](Move-EchoCloneToCommit $root $release.Commit)
        }
        # Story 7012: the Startup shortcut follows Settings -> Start with Windows (on unless switched off), so an
        # update makes a missing one and never undoes the choice. (5653: it also repoints an old start-echo.cmd one.)
        try { Write-Host "  $(Sync-EchoStartupShortcut $root)" } catch { Write-Host "  could not check the Startup shortcut: $($_.Exception.Message)" -ForegroundColor Yellow }
        if ($sameProgram -and -not $pulledSomething -and -not $Force) {
            $ran = Read-EchoRelease $root
            if (-not $ran -or -not $ran.version) { Write-EchoRelease $root $release }
            Write-Host "Echo is already up to date (release $($release.Tag))." -ForegroundColor Green
            Write-UpdateState 'uptodate' "Echo is already up to date (release $($release.Tag)). Nothing was changed."
        } else {
            $download = if ($sameProgram) { $null } else { Get-EchoReleaseJar -Root $root -Release $release }

            if (-not $NoBackup) { Write-Host '== backup'; & (Join-Path $PSScriptRoot 'Backup-EchoDatabase.ps1') @sql }
            Write-Host '== database'
            & (Join-Path $PSScriptRoot 'Install-EchoDatabase.ps1') @sql

            Write-Host '== restart'
            & (Join-Path $PSScriptRoot 'Stop-Echo.ps1')
            $echoStopped = $true
            if ($download) {
                if (Test-Path $jar) {
                    $prevDir = Join-Path $root 'target\previous'
                    New-Item -ItemType Directory -Force $prevDir | Out-Null
                    $previous = Join-Path $prevDir "echo-$stamp.jar"
                    Move-EchoFile $jar $previous
                    Write-Host "  the old program is kept as $previous"
                }
                Move-EchoFile $download $jar
            }
            $started = $true
            try { & (Join-Path $PSScriptRoot 'Start-Echo.ps1') } catch { Write-Host "  $($_.Exception.Message)" -ForegroundColor Red; $started = $false }
            if ($started) {
                try { $h = Invoke-RestMethod -Uri "http://127.0.0.1:$($info.port)/api/system/health" -TimeoutSec 5; $started = [bool]$h.ok }
                catch { $started = $false }
            }
            if (-not $started -and $previous) {
                Write-Host '== the new Echo did not start; putting the old one back' -ForegroundColor Yellow
                & (Join-Path $PSScriptRoot 'Stop-Echo.ps1')
                Move-EchoFile $jar (Join-Path (Split-Path $previous) "echo-$($release.Tag)-did-not-start-$stamp.jar")
                Move-EchoFile $previous $jar
                $previous = $null
                & (Join-Path $PSScriptRoot 'Start-Echo.ps1')
                throw "Release $($release.Tag) did not start, so the program you had is back and running. See logs\echo.log."
            }
            if (-not $started) { throw 'Echo did not answer after the restart. See logs\echo.log.' }
            Write-EchoRelease $root $release
            Write-Host "Echo is up to date (release $($release.Tag))." -ForegroundColor Green
            Write-UpdateState 'done' "Echo is updated to release $($release.Tag) and running."
        }
    }
} catch {
    Write-Host "Update failed: $($_.Exception.Message)" -ForegroundColor Red
    $why = $_.Exception.Message
    # Never leave Echo down: if this run stopped it and it is not running, start what is there
    # (the old program, put back first if it was already moved aside).
    if ($echoStopped -and @(Get-EchoProcess $root).Count -eq 0) {
        try {
            if (-not (Test-Path $jar) -and $previous -and (Test-Path $previous)) { Move-EchoFile $previous $jar }
            Write-Host '== starting Echo again' -ForegroundColor Yellow
            & (Join-Path $PSScriptRoot 'Start-Echo.ps1')
            $why += ' Echo was started again.'
        } catch { $why += " Echo could not be started again ($($_.Exception.Message)) -- run start-echo.cmd." }
    }
    Write-UpdateState 'failed' $why
    # Story 7044: a failed update leaves a notification in Echo's Reading Nook, unless the step that failed already
    # wrote a fuller one (Move-EchoCloneToCommit names the files or commits it found).
    if ($why -notmatch 'Reading Nook') {
        Write-EchoNotification $root 'Update Echo failed' ("Update Echo did not finish.`n`n## Why`n`n$why`n`n" +
            "## Where to look`n`nThis run's log is in the Echo folder under logs\ (the newest update-*.log). Settings, Update Echo shows the end of it.")
    }
    $exitCode = 1
} finally {
    if ($transcribing) { Stop-Transcript | Out-Null }
}
exit $exitCode
