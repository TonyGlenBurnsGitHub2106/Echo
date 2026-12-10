# Install-AgentSkills.ps1 -- copy Echo's agent skills into the local agent's skills folder (Story 7000, 2026-12-07).
#
# Tony: Rex "needs skills such that he can just do things in echo". The skills live in this repo
# (agent-skills\), so Update Echo brings the newest; this script puts them where the agent loads them and
# fills in this machine's facts (Echo folder, address, SQL Server instance, database) from config\.
#
#   install-agent-skills.cmd                       (default: %USERPROFILE%\.copilot)
#   .\scripts\Install-AgentSkills.ps1 -AgentHome "$env:USERPROFILE\.copilot" [-NoRetire] [-NoInstructions]
#
# What it does:
#   1. copies agent-skills\<skill>\ to <AgentHome>\skills\<skill>\ (overwrites those skills, nothing else),
#      replacing {{ECHO_HOME}} {{ECHO_URL}} {{SQL_SERVER}} {{DATABASE}} in every .md;
#   2. moves the retired skill "echo" (if there) to <AgentHome>\skills-retired\echo-<stamp> -- moved, never deleted;
#   3. puts the keyword table into <AgentHome>\copilot-instructions.md between its markers (replaced if there);
#   4. says whether the key variables ECHO_CLIENT(_KEY), LEO_CLIENT(_KEY) and LEO_URL are set (it never prints a key).
param(
    [string]$AgentHome = (Join-Path $env:USERPROFILE '.copilot'),
    [switch]$NoRetire,
    [switch]$NoInstructions
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'agent-skills'
if (-not (Test-Path $src)) { throw "No agent-skills folder in $root. Run Update Echo first." }

# This machine's facts.
$port = 8770; $sql = ''; $db = 'Echo'
$cfg = Join-Path $root 'config\echo-install.json'
if (Test-Path $cfg) {
    $j = Get-Content $cfg -Raw | ConvertFrom-Json
    if ($j.port) { $port = [int]$j.port }
    if ($j.sqlServer) { $sql = [string]$j.sqlServer }
    if ($j.database) { $db = [string]$j.database }
} else {
    Write-Host "No config\echo-install.json: is Echo installed here? Using port 8770 and database Echo." -ForegroundColor Yellow
}
$url = "http://127.0.0.1:$port"
Write-Host "Echo folder: $root"
Write-Host "Echo address: $url"
Write-Host ("SQL Server: {0}   database: {1}" -f $(if ($sql) { $sql } else { '(unknown)' }), $db)

$skillsDir = Join-Path $AgentHome 'skills'
New-Item -ItemType Directory -Force -Path $skillsDir | Out-Null

# 2. retire the old overlapping skill (moved, never deleted)
if (-not $NoRetire) {
    foreach ($old in @('echo')) {
        $p = Join-Path $skillsDir $old
        if (Test-Path $p) {
            $dest = Join-Path $AgentHome ("skills-retired\{0}-{1}" -f $old, (Get-Date -Format 'yyyyMMdd-HHmmss'))
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
            Move-Item -Path $p -Destination $dest
            Write-Host "Retired skill '$old' -> $dest (moved; echo-check replaces it)" -ForegroundColor Yellow
        }
    }
}

# 1. copy the skills, filling in the facts
foreach ($dir in Get-ChildItem $src -Directory) {
    $to = Join-Path $skillsDir $dir.Name
    New-Item -ItemType Directory -Force -Path $to | Out-Null
    foreach ($f in Get-ChildItem $dir.FullName -File) {
        $target = Join-Path $to $f.Name
        if ($f.Extension -eq '.md') {
            $t = [IO.File]::ReadAllText($f.FullName)
            $t = $t.Replace('{{ECHO_HOME}}', $root).Replace('{{ECHO_URL}}', $url).Replace('{{DATABASE}}', $db)
            if ($sql) { $t = $t.Replace('{{SQL_SERVER}}', $sql) }
            [IO.File]::WriteAllText($target, $t, (New-Object System.Text.UTF8Encoding($false)))
        } else {
            Copy-Item -Path $f.FullName -Destination $target -Force
        }
    }
    Write-Host "Installed skill $($dir.Name)"
}

# 3. the keyword table in the always-loaded instructions
if (-not $NoInstructions) {
    $snippet = [IO.File]::ReadAllText((Join-Path $src 'copilot-instructions-echo.md')).TrimEnd()
    $inst = Join-Path $AgentHome 'copilot-instructions.md'
    $text = if (Test-Path $inst) { [IO.File]::ReadAllText($inst) } else { '' }
    $start = '<!-- echo-skills:start'; $end = '<!-- echo-skills:end -->'
    $a = $text.IndexOf($start); $b = $text.IndexOf($end)
    # Story 7032 (from Rex, 2026-12-09): a start marker with no end marker after it used to fall through
    # to "append", leaving TWO keyword tables. Now that case writes nothing and says why, so the agent's
    # own text is never guessed at. Before any rewrite, the old file is copied aside (never deleted).
    $write = $true
    if ($a -ge 0 -and $b -gt $a) {
        $text = $text.Substring(0, $a) + $snippet + $text.Substring($b + $end.Length)
    } elseif ($a -ge 0) {
        $write = $false
        Write-Warning ("$inst has the line '$start' but no '$end' after it. Left it untouched. " +
            "Put '$end' back at the end of the Echo block (or remove the block), then run this again.")
    } else {
        $text = $text.TrimEnd() + "`r`n`r`n" + $snippet + "`r`n"
    }
    if ($write) {
        if (Test-Path $inst) {
            $bak = "$inst.bak-" + (Get-Date -Format 'yyyyMMdd-HHmmss')
            Copy-Item -LiteralPath $inst -Destination $bak
            Write-Host "Saved the old instructions as $bak"
        }
        [IO.File]::WriteAllText($inst, $text, (New-Object System.Text.UTF8Encoding($false)))
        Write-Host "Keyword table is in $inst"
    }
}

# 4. the keys live in user environment variables (Rex, 2026-12-07: never copy a key to disk). Checked, never shown.
# Story 7063: LEO_URL (Leonardo's address) joins the keys: it is not written in the public repository.
foreach ($v in @('ECHO_CLIENT', 'ECHO_CLIENT_KEY', 'LEO_CLIENT', 'LEO_CLIENT_KEY', 'LEO_URL')) {
    if ([Environment]::GetEnvironmentVariable($v, 'User')) { Write-Host "Set: $v" }
    else { Write-Host "MISSING user environment variable: $v" -ForegroundColor Yellow }
}
Write-Host "Done. Start a new agent session so it loads the skills."
