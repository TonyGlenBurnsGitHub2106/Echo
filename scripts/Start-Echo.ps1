<#
.SYNOPSIS
    Starts Echo in the background and waits until it answers. Story 5653, Story 7012.

.DESCRIPTION
    Runs target\echo.jar with the Java the installer chose (config\echo-install.json), from this
    folder, with no console window (javaw). What Echo writes goes to logs\echo.log. If Echo is
    already running, says so and does nothing.

    Story 7012 (Echo was down after every restart at work):
      - The Startup shortcut is made to agree with Settings -> Start with Windows (on unless switched off),
        so the first start after an update makes a shortcut that was never there.
      - Before starting, it waits for SQL Server: on this computer, for its service to be running and
        listening; after a sign-in (-AtLogon) for up to 5 minutes, by hand 90 seconds.
      - A SQL Server on a port of its own choosing (dynamic) can move after a restart. The port is read
        again each start and config\application-local.properties is put right when it moved.
      - Every start is written to logs\start.log, and the last one to logs\start-state.json (Settings shows
        it). Echo up but its database not answering is a failure, not a success.
#>
[CmdletBinding()]
param(
    [int]$WaitSeconds = 90,
    [switch]$AtLogon,
    [int]$SqlWaitSeconds = 0
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'EchoCommon.ps1')

$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$startLog = Join-Path $logDir 'start.log'
$started = Get-Date
$facts = [ordered]@{ sqlWaitSeconds = 0; sqlPort = $null; portMoved = $false }
if ($SqlWaitSeconds -le 0) { $SqlWaitSeconds = if ($AtLogon) { 300 } else { 90 } }

# Story 7012: one line per step, kept short (the last 500 lines once it passes 1000).
function Write-StartLog([string]$Text) {
    try {
        Add-Content -Path $startLog -Value ("{0}  {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Text) -Encoding ASCII
        $lines = @(Get-Content $startLog)
        if ($lines.Count -gt 1000) { Set-Content -Path $startLog -Value $lines[-500..-1] -Encoding ASCII }
    } catch { }
}
# Story 7012: the last start, for Settings -> Start with Windows. result: up | already | database-down | slow | failed
function Write-StartState([string]$Result, [string]$Message) {
    try {
        $s = [ordered]@{
            when = $started.ToString('yyyy-MM-ddTHH:mm:ss'); result = $Result; message = $Message
            atLogon = [bool]$AtLogon; sqlWaitSeconds = $facts.sqlWaitSeconds; sqlPort = $facts.sqlPort; portMoved = $facts.portMoved
        }
        ($s | ConvertTo-Json) | Set-Content -Path (Join-Path $logDir 'start-state.json') -Encoding ASCII
    } catch { }
}
function Stop-Start([string]$Result, [string]$Message) {
    Write-StartLog "FAILED ($Result): $Message"
    Write-StartState $Result $Message
    throw $Message
}

Write-StartLog ("start " + $(if ($AtLogon) { '(at sign-in)' } else { '(by hand or by an update)' }) + " as $([Security.Principal.WindowsIdentity]::GetCurrent().Name)")

$info = Read-EchoInstall $root
$jar = Join-Path $root 'target\echo.jar'
if (-not (Test-Path $jar)) { Stop-Start 'failed' 'target\echo.jar is missing -- run install.cmd (or update-echo.cmd) to build it.' }

# Story 7012: the shortcut follows the choice (a missing one is made, so one update fixes a machine that never had it).
try { Write-StartLog (Sync-EchoStartupShortcut $root) } catch { Write-StartLog "could not check the Startup shortcut: $($_.Exception.Message)" }

$running = @(Get-EchoProcess $root)
if ($running.Count -gt 0) {
    Write-Host "Echo is already running (process $($running[0].ProcessId)) on http://localhost:$($info.port)"
    Write-StartLog "already running (process $($running[0].ProcessId))"
    Write-StartState 'already' "Echo was already running (process $($running[0].ProcessId))."
    return
}

# ---- Story 7012: wait for SQL Server, and find its port again ----------------------------------------
$localProps = Join-Path $root 'config\application-local.properties'
$sqlStart = Get-Date
$sqlDeadline = $sqlStart.AddSeconds($SqlWaitSeconds)
try {
    $instance = Get-EchoLocalInstanceFor ([string]$info.sqlServer)
    if ($instance) {
        $svc = Get-Service -Name $instance.Service -ErrorAction SilentlyContinue
        if ($svc -and $svc.StartType -ne 'Automatic' -and $svc.Status -ne 'Running') {
            Write-StartLog "WARNING: the SQL Server service $($instance.Service) is set to start $($svc.StartType), so it does not start with Windows and Echo cannot reach its database. Set it to Automatic in Services (needs administrator once)."
        } elseif ($svc -and $svc.Status -ne 'Running') {
            Write-StartLog "waiting for the SQL Server service $($instance.Service) to start"
            while ((Get-Date) -lt $sqlDeadline) {
                Start-Sleep -Seconds 3
                $svc.Refresh()
                if ($svc.Status -eq 'Running') { break }
            }
            Write-StartLog "SQL Server service: $($svc.Status) after $([int]((Get-Date) - $sqlStart).TotalSeconds) s"
        }
        $port = Get-EchoLocalSqlPort ([string]$info.sqlServer)
        if ($port -and (Test-Path $localProps)) {
            $lines = @(Get-Content $localProps)
            $changed = $false
            for ($i = 0; $i -lt $lines.Count; $i++) {
                if ($lines[$i] -match '^(spring\.datasource\.url=jdbc:sqlserver://[^:;/]+):(\d+)(;.*)$' -and [int]$Matches[2] -ne $port) {
                    Write-StartLog "SQL Server now listens on port $port, not $($Matches[2]) (a dynamic port moved): Echo's settings now say $port"
                    $lines[$i] = "$($Matches[1]):$port$($Matches[3])"
                    $changed = $true
                }
            }
            if ($changed) { [IO.File]::WriteAllLines($localProps, $lines); $facts.portMoved = $true }
        }
    }
    # Whatever the server, wait for it to listen on the port Echo's settings name.
    $url = (@(Get-Content $localProps -ErrorAction SilentlyContinue) | Where-Object { $_ -match '^spring\.datasource\.url=' } | Select-Object -First 1)
    if ($url -match '^spring\.datasource\.url=jdbc:sqlserver://([^:;/]+):(\d+)') {
        $sqlHost = $Matches[1]; $sqlPort = [int]$Matches[2]
        $facts.sqlPort = $sqlPort
        $listening = Test-EchoTcpPort $sqlHost $sqlPort
        if (-not $listening) {
            Write-StartLog "waiting for SQL Server to answer on ${sqlHost}:$sqlPort"
            while (-not $listening -and (Get-Date) -lt $sqlDeadline) {
                Start-Sleep -Seconds 3
                $listening = Test-EchoTcpPort $sqlHost $sqlPort
            }
        }
        $facts.sqlWaitSeconds = [int]((Get-Date) - $sqlStart).TotalSeconds
        if ($listening) { Write-StartLog "SQL Server answers on ${sqlHost}:$sqlPort (waited $($facts.sqlWaitSeconds) s)" }
        else { Write-StartLog "WARNING: SQL Server did not answer on ${sqlHost}:$sqlPort within $SqlWaitSeconds s; starting Echo anyway (it keeps trying)" }
    }
} catch {
    Write-StartLog "could not check SQL Server: $($_.Exception.Message)"
}

# Story 5653 / Story 5765 (audit fences 4 and 5): before Echo reads its settings, make sure it has a login
# vault key (so passwords are stored encrypted) and a pinned release key (so updates are checked). Both are
# made once and kept; neither ever stops Echo from starting.
try { $null = Initialize-EchoLoginVault $root } catch { Write-Warning "The login vault key could not be checked: $($_.Exception.Message)" }
try { $null = Initialize-EchoReleaseTrust $root } catch { Write-Warning "The release key could not be checked: $($_.Exception.Message)" }
# Story 7147: config\ holds the keys; lock it to the person, SYSTEM and Administrators once (here, so an update
# brings it without a new install). Never stops Echo from starting.
try {
    $locked = Protect-EchoConfigFolder $root
    if ($locked) { Write-StartLog $locked }
    # Usually because install.cmd made config\ as administrator: a normal start may not change it. Say so once.
    $told = Join-Path $root 'logs\config-lock-told.txt'
    if ($locked -and $locked.StartsWith('config could not') -and -not (Test-Path $told)) {
        Write-EchoNotification $root 'Echo: one step to lock the config folder' ("Echo keeps its keys in the **config** folder. Since 1.73.1 it locks that folder so only you, Windows and administrators can open it, but this start was not allowed to (the folder was made by an administrator).`n`n**Do this once:** right-click **lock-config.cmd** in the Echo folder and choose **Run as administrator**.`n`nWhat Windows said: $locked`n")
        Set-Content -Path $told -Value (Get-Date -Format 's') -Encoding ASCII
    }
} catch { Write-StartLog "could not check config's permissions: $($_.Exception.Message)" }

$javaw = Join-Path $info.javaHome 'bin\javaw.exe'
if (-not (Test-Path $javaw)) { $javaw = Join-Path $info.javaHome 'bin\java.exe' }
if (-not (Test-Path $javaw)) { Stop-Start 'failed' "Java is not at $($info.javaHome) any more. Run install.cmd -Reconfigure, or install.cmd -JavaHome <folder of a Java 21 JDK>." }
$jargs = @('-Xmx512m')
$lib = Join-Path $root 'lib'
if (Get-ChildItem $lib -Filter 'mssql-jdbc_auth-*.dll' -ErrorAction SilentlyContinue) { $jargs += "-Djava.library.path=$lib" }
$jargs += @('-jar', "`"$jar`"")
$p = Start-Process -FilePath $javaw -ArgumentList $jargs -WorkingDirectory $root -WindowStyle Hidden -PassThru
Write-Host "Starting Echo (process $($p.Id)) ..."
Write-StartLog "started Java (process $($p.Id))"

$health = "http://127.0.0.1:$($info.port)/api/system/health"
$deadline = (Get-Date).AddSeconds($WaitSeconds)
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 1500
    if ($p.HasExited) { Stop-Start 'failed' "Echo stopped while starting (exit $($p.ExitCode)). See logs\echo.log." }
    $answer = $null
    try { $answer = Invoke-RestMethod -Uri $health -TimeoutSec 3 }
    catch {
        # Story 7012: 503 is Echo answering "my database is down" -- an answer, not silence.
        $resp = $_.Exception.Response
        if ($resp -and [int]$resp.StatusCode -eq 503) { $answer = [pscustomobject]@{ ok = $false } }
    }
    if ($answer) {
        if ($answer.ok) {
            Write-Host "Echo is up: http://localhost:$($info.port)" -ForegroundColor Green
            Write-StartLog "Echo is up on port $($info.port)"
            Write-StartState 'up' "Echo is up on port $($info.port)."
            return
        }
        Stop-Start 'database-down' "Echo started but cannot reach its database (SQL Server $($info.sqlServer)). It keeps trying and works once SQL Server answers. See logs\start.log and logs\echo.log."
    }
}
Write-Warning "Echo did not answer within $WaitSeconds seconds. It may still be starting; see logs\echo.log."
Write-StartLog "WARNING: Echo did not answer within $WaitSeconds s (it may still be starting)"
Write-StartState 'slow' "Echo did not answer within $WaitSeconds seconds. It may still have started; see logs\echo.log."
