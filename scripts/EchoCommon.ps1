# The helpers every Echo script shares (Story 5653). Dot-source it: . "$PSScriptRoot\EchoCommon.ps1"

# The Java major version of one JDK / JRE folder, or 0 when it is not one.
function Get-EchoJavaMajor([string]$JavaHome) {
    $exe = Join-Path $JavaHome 'bin\java.exe'
    if (-not (Test-Path $exe)) { return 0 }
    $out = & cmd /c "`"$exe`" -version 2>&1"
    $line = ($out | Select-Object -First 1) -as [string]
    if ($line -notmatch 'version "(\d+)(\.(\d+))?') { return 0 }
    $major = [int]$Matches[1]
    if ($major -eq 1) { $major = [int]$Matches[3] }
    return $major
}

# Finds the NEWEST Java 21 or later on the machine. -JavaHome, when given, is used as is (or refused).
# Otherwise it looks at JAVA_HOME, every java.exe on the PATH, the registry keys the JDK installers
# write, and the usual folders -- including unzipped JDKs in C:\Java, C:\JDK, C:\Tony\Dev\JDK
# (Story 5653: the first run on the home computer missed its JDK 21, which is unzipped there, not installed).
# Every folder BESIDE a Java it finds is looked at too (Story 5653: at work JAVA_HOME named a Zulu 17
# in a work folder and the Temurin 25 unzipped next to it was never seen). Echo is built from
# source, so it must be a JDK (bin\javac.exe), not a JRE.
function Find-EchoJava([string]$JavaHome) {
    if ($JavaHome) {
        $JavaHome = $JavaHome.TrimEnd('\')
        $major = Get-EchoJavaMajor $JavaHome
        if ($major -lt 21) { throw "-JavaHome $JavaHome is not a Java 21 or newer (found version $major). Point it at the folder that holds bin\java.exe." }
        if (-not (Test-Path (Join-Path $JavaHome 'bin\javac.exe'))) { throw "-JavaHome $JavaHome is a Java $major runtime (JRE) without bin\javac.exe; Echo is built from source and needs a JDK." }
        return [pscustomobject]@{ Home = $JavaHome; Exe = (Join-Path $JavaHome 'bin\java.exe'); Major = $major }
    }
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += $env:JAVA_HOME }
    foreach ($exe in @(& where.exe java.exe 2>$null)) { if ($exe) { $candidates += (Split-Path -Parent (Split-Path -Parent $exe)) } }
    foreach ($key in @('HKLM:\SOFTWARE\JavaSoft\JDK', 'HKLM:\SOFTWARE\JavaSoft\Java Development Kit', 'HKLM:\SOFTWARE\JavaSoft\JRE',
                       'HKLM:\SOFTWARE\Eclipse Adoptium\JDK', 'HKLM:\SOFTWARE\Microsoft\JDK', 'HKLM:\SOFTWARE\Azul Systems\Zulu')) {
        if (-not (Test-Path $key)) { continue }
        Get-ChildItem $key -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
            $p = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
            foreach ($n in 'JavaHome', 'Path', 'InstallationPath') { if ($p -and $p.$n) { $candidates += $p.$n.TrimEnd('\') } }
        }
    }
    $bases = @("$env:ProgramFiles\Java", "$env:ProgramFiles\Eclipse Adoptium", "$env:ProgramFiles\Microsoft",
               "$env:ProgramFiles\Amazon Corretto", "$env:ProgramFiles\Zulu", "$env:ProgramFiles\BellSoft",
               "$env:ProgramFiles\OpenJDK", "$env:LOCALAPPDATA\Programs", "$env:USERPROFILE\.jdks",
               "$env:SystemDrive\Java", "$env:SystemDrive\JDK", "$env:SystemDrive\Tony\Dev\JDK")
    foreach ($base in $bases) {
        if ($base -and (Test-Path $base)) { Get-ChildItem $base -Directory -ErrorAction SilentlyContinue | ForEach-Object { $candidates += $_.FullName } }
    }
    # The neighbors of every Java found so far: JDKs tend to be unzipped side by side.
    $parents = @($candidates | Where-Object { $_ } | ForEach-Object { Split-Path -Parent $_.TrimEnd('\') } | Where-Object { $_ } | Select-Object -Unique)
    foreach ($parent in $parents) {
        if (Test-Path $parent) { Get-ChildItem $parent -Directory -ErrorAction SilentlyContinue | ForEach-Object { $candidates += $_.FullName } }
    }
    $seen = @()
    $best = $null
    foreach ($jh in ($candidates | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\') } | Sort-Object -Unique)) {
        $major = Get-EchoJavaMajor $jh
        if ($major -eq 0) { continue }
        $isJdk = Test-Path (Join-Path $jh 'bin\javac.exe')
        $seen += "$major$(if (-not $isJdk) { ' runtime only, no javac' }) ($jh)"
        if ($major -ge 21 -and $isJdk -and (-not $best -or $major -gt $best.Major)) {
            $best = [pscustomobject]@{ Home = $jh; Exe = (Join-Path $jh 'bin\java.exe'); Major = $major }
        }
    }
    if ($best) { return $best }
    $found = if ($seen) { ' Found only: ' + ($seen -join '; ') + '.' } else { '' }
    # Story 5653: when every search comes up empty, ask for the folder rather than stop, as long as
    # someone is there to answer. Enter on its own cancels.
    if ([Environment]::UserInteractive -and -not [Console]::IsInputRedirected) {
        Write-Host ''
        Write-Host '  No Java 21 or newer JDK was found on this computer.' -ForegroundColor Yellow
        foreach ($s in $seen) { Write-Host "    found: $s" }
        while ($true) {
            $typed = Read-Host '  Type the folder of a Java 21+ JDK (the one that holds bin\javac.exe), or press Enter to cancel'
            $typed = ([string]$typed).Trim().Trim('"').TrimEnd('\')
            if (-not $typed) { break }
            if (-not (Test-Path (Join-Path $typed 'bin\java.exe'))) { Write-Host "  $typed has no bin\java.exe. Try again." -ForegroundColor Yellow; continue }
            $major = Get-EchoJavaMajor $typed
            if ($major -lt 21) { Write-Host "  $typed is Java $major; Echo needs 21 or newer. Try again." -ForegroundColor Yellow; continue }
            if (-not (Test-Path (Join-Path $typed 'bin\javac.exe'))) { Write-Host "  $typed is a Java $major runtime without bin\javac.exe; Echo needs a JDK. Try again." -ForegroundColor Yellow; continue }
            return [pscustomobject]@{ Home = $typed; Exe = (Join-Path $typed 'bin\java.exe'); Major = $major }
        }
    }
    throw "Echo needs a Java 21 or newer JDK and none was found.$found Install one (for example Eclipse Temurin 21 JDK), or pass -JavaHome C:\path\to\jdk (the folder that holds bin\javac.exe)."
}

function New-EchoConnection([string]$SqlServer, [string]$Database, [string]$SqlUser, [string]$SqlPassword) {
    $b = New-Object System.Data.SqlClient.SqlConnectionStringBuilder
    $b['Data Source'] = $SqlServer; $b['Initial Catalog'] = $Database; $b['Connect Timeout'] = 15
    if ($SqlUser) { $b['User ID'] = $SqlUser; $b['Password'] = $SqlPassword } else { $b['Integrated Security'] = $true }
    $c = New-Object System.Data.SqlClient.SqlConnection $b.ConnectionString
    $c.Open()
    return $c
}

function Invoke-EchoScalar($conn, [string]$sql) {
    $cmd = $conn.CreateCommand(); $cmd.CommandText = $sql; $cmd.CommandTimeout = 120
    return $cmd.ExecuteScalar()
}

function Invoke-EchoNonQuery($conn, [string]$sql) {
    $cmd = $conn.CreateCommand(); $cmd.CommandText = $sql; $cmd.CommandTimeout = 600
    [void]$cmd.ExecuteNonQuery()
}

# Letters and digits only, so a secret can sit in a properties file or a T-SQL string untouched.
function New-EchoSecret([int]$length) {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $bytes = New-Object byte[] $length
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    -join ($bytes | ForEach-Object { $alphabet[$_ % $alphabet.Length] })
}

# .\SQLEXPRESS / MYPC\SQL2019 / localhost,1433  ->  the host part of a JDBC URL.
function ConvertTo-EchoJdbcHost([string]$server) {
    $s = $server.Trim()
    if ($s.StartsWith('.\') -or $s.StartsWith('(local)\')) { $s = 'localhost\' + $s.Substring($s.IndexOf('\') + 1) }
    if ($s -eq '.' -or $s -eq '(local)') { $s = 'localhost' }
    if ($s -match '^(.+)\\(.+)$') { return "$($Matches[1]);instanceName=$($Matches[2])" }
    if ($s -match '^(.+),(\d+)$') { return "$($Matches[1]):$($Matches[2])" }
    return $s
}

# How Java should reach this SQL Server. A named instance is turned into its TCP port when the
# server will say (so the SQL Browser service need not be running): the port its own TCP connections
# use, or else the "Server is listening on" line of its error log. Encryption is on for SQL Server
# 2016 and newer and off for older ones, whose TLS Java 21 refuses.
function Resolve-EchoJdbcServer([string]$SqlServer, [string]$SqlUser, [string]$SqlPassword) {
    $hostPart = ConvertTo-EchoJdbcHost $SqlServer
    $port = $null
    $c = New-EchoConnection -SqlServer $SqlServer -Database 'master' -SqlUser $SqlUser -SqlPassword $SqlPassword
    try {
        $major = [int](([string](Invoke-EchoScalar $c "SELECT CONVERT(VARCHAR(40), SERVERPROPERTY('ProductVersion'))")).Split('.')[0])
        if ($SqlServer.Contains('\')) {
            try {
                $port = Invoke-EchoScalar $c "SELECT TOP 1 local_tcp_port FROM sys.dm_exec_connections WHERE net_transport = 'TCP' AND local_tcp_port IS NOT NULL GROUP BY local_tcp_port ORDER BY COUNT(*) DESC"
            } catch { }
            if (-not $port -or $port -is [DBNull]) {
                try {
                    $cmd = $c.CreateCommand()
                    $cmd.CommandText = "EXEC master.dbo.xp_readerrorlog 0, 1, N'Server is listening on'"
                    $r = $cmd.ExecuteReader()
                    while ($r.Read()) {
                        $text = [string]$r[2]
                        if ($text -match "'(ipv4|any)'\s*<ipv4>\s*(\d+)" -or $text -match '\]:(\d+)\]') { $port = $Matches[$Matches.Count - 1]; break }
                    }
                    $r.Close()
                } catch { }
            }
        }
    } finally { $c.Close() }
    if ($port -and -not ($port -is [DBNull]) -and $SqlServer.Contains('\')) {
        $machine = $SqlServer.Substring(0, $SqlServer.IndexOf('\'))
        if ($machine -eq '.' -or $machine -eq '(local)') { $machine = 'localhost' }
        $hostPart = "${machine}:$port"
    } elseif ($SqlServer.Contains('\')) {
        # Story 5653: Java reaches SQL Server only over TCP/IP. With no port to name, it needs the SQL
        # Browser service -- say so plainly here rather than let Echo fail to start later.
        # The installer has already switched TCP/IP on (Enable-EchoSqlTcp); this is the backstop.
        $local = Get-EchoLocalInstanceFor $SqlServer
        if ($local -and $local.Tcp -eq $false) {
            Enable-EchoSqlTcp $SqlServer $SqlUser $SqlPassword
            return Resolve-EchoJdbcServer $SqlServer $SqlUser $SqlPassword
        }
        $browser = Get-Service -Name 'SQLBrowser' -ErrorAction SilentlyContinue
        if (-not $browser -or $browser.Status -ne 'Running') {
            Write-Warning "Could not learn the TCP port of $SqlServer and the SQL Browser service is not running; Echo may not be able to connect. If it fails to start, give the instance a fixed TCP port in SQL Server Configuration Manager and run install.cmd -Reconfigure."
        }
    }
    return [pscustomobject]@{ Host = $hostPart; Major = $major; Encrypt = ($major -ge 13) }
}

function Invoke-EchoMaven([string]$Root, [string]$JavaHome, [string[]]$MavenArgs) {
    $old = $env:JAVA_HOME
    $env:JAVA_HOME = $JavaHome
    Push-Location $Root
    try {
        & (Join-Path $Root 'mvnw.cmd') @MavenArgs
        if ($LASTEXITCODE -ne 0) { throw "Maven failed (exit $LASTEXITCODE): mvnw $($MavenArgs -join ' ')" }
    } finally { Pop-Location; $env:JAVA_HOME = $old }
}

function Invoke-EchoBuild([string]$Root, [string]$JavaHome) {
    Write-Host '  building Echo (the first build downloads what it needs; give it a few minutes)'
    Invoke-EchoMaven -Root $Root -JavaHome $JavaHome -MavenArgs @('-q', 'package', '-Dmaven.test.skip=true')   # Story 5653: the Spock specs are neither compiled nor run on install or update
    $jar = Join-Path $Root 'target\echo.jar'
    if (-not (Test-Path $jar)) { throw "The build finished but target\echo.jar is not there." }
    Write-Host "  built target\echo.jar"
}

# The mssql-jdbc version inside the built jar, for the matching Windows sign-in DLL.
function Get-EchoMssqlVersion([string]$Root) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead((Join-Path $Root 'target\echo.jar'))
    try {
        $e = $zip.Entries | Where-Object { $_.Name -match '^mssql-jdbc-(\d+\.\d+\.\d+)\.jre\d+\.jar$' } | Select-Object -First 1
        if (-not $e) { throw 'mssql-jdbc is not in target\echo.jar.' }
        return ($e.Name -replace '^mssql-jdbc-(\d+\.\d+\.\d+)\..*$', '$1')
    } finally { $zip.Dispose() }
}

function Read-EchoInstall([string]$Root) {
    $p = Join-Path $Root 'config\echo-install.json'
    if (-not (Test-Path $p)) { throw "Echo is not installed here yet -- run install.cmd first." }
    return Get-Content $p -Raw | ConvertFrom-Json
}

# The java.exe processes running this folder's echo.jar.
function Get-EchoProcess([string]$Root) {
    $jar = (Join-Path $Root 'target\echo.jar').ToLower()
    $javas = @(Get-CimInstance Win32_Process -Filter "Name = 'java.exe' OR Name = 'javaw.exe'")
    $found = @($javas | Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains($jar) })
    if ($found.Count -gt 0) { return $found }
    # Story 5653: an Echo started as administrator hides its command line from a plain window, so
    # it looked "not running" and the build then failed on the locked echo.jar (work, 2026-10-26).
    # Fall back to the Java listening on Echo's port.
    $port = 0
    try { $port = [int](Read-EchoInstall $Root).port } catch { }
    if ($port -le 0) { return }
    $owners = @(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue |
                    Select-Object -ExpandProperty OwningProcess -Unique)
    $javas | Where-Object { $owners -contains $_.ProcessId }
}

# Story 5653: the id of a running Echo this window is not allowed to stop (it was started as
# administrator and this window was not), else $null. Scripts that stop Echo ask this FIRST, so they
# say "run as administrator" before changing anything instead of failing half way.
function Get-EchoProcessNeedingAdmin([string]$Root) {
    $me = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { return $null }
    # Ask Windows for exactly the right Stop-Process needs (PROCESS_TERMINATE = 1). Process.Handle is
    # no test: it opens processes this window still may not end.
    if (-not ('EchoProcessRights' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class EchoProcessRights {
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    public static bool CanTerminate(int pid) {
        IntPtr h = OpenProcess(1, false, pid);
        if (h == IntPtr.Zero) return false;
        CloseHandle(h);
        return true;
    }
}
'@
    }
    foreach ($p in @(Get-EchoProcess $Root)) {
        if (-not [EchoProcessRights]::CanTerminate([int]$p.ProcessId)) { return $p.ProcessId }
    }
    return $null
}

# The SQL Server instances installed on THIS computer (registry), each with its service state and
# whether TCP/IP is switched on. Name MSSQLSERVER is the default instance (Server = localhost).
function Get-EchoLocalSqlInstances {
    $list = @()
    foreach ($key in 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL',
                     'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Microsoft SQL Server\Instance Names\SQL') {
        if (-not (Test-Path $key)) { continue }
        $p = Get-ItemProperty $key
        foreach ($prop in $p.PSObject.Properties) {
            if ($prop.Name -like 'PS*') { continue }
            $name = $prop.Name
            if ($list | Where-Object { $_.Name -eq $name }) { continue }
            $svcName = if ($name -eq 'MSSQLSERVER') { 'MSSQLSERVER' } else { "MSSQL`$$name" }
            $svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue
            $tcp = $null; $tcpKey = $null
            foreach ($base in 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Microsoft SQL Server') {
                $t = Join-Path $base "$($prop.Value)\MSSQLServer\SuperSocketNetLib\Tcp"
                if (Test-Path $t) { $tcpKey = $t; $tcp = ((Get-ItemProperty $t -ErrorAction SilentlyContinue).Enabled -eq 1); break }
            }
            $list += [pscustomobject]@{
                Name    = $name
                Id      = $prop.Value
                Server  = $(if ($name -eq 'MSSQLSERVER') { 'localhost' } else { "$env:COMPUTERNAME\$name" })
                Service = $svcName
                Running = [bool]($svc -and $svc.Status -eq 'Running')
                Tcp     = $tcp
                TcpKey  = $tcpKey
            }
        }
    }
    return $list
}

# Story 5653: the installer runs as administrator (it may start SQL Server, switch its TCP/IP on and
# restart it). True when this PowerShell has administrator rights.
function Test-EchoAdmin {
    $p = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# Stops the script (exit 1) with what to do when this PowerShell is not running as administrator.
function Assert-EchoAdmin([string]$What = 'install.cmd',
                          [string]$Why = 'It may need to switch SQL Server''s TCP/IP on and restart SQL Server, which only an administrator can do.') {
    if (Test-EchoAdmin) { return }
    Write-Host ''
    Write-Host "$What must be run as administrator." -ForegroundColor Red
    Write-Host "  $Why"
    Write-Host '  Nothing was changed. Do one of these, then run it again:'
    Write-Host "    - right-click $What and choose 'Run as administrator', or"
    Write-Host "    - Start menu -> type cmd -> right-click Command Prompt -> 'Run as administrator', then cd to the Echo folder and run $What."
    Write-Host ''
    exit 1
}

# Story 5653: Echo's database is never a system database nor another program of the house's --
# Echo's procedures carry Leonardo's names, and an uninstall drops the database.
function Assert-EchoDatabaseName([string]$Database) {
    if ($Database -notmatch '^[A-Za-z][A-Za-z0-9_]{0,63}$') { throw "A database name is letters, digits and underscores." }
    if (@('master', 'model', 'msdb', 'tempdb', 'Leonardo', 'Hearth') -contains $Database) {
        throw "$Database is not an Echo database and can never be used as one. Nothing was changed."
    }
}

# Story 5653: is this database Echo's? 1 when it has Echo's sign-in table (AppUser, or EchoUser from the
# first build) or the EchoDatabase mark the installer puts on a database the moment it creates it --
# so a first install that failed halfway (tables but no AppUser yet) can still be finished or
# uninstalled. Leonardo and Hearth have neither. $conn is a connection to master.
function Test-EchoIsEchoDatabase($conn, [string]$Database) {
    return [int](Invoke-EchoScalar $conn ("SELECT CASE WHEN OBJECT_ID(N'[$Database].dbo.AppUser', 'U') IS NOT NULL " +
        "OR OBJECT_ID(N'[$Database].dbo.EchoUser', 'U') IS NOT NULL " +
        "OR EXISTS (SELECT 1 FROM [$Database].sys.extended_properties WHERE class = 0 AND name = N'EchoDatabase') THEN 1 ELSE 0 END")) -eq 1
}

# Story 5653: marks a database as Echo's (see Test-EchoIsEchoDatabase). Safe to call again.
function Set-EchoDatabaseMark($conn, [string]$Database) {
    Invoke-EchoNonQuery $conn ("IF NOT EXISTS (SELECT 1 FROM [$Database].sys.extended_properties WHERE class = 0 AND name = N'EchoDatabase') " +
        "EXEC [$Database].sys.sp_addextendedproperty @name = N'EchoDatabase', @value = N'Echo (Story 5653)'")
}

# Story 5653: the account signed in to this desktop (DOMAIN\name), which is who Echo runs as -- the
# installer starts it through explorer.exe. Not an elevating administrator's account. $null if unknown.
function Get-EchoDesktopAccount {
    try {
        $sessionId = (Get-Process -Id $PID).SessionId
        $shell = Get-CimInstance Win32_Process -Filter "Name = 'explorer.exe'" | Where-Object { $_.SessionId -eq $sessionId } | Select-Object -First 1
        if (-not $shell) { return [Security.Principal.WindowsIdentity]::GetCurrent().Name }
        $o = Invoke-CimMethod -InputObject $shell -MethodName GetOwner
        if ($o.User) { return "$($o.Domain)\$($o.User)" }
    } catch { }
    return $null
}

# The folder Windows runs things from at sign-in, for the person signed in to this desktop -- not for
# a separate administrator account the installer may have been elevated with (Story 5653).
function Get-EchoStartupFolder {
    $mine = [Environment]::GetFolderPath('Startup')
    try {
        $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
        $sessionId = (Get-Process -Id $PID).SessionId
        $shell = Get-CimInstance Win32_Process -Filter "Name = 'explorer.exe'" | Where-Object { $_.SessionId -eq $sessionId } | Select-Object -First 1
        if (-not $shell) { return $mine }
        $owner = (Invoke-CimMethod -InputObject $shell -MethodName GetOwnerSid).Sid
        if (-not $owner -or $owner -eq $sid) { return $mine }
        $profilePath = (Get-CimInstance Win32_UserProfile -Filter "SID = '$owner'").LocalPath
        if (-not $profilePath) { return $mine }
        return (Join-Path $profilePath 'AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup')
    } catch { return $mine }
}

# Story 5653: the Startup shortcut runs scripts\start-echo-at-logon.cmd, which needs no administrator --
# start-echo.cmd now refuses a plain window (2026-11-04, fail fast), and Windows never elevates a sign-in.
function Get-EchoLogonStarter([string]$Root) { return (Join-Path $Root 'scripts\start-echo-at-logon.cmd') }

# Writes (or rewrites) the Startup shortcut Echo.lnk. Returns its path.
function Set-EchoStartupShortcut([string]$Root) {
    $lnk = Join-Path (Get-EchoStartupFolder) 'Echo.lnk'
    $sh = New-Object -ComObject WScript.Shell
    $s = $sh.CreateShortcut($lnk)
    $s.TargetPath = Get-EchoLogonStarter $Root
    $s.WorkingDirectory = $Root
    $s.WindowStyle = 7
    $s.Description = 'Start Echo'
    $s.Save()
    return $lnk
}

# Story 7012: Start with Windows is ON unless someone switched it off (Settings -> Start with Windows,
# or install.cmd -NoAutoStart). The choice lives in config\echo-install.json as "autoStart"; an Echo
# installed before 7012 has none, which counts as on. (At work the shortcut was never made, so Echo was
# down after every restart until Rex started it by hand.)
function Get-EchoAutoStart([string]$Root) {
    try {
        $p = Join-Path $Root 'config\echo-install.json'
        if (-not (Test-Path $p)) { return $true }
        $j = Get-Content $p -Raw | ConvertFrom-Json
        if ($null -eq $j.autoStart) { return $true }
        return [bool]$j.autoStart
    } catch { return $true }
}

# Story 7012: records the choice in config\echo-install.json, keeping everything else in it.
function Set-EchoAutoStartChoice([string]$Root, [bool]$On) {
    $p = Join-Path $Root 'config\echo-install.json'
    if (-not (Test-Path $p)) { throw 'Echo is not installed here yet -- run install.cmd first.' }
    $j = Get-Content $p -Raw | ConvertFrom-Json
    $j | Add-Member -NotePropertyName autoStart -NotePropertyValue $On -Force
    ($j | ConvertTo-Json) | Set-Content -Path $p -Encoding ASCII
}

# Story 7012: the shortcut goes to the Recycle Bin, never deleted outright (the house rule).
function Remove-EchoStartupShortcut {
    $lnk = Join-Path (Get-EchoStartupFolder) 'Echo.lnk'
    if (-not (Test-Path $lnk)) { return $false }
    Add-Type -AssemblyName Microsoft.VisualBasic
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($lnk, 'OnlyErrorDialogs', 'SendToRecycleBin')
    return $true
}

# Story 7012: makes the Startup shortcut agree with the choice. On: the shortcut is there and runs
# scripts\start-echo-at-logon.cmd (an older one that ran start-echo.cmd, which needs administrator, is
# repointed). Off: it is put in the Recycle Bin. Returns what it did, for the logs.
function Sync-EchoStartupShortcut([string]$Root) {
    $lnk = Join-Path (Get-EchoStartupFolder) 'Echo.lnk'
    if (-not (Get-EchoAutoStart $Root)) {
        if (Remove-EchoStartupShortcut) { return 'Start with Windows is off: the Startup shortcut was put in the Recycle Bin' }
        return 'Start with Windows is off'
    }
    $want = Get-EchoLogonStarter $Root
    if (Test-Path $lnk) {
        $sh = New-Object -ComObject WScript.Shell
        if ($sh.CreateShortcut($lnk).TargetPath -ieq $want) { return 'Start with Windows is on' }
        Set-EchoStartupShortcut $Root | Out-Null
        return "Start with Windows is on: the Startup shortcut now runs scripts\start-echo-at-logon.cmd"
    }
    Set-EchoStartupShortcut $Root | Out-Null
    return "Start with Windows is on: made the Startup shortcut ($lnk)"
}

# Kept for an Update-Echo.ps1 from before 7012, which calls it by this name.
function Update-EchoStartupShortcut([string]$Root) { Write-Host "  $(Sync-EchoStartupShortcut $Root)" }

# Story 7012: the TCP port a SQL Server instance on THIS computer listens on now, from the registry
# (a fixed TcpPort wins, else the TcpDynamicPorts SQL Server wrote when it started). $null if unknown.
function Get-EchoLocalSqlPort([string]$SqlServer) {
    $i = Get-EchoLocalInstanceFor $SqlServer
    if (-not $i -or -not $i.TcpKey) { return $null }
    $all = Join-Path $i.TcpKey 'IPAll'
    if (-not (Test-Path $all)) { return $null }
    $v = Get-ItemProperty $all -ErrorAction SilentlyContinue
    foreach ($x in @([string]$v.TcpPort, [string]$v.TcpDynamicPorts)) {
        $first = ($x -split ',')[0].Trim()
        if ($first -match '^\d+$' -and [int]$first -gt 0) { return [int]$first }
    }
    return $null
}

# Story 7012: does something answer on host:port? (SQL Server listening.) Never throws.
function Test-EchoTcpPort([string]$HostName, [int]$Port, [int]$TimeoutMs = 2000) {
    $c = New-Object System.Net.Sockets.TcpClient
    try {
        $a = $c.BeginConnect($HostName, $Port, $null, $null)
        if (-not $a.AsyncWaitHandle.WaitOne($TimeoutMs)) { return $false }
        $c.EndConnect($a)
        return $true
    } catch { return $false } finally { $c.Close() }
}

# The SQL Server instance on THIS computer that a server name means, or $null (another computer).
function Get-EchoLocalInstanceFor([string]$SqlServer) {
    $s = $SqlServer.Trim()
    $machine = $s; $inst = 'MSSQLSERVER'
    if ($s.Contains('\')) { $machine = $s.Substring(0, $s.IndexOf('\')); $inst = $s.Substring($s.IndexOf('\') + 1) }
    elseif ($s.Contains(',')) { return $null }
    if (@('.', '(local)', 'localhost', '127.0.0.1', $env:COMPUTERNAME) -notcontains $machine) { return $null }
    return Get-EchoLocalSqlInstances | Where-Object { $_.Name -eq $inst } | Select-Object -First 1
}

# Waits until SQL Server answers a sign-in (after a start or restart). Throws after $Seconds.
function Wait-EchoSqlServer([string]$SqlServer, [string]$SqlUser, [string]$SqlPassword, [int]$Seconds = 90) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    $err = $null
    while ((Get-Date) -lt $deadline) {
        $err = Test-EchoSqlServer $SqlServer $SqlUser $SqlPassword
        if (-not $err) { return }
        Start-Sleep -Seconds 2
    }
    throw "SQL Server $SqlServer did not answer within $Seconds seconds: $err"
}

# Story 5653: Java (Echo) reaches SQL Server only over TCP/IP, which SQL Server Express ships with
# switched OFF. On this computer, as administrator: switch it on (the same setting SQL Server
# Configuration Manager changes) and restart the instance so it takes effect. Another computer's
# SQL Server is left alone.
function Enable-EchoSqlTcp([string]$SqlServer, [string]$SqlUser, [string]$SqlPassword, [switch]$Confirmed) {
    $i = Get-EchoLocalInstanceFor $SqlServer
    if (-not $i -or $i.Tcp -ne $false) { return }
    if (-not $i.TcpKey) { throw "SQL Server $SqlServer has TCP/IP switched off and its setting could not be found. Switch it on in SQL Server Configuration Manager, restart it, and run install.cmd again." }
    Assert-EchoAdmin
    # Story 5653: a restart drops every program connected to this SQL Server (at work it may serve
    # others), so it is asked for first -- or -RestartSqlServer says yes ahead of time.
    if (-not $Confirmed) {
        $others = '?'
        try {
            $c = New-EchoConnection -SqlServer $SqlServer -Database 'master' -SqlUser $SqlUser -SqlPassword $SqlPassword
            try { $others = [int](Invoke-EchoScalar $c 'SELECT COUNT(*) FROM sys.dm_exec_sessions WHERE is_user_process = 1 AND session_id <> @@SPID') } finally { $c.Close() }
        } catch { }
        Write-Host ''
        Write-Host "  SQL Server $SqlServer has TCP/IP switched off. Echo needs it on, and switching it on means" -ForegroundColor Yellow
        Write-Host "  restarting SQL Server: the $others other connection(s) to it now are dropped (their programs reconnect)." -ForegroundColor Yellow
        $answer = Read-Host '  Restart it now? Type Y for yes'
        if ($answer -notmatch '^(y|yes)$') {
            throw "SQL Server was not restarted, so Echo cannot reach it yet. Nothing was changed.`nRun install.cmd again when a restart is all right (add -RestartSqlServer to skip this question), or switch TCP/IP on yourself in SQL Server Configuration Manager and restart it."
        }
    }
    Write-Host "  SQL Server $SqlServer has TCP/IP switched off; Echo needs it -- switching it on"
    Set-ItemProperty -Path $i.TcpKey -Name Enabled -Value 1
    Write-Host "  restarting SQL Server $SqlServer so the change takes effect (programs using it reconnect)"
    # -Force stops the services that depend on it (SQL Server Agent, Full-Text) but never starts them
    # again -- so note which were running and start those afterwards.
    $dependents = @(Get-Service -Name $i.Service).DependentServices | Where-Object { $_.Status -eq 'Running' }
    Restart-Service -Name $i.Service -Force
    foreach ($d in $dependents) {
        Write-Host "  starting $($d.DisplayName) again"
        Start-Service -Name $d.Name
    }
    Wait-EchoSqlServer $SqlServer $SqlUser $SqlPassword
    Write-Host "  TCP/IP is on for $SqlServer"
}

# Can we sign in to this SQL Server? Returns $null when yes, else the error text.
function Test-EchoSqlServer([string]$SqlServer, [string]$SqlUser, [string]$SqlPassword) {
    try { $c = New-EchoConnection -SqlServer $SqlServer -Database 'master' -SqlUser $SqlUser -SqlPassword $SqlPassword; $c.Close(); return $null }
    catch { return $_.Exception.InnerException.Message + $(if (-not $_.Exception.InnerException) { $_.Exception.Message }) }
}

# Which SQL Server Echo uses (Story 5653: the first install at home failed because it assumed
# "localhost", and this computer has only named instances). In order: -SqlServer when given; the
# one the last install recorded; otherwise the RUNNING instances on this computer that answer -- one
# is used as is, several are offered as a numbered choice. A stopped instance is never chosen or
# started (Tony, 2026-10-22: a machine may have many instances; the database goes on a running one).
# Stopped instances and ones that refuse the sign-in are named in the error, with what to do.
function Select-EchoSqlServer([string]$SqlServer, [string]$Root, [string]$SqlUser, [string]$SqlPassword) {
    $instances = @(Get-EchoLocalSqlInstances)
    $describe = {
        if ($instances.Count -eq 0) { return '  No SQL Server is installed on this computer. Install SQL Server Express, or name a server on another computer with -SqlServer.' }
        ($instances | ForEach-Object {
            $state = if ($_.Running) { 'running' } else { "stopped -- not used (to use it, start the service '$($_.Service)' first)" }
            "  $($_.Server) -- $state"
        }) -join "`n"
    }
    if ($SqlServer) {
        $err = Test-EchoSqlServer $SqlServer $SqlUser $SqlPassword
        if ($err) { throw "Echo cannot reach SQL Server '$SqlServer': $err`nSQL Servers on this computer:`n$(& $describe)`nRun install.cmd again with -SqlServer naming one of them (or leave -SqlServer off to choose)." }
        return $SqlServer
    }
    $installJson = Join-Path $Root 'config\echo-install.json'
    if (Test-Path $installJson) {
        $prev = (Get-Content $installJson -Raw | ConvertFrom-Json).sqlServer
        $prevLocal = if ($prev) { Get-EchoLocalInstanceFor $prev } else { $null }
        if ($prev) {
            # Story 5653: Echo's database and its kept settings are on $prev. If it is down, never
            # move on to another server -- that would build a second, empty Echo there while the kept
            # settings still point at the first.
            if ($prevLocal -and -not $prevLocal.Running) {
                throw "The last install put Echo's database on $prev, and that SQL Server is stopped. Nothing was changed.`nStart its service '$($prevLocal.Service)' (Services, or: net start `"$($prevLocal.Service)`") and run install.cmd again.`nTo move Echo to another SQL Server instead, run uninstall-echo.cmd first, then install.cmd."
            }
            $err = Test-EchoSqlServer $prev $SqlUser $SqlPassword
            if ($err) {
                throw "The last install put Echo's database on $prev, and it cannot be reached now: $err`nNothing was changed. Make sure that SQL Server is running and run install.cmd again.`nTo move Echo to another SQL Server instead, run uninstall-echo.cmd first, then install.cmd."
            }
            Write-Host "  using $prev (from the last install)"
            return $prev
        }
    }
    $ok = @(); $failed = @()
    foreach ($i in ($instances | Where-Object { $_.Running })) {
        $err = Test-EchoSqlServer $i.Server $SqlUser $SqlPassword
        if ($err) { $failed += "  $($i.Server) -- would not let you in: $err" } else { $ok += $i }
    }
    if ($ok.Count -eq 1) {
        Write-Host "  found SQL Server $($ok[0].Server) on this computer"
        return $ok[0].Server
    }
    if ($ok.Count -gt 1) {
        Write-Host '  More than one SQL Server is running on this computer. Which one should hold the Echo database?'
        for ($n = 0; $n -lt $ok.Count; $n++) { Write-Host ("    {0}. {1}" -f ($n + 1), $ok[$n].Server) }
        # A few tries only: with no keyboard (a scripted run) Read-Host answers empty forever.
        for ($try = 0; $try -lt 5; $try++) {
            $answer = Read-Host "  Type a number (1-$($ok.Count))"
            $k = 0
            if ([int]::TryParse($answer, [ref]$k) -and $k -ge 1 -and $k -le $ok.Count) { return $ok[$k - 1].Server }
        }
        throw "No SQL Server was chosen. Run it again and type a number, or name one with -SqlServer (for example -SqlServer $($ok[0].Server))."
    }
    $why = if ($failed) { "`n" + ($failed -join "`n") } else { '' }
    throw "Echo found no running SQL Server it can use on this computer.`n$(& $describe)$why`nStart one, or name a server with -SqlServer (and -AdminSqlUser / -AdminSqlPassword if Windows sign-in is not allowed)."
}

# ---- Releases (Story 5653: update from the built program on GitHub, no compiling) ----------------
# tools\Publish-EchoRelease.ps1 (on the development computer) builds Echo and posts target\echo.jar
# as a GitHub release whose notes carry "commit: <sha>" and "sha256: <hash>". update-echo.cmd and
# Settings -> Update Echo download the newest one, check the hash, and swap it in.

# owner/name of the GitHub repository this folder was cloned from.
function Get-EchoGitHubRepo([string]$Root) {
    $url = [string](& git -C $Root remote get-url origin)
    if ($LASTEXITCODE -ne 0 -or -not $url) { throw 'This Echo folder has no git origin, so it cannot find its releases.' }
    if ($url.Trim() -match 'github\.com[/:]([^/]+)/([^/]+?)(\.git)?/?$') { return "$($Matches[1])/$($Matches[2])" }
    throw "The git origin is not a GitHub repository: $url"
}

# TLS 1.2 for Windows PowerShell 5.1, and the Windows sign-in for a company proxy.
function Set-EchoWebDefaults {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    if ([Net.WebRequest]::DefaultWebProxy) { [Net.WebRequest]::DefaultWebProxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials }
}

# The newest published release: Tag, Commit, Sha256 and the echo.jar download address.
# Story 7093: a token (the publisher's GitHub sign-in) lifts GitHub's 60-an-hour limit on anonymous calls.
function Get-EchoLatestRelease([string]$Repo, [string]$Token = '') {
    Set-EchoWebDefaults
    $hdr = @{ 'User-Agent' = 'Echo-Update'; 'Accept' = 'application/vnd.github+json' }
    if ($Token) { $hdr['Authorization'] = "token $Token" }
    $r = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -TimeoutSec 30 -Headers $hdr
    $asset = @($r.assets | Where-Object { $_.name -eq 'echo.jar' }) | Select-Object -First 1
    if (-not $asset) { throw "Release $($r.tag_name) has no echo.jar on it." }
    $body = [string]$r.body
    $sha = if ($body -match 'sha256:\s*([0-9a-fA-F]{64})') { $Matches[1].ToLower() } else { '' }
    if (-not $sha) { throw "Release $($r.tag_name) does not say the echo.jar hash (sha256), so it cannot be checked. Publish it again with tools\Publish-EchoRelease.ps1." }
    $commit = if ($body -match 'commit:\s*([0-9a-fA-F]{40})') { $Matches[1].ToLower() } else { [string]$r.target_commitish }
    # Story 5653 / Story 5765 (audit fence-4): the version and the publisher's signature, when the notes carry them.
    $version = if ($body -match '(?m)^version:\s*(\d+\.\d+\.\d+)\s*$') { $Matches[1] } else { '' }
    $signature = if ($body -match '(?m)^signature:\s*([A-Za-z0-9+/=]+)\s*$') { $Matches[1] } else { '' }
    return [pscustomobject]@{ Tag = [string]$r.tag_name; Commit = $commit; Sha256 = $sha
                              Url = [string]$asset.browser_download_url; Size = [long]$asset.size
                              Version = $version; Signature = $signature }
}

function Get-EchoFileSha256([string]$Path) {
    if (-not (Test-Path $Path)) { return '' }
    return (Get-FileHash -Path $Path -Algorithm SHA256).Hash.ToLower()
}

# The release this folder is running, from config\echo-release.json (null when it was built here).
function Read-EchoRelease([string]$Root) {
    $p = Join-Path $Root 'config\echo-release.json'
    if (-not (Test-Path $p)) { return $null }
    return Get-Content $p -Raw | ConvertFrom-Json
}

function Write-EchoRelease([string]$Root, $Release) {
    $o = [ordered]@{ tag = [string]$Release.Tag; commit = [string]$Release.Commit; sha256 = [string]$Release.Sha256
                     version = [string]$Release.Version   # Story 5653 / Story 5765 (audit fence-4)
                     installed = (Get-Date).ToString('yyyy-MM-dd HH:mm') }
    [IO.File]::WriteAllText((Join-Path $Root 'config\echo-release.json'), ($o | ConvertTo-Json))
}

# Downloads the release's echo.jar into target\download and checks its hash. Never overwrites a
# file: a download already there with the right hash is reused, otherwise a new name is used.
function Get-EchoReleaseJar([string]$Root, $Release) {
    Set-EchoWebDefaults
    $dir = Join-Path $Root 'target\download'
    New-Item -ItemType Directory -Force $dir | Out-Null
    $path = Join-Path $dir "echo-$($Release.Tag).jar"
    if ((Get-EchoFileSha256 $path) -eq $Release.Sha256) { Write-Host "  already downloaded: $path"; return $path }
    if (Test-Path $path) { $path = Join-Path $dir ("echo-$($Release.Tag)-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.jar') }
    Write-Host ("  downloading echo.jar from release {0} ({1:N1} MB)" -f $Release.Tag, ($Release.Size / 1MB))
    $old = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'   # PowerShell 5.1's progress bar slows a download to a crawl
    try { Invoke-WebRequest -Uri $Release.Url -OutFile $path -UseBasicParsing -TimeoutSec 600 -Headers @{ 'User-Agent' = 'Echo-Update' } }
    finally { $ProgressPreference = $old }
    $got = Get-EchoFileSha256 $path
    if ($got -ne $Release.Sha256) { throw "The downloaded echo.jar does not match the release's hash (got $got). Nothing was changed; the bad download is $path." }
    Write-Host '  download checked (sha256 matches)'
    return $path
}

# ==== Signed releases (Story 5653 / Story 5765, audit fence-4) ======================================
# The sha256 in a release's notes only proves the download is not broken: whoever can publish a release
# writes the hash too. So tools\Publish-EchoRelease.ps1 also SIGNS each release (RSA 3072, SHA-256) with a
# private key that lives only on the publishing computer, in that Windows user's profile
# (%USERPROFILE%\.echo-signing\release-signing-key.dat, DPAPI-protected for that user) -- never in this
# folder, never in the repository. Its public half is scripts\release-public-key.xml (tracked, public).
# An installed Echo checks releases against ITS OWN copy, config\release-public-key.xml (git-ignored),
# written once -- at install, or the first time Start-Echo / Update-Echo finds none (trust on first use) --
# so a later change to the repository's copy does not change what this Echo trusts.
# update-echo.cmd -TrustNewKey takes the repository's key again (only when the publishing key was really
# replaced; it says so loudly). Only Windows PowerShell 5.1 and .NET Framework are used.

function Get-EchoSigningEntropy { return [Text.Encoding]::ASCII.GetBytes('Echo.ReleaseSigning.v1') }
function Get-EchoSigningKeyPath { return (Join-Path $env:USERPROFILE '.echo-signing\release-signing-key.dat') }
function Get-EchoRepoPublicKeyPath([string]$Root) { return (Join-Path $Root 'scripts\release-public-key.xml') }
function Get-EchoPinnedPublicKeyPath([string]$Root) { return (Join-Path $Root 'config\release-public-key.xml') }

# The exact text the publisher signs and the updater checks: one field per line, in this order.
function Get-EchoReleaseMessage($Release) {
    return ("echo-release-v1`ntag: {0}`nversion: {1}`ncommit: {2}`nsha256: {3}" -f `
            [string]$Release.Tag, [string]$Release.Version, ([string]$Release.Commit).ToLower(), ([string]$Release.Sha256).ToLower())
}

function New-EchoRsa([string]$Xml) {
    $rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider
    $rsa.PersistKeyInCsp = $false
    $rsa.FromXmlString($Xml)
    return $rsa
}

# A public key file's text, checked: an RSA public key and nothing else (never a private one). '' when absent.
function Read-EchoPublicKey([string]$Path) {
    if (-not (Test-Path $Path)) { return '' }
    return (Test-EchoPublicKeyText ([IO.File]::ReadAllText($Path)) $Path)
}

function Test-EchoPublicKeyText([string]$Text, [string]$What) {
    $xml = $Text.Trim()
    if ($xml -notmatch '^<RSAKeyValue>' -or $xml -match '<D>') { throw "$What is not an RSA public key." }
    $rsa = New-EchoRsa $xml
    try { if ($rsa.KeySize -lt 2048) { throw "$What holds a key shorter than 2048 bits." } } finally { $rsa.Dispose() }
    return $xml
}

# A short, readable name for a key (the first 12 bytes of the SHA-256 of its modulus and exponent).
function Get-EchoKeyFingerprint([string]$Xml) {
    $rsa = New-EchoRsa $Xml
    try { $p = $rsa.ExportParameters($false) } finally { $rsa.Dispose() }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $h = $sha.ComputeHash([byte[]]($p.Modulus + $p.Exponent)) } finally { $sha.Dispose() }
    $hex = ($h[0..11] | ForEach-Object { $_.ToString('X2') }) -join ''
    return (($hex -split '(.{4})' | Where-Object { $_ }) -join '-')
}

function Test-EchoReleaseSignature($Release, [string]$PublicKeyXml) {
    if (-not $Release.Signature -or -not $PublicKeyXml) { return $false }
    try { $sig = [Convert]::FromBase64String([string]$Release.Signature) } catch { return $false }
    $msg = [Text.Encoding]::UTF8.GetBytes((Get-EchoReleaseMessage $Release))
    $rsa = New-EchoRsa $PublicKeyXml
    try {
        return [bool]$rsa.VerifyData($msg, $sig, [Security.Cryptography.HashAlgorithmName]::SHA256,
                                     [Security.Cryptography.RSASignaturePadding]::Pkcs1)
    } finally { $rsa.Dispose() }
}

# Writes the key this Echo trusts into config\ and says so. An old one is moved aside, never deleted.
function Save-EchoPinnedPublicKey([string]$Root, [string]$Xml) {
    $pinned = Get-EchoPinnedPublicKeyPath $Root
    New-Item -ItemType Directory -Force (Split-Path $pinned) | Out-Null
    if (Test-Path $pinned) {
        $aside = Join-Path (Split-Path $pinned) ('release-public-key-replaced-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.xml')
        Move-Item -Path $pinned -Destination $aside
        Write-Host "  the key this Echo trusted before is kept as $aside" -ForegroundColor Yellow
    }
    [IO.File]::WriteAllText($pinned, $Xml)
    Write-Host "  Echo now trusts only updates signed by release key $(Get-EchoKeyFingerprint $Xml) (config\release-public-key.xml)." -ForegroundColor Yellow
}

# The key this Echo checks releases against. With none pinned yet, the repository's copy is pinned now
# (trust on first use) and that is said. '' when there is no key anywhere (an Echo older than signing).
function Initialize-EchoReleaseTrust([string]$Root) {
    $pinned = Read-EchoPublicKey (Get-EchoPinnedPublicKeyPath $Root)
    if ($pinned) { return $pinned }
    $repoKey = Read-EchoPublicKey (Get-EchoRepoPublicKeyPath $Root)
    if (-not $repoKey) { return '' }
    Write-Host '  first use of signed updates: pinning the release key that came with this Echo' -ForegroundColor Yellow
    Save-EchoPinnedPublicKey $Root $repoKey
    return $repoKey
}

# The public key on GitHub's copy of this folder's branch (after a fetch) -- what -TrustNewKey takes.
function Get-EchoUpstreamPublicKey([string]$Root) {
    $out = & cmd /c "git -C `"$Root`" fetch --quiet origin 2>&1"
    if ($LASTEXITCODE -ne 0) { throw "git fetch failed: $($out -join ' ')" }
    $text = & cmd /c "git -C `"$Root`" show @{u}:scripts/release-public-key.xml 2>&1"
    if ($LASTEXITCODE -ne 0) { throw 'GitHub has no scripts\release-public-key.xml on this branch.' }
    return (Test-EchoPublicKeyText (($text | ForEach-Object { [string]$_ }) -join "`n") "GitHub's scripts\release-public-key.xml")
}

# Refuses -- plainly, before anything changes -- a release that is unsigned or signed by another key.
function Assert-EchoReleaseSigned($Release, [string]$PublicKeyXml) {
    if (-not $Release.Signature) {
        throw "Release $($Release.Tag) is not signed, so this Echo will not install it. Nothing was changed."
    }
    if ($Release.Commit -notmatch '^[0-9a-f]{40}$' -or $Release.Version -notmatch '^\d+\.\d+\.\d+$') {
        throw "Release $($Release.Tag) does not name its commit and version properly, so it cannot be checked. Nothing was changed."
    }
    if (-not (Test-EchoReleaseSignature $Release $PublicKeyXml)) {
        throw ("Release $($Release.Tag) is not signed by the key this Echo trusts ($(Get-EchoKeyFingerprint $PublicKeyXml)), " +
               'so it was refused. Nothing was changed. If the publishing key was really replaced, run update-echo.cmd -TrustNewKey at this computer.')
    }
    Write-Host "  signature checked (release key $(Get-EchoKeyFingerprint $PublicKeyXml))"
}

# The version inside a jar (its manifest's Implementation-Version, which is pom.xml's <version>). '' when unknown.
function Get-EchoJarVersion([string]$JarPath) {
    if (-not (Test-Path $JarPath)) { return '' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $text = ''
    $zip = [IO.Compression.ZipFile]::OpenRead($JarPath)
    try {
        $e = $zip.GetEntry('META-INF/MANIFEST.MF')
        if ($e) {
            $r = New-Object IO.StreamReader($e.Open())
            try { $text = $r.ReadToEnd() } finally { $r.Dispose() }
        }
    } finally { $zip.Dispose() }
    if ($text -match '(?m)^Implementation-Version:\s*(\d+\.\d+\.\d+)') { return $Matches[1] }
    return ''
}

# Refuses a release that is not newer than the Echo running here, unless -Force (never a quiet downgrade).
function Assert-EchoReleaseIsNewer($Release, [string]$RunningVersion, [switch]$Force) {
    if (-not $RunningVersion) { Write-Host '  the running Echo does not say its version; the release is taken as newer'; return }
    if ([version]$Release.Version -gt [version]$RunningVersion) { return }
    if ($Force) {
        Write-Host "  release $($Release.Tag) is Echo $($Release.Version), not newer than $RunningVersion -- installing it anyway (-Force)" -ForegroundColor Yellow
        return
    }
    throw ("Release $($Release.Tag) is Echo $($Release.Version), which is not newer than the Echo running here ($RunningVersion), " +
           'so it was refused. Nothing was changed. update-echo.cmd -Force installs it anyway.')
}

# Moves this clone to the signed release's commit and no further, so the scripts an update runs are the
# ones that came with a signed release (Story 5653 / Story 5765, audit fence-4) -- never whatever was
# pushed since. A clone already at or past that commit is left alone. $true when it moved.
function Move-EchoCloneToCommit([string]$Root, [string]$Commit) {
    if ($Commit -notmatch '^[0-9a-f]{40}$') { throw "Not a commit id: $Commit" }
    $out = & cmd /c "git -C `"$Root`" fetch --quiet origin 2>&1"
    if ($LASTEXITCODE -ne 0) { throw "git fetch failed: $($out -join ' '). Nothing was changed." }
    $type = ([string](& cmd /c "git -C `"$Root`" cat-file -t $Commit 2>&1")).Trim()
    if ($LASTEXITCODE -ne 0 -or $type -ne 'commit') { throw "The release's commit $($Commit.Substring(0, 10)) is not on GitHub. Nothing was changed." }
    $null = & cmd /c "git -C `"$Root`" merge-base --is-ancestor $Commit HEAD 2>&1"
    if ($LASTEXITCODE -eq 0) { Write-Host '  this folder already has the scripts of that release'; return $false }
    $out = & cmd /c "git -C `"$Root`" merge --ff-only $Commit 2>&1"
    $out | ForEach-Object { Write-Host "  $_" }
    if ($LASTEXITCODE -eq 0) { return $true }

    # Story 7044 (Rex's proposal 1, Tony's go 2026-12-09): never a dead end on local changes. On 12-09 two files Rex
    # had edited in the Echo folder stopped Update Echo with "sort out the local changes first". Now:
    #   - commits made in this folder (not on GitHub): a stash cannot carry those, so stop, and say which ones;
    #   - otherwise every changed or new file is set aside in a NAMED git stash (nothing deleted), and the update
    #     goes on. Either way Tony gets a notification in Echo's Reading Nook saying exactly what happened.
    $ahead = @(& cmd /c "git -C `"$Root`" log --oneline $Commit..HEAD 2>&1" | Where-Object { $_ })
    if ($LASTEXITCODE -eq 0 -and $ahead.Count -gt 0) {
        Write-EchoNotification $Root 'Update Echo stopped: the Echo folder has commits of its own' (
            "Update Echo could not move this Echo folder to the new release, because the folder holds commits that are not on GitHub. " +
            "A stash cannot carry commits, so nothing was changed and Echo is still running the version it had.`n`n" +
            "## The commits`n`n" + (($ahead | ForEach-Object { "- $_" }) -join "`n") + "`n`n" +
            "## What to do`n`nAsk your agent to look at these commits in the Echo folder (``git log``) and decide whether they should go to Felix through the inbox. " +
            "Then the folder can be put back on the release with ``git reset --hard origin/main`` (only after the commits are kept somewhere), and Update Echo will work again.")
        throw "The Echo folder has $($ahead.Count) commit(s) of its own, so it cannot move to the release. Nothing was changed. A notification in Echo's Reading Nook lists them."
    }
    $status = @(& cmd /c "git -C `"$Root`" status --porcelain 2>&1" | Where-Object { $_ })
    if ($status.Count -eq 0) {
        Write-EchoNotification $Root 'Update Echo stopped: git could not move to the release' (
            "Update Echo could not move this Echo folder to the new release, and the folder has no local changes to set aside. Nothing was changed.`n`n" +
            "## What git said`n`n``````text`n" + ($out -join "`n") + "`n```````n")
        throw 'git could not fast-forward to the release, and there were no local changes to set aside. Nothing was changed. See the notification in the Reading Nook.'
    }
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'
    $label = "Echo update $stamp`: local changes set aside"
    Write-Host "  the Echo folder has $($status.Count) local change(s): setting them aside in a git stash ($label)" -ForegroundColor Yellow
    $stashOut = & cmd /c "git -C `"$Root`" stash push --include-untracked -m `"$label`" 2>&1"
    $stashOut | ForEach-Object { Write-Host "  $_" }
    if ($LASTEXITCODE -ne 0) {
        Write-EchoNotification $Root 'Update Echo stopped: local changes could not be set aside' (
            "The Echo folder has local changes, and git could not set them aside, so nothing was changed.`n`n## The files`n`n" +
            (($status | ForEach-Object { "- ``$_``" }) -join "`n") + "`n`n## What git said`n`n``````text`n" + ($stashOut -join "`n") + "`n```````n")
        throw 'The Echo folder has local changes and git could not set them aside. Nothing was changed. See the notification in the Reading Nook.'
    }
    $stat = @(& cmd /c "git -C `"$Root`" stash show --include-untracked --stat stash@{0} 2>&1")
    $out = & cmd /c "git -C `"$Root`" merge --ff-only $Commit 2>&1"
    $out | ForEach-Object { Write-Host "  $_" }
    $moved = ($LASTEXITCODE -eq 0)
    $body = "Update Echo found files in the Echo folder that differ from the release. So the update would not stop, it set them aside in a git stash named **$label**. Nothing was deleted: every change is kept in that stash.`n`n" +
            "## The files set aside`n`n" + (($status | ForEach-Object { "- ``$_``" }) -join "`n") + "`n`n" +
            "(``M`` = changed, ``??`` = a new file git did not track, ``D`` = deleted, ``A`` = added.)`n`n" +
            "## What changed in them`n`n``````text`n" + ($stat -join "`n") + "`n```````n`n" +
            "## Getting them back`n`nIn the Echo folder: ``git stash list`` shows the stash, ``git stash show -p stash@{0}`` shows every line, and ``git stash apply stash@{0}`` puts the files back (after the update, which may conflict where the release changed the same lines). " +
            "If the changes were suggestions for Echo itself, send them to Felix through the inbox instead, and the stash can stay as a record.`n`n" +
            "Files under config\, EchoFiles\, logs\ and backups\ are never touched: git ignores them."
    if (-not $moved) {
        Write-EchoNotification $Root 'Update Echo stopped after setting local changes aside' ($body + "`n`n## But the update still could not go on`n`n``````text`n" + ($out -join "`n") + "`n```````n")
        throw 'The local changes were set aside, but git still could not move to the release. Nothing else was changed. See the notification in the Reading Nook.'
    }
    Write-EchoNotification $Root 'Update Echo set local changes aside' $body
    return $true
}

# ==== The Reading Nook (Story 7043) ===================================================================================
# Echo's Reading Nook is files in folders under <echo.files.path>\reading-nook (inbox, notifications, archive). A file in
# notifications is an unread notification. Scripts that run while Echo is stopped (Update Echo) write one here directly,
# the same shape as ReadingNookService.write: "# Title", a From line, the body; UTF-8 with no byte-order mark.
function Get-EchoFilesFolder([string]$Root) {
    $path = 'EchoFiles'
    $local = Join-Path $Root 'config\application-local.properties'
    if (Test-Path $local) {
        foreach ($line in [IO.File]::ReadAllLines($local)) {
            if ($line -match '^\s*echo\.files\.path\s*=\s*(.+?)\s*$') { $path = $Matches[1] }
        }
    }
    $path = $path.Replace('\\', '\')
    if ([IO.Path]::IsPathRooted($path)) { return $path }
    return (Join-Path $Root $path)
}

function Write-EchoNotification([string]$Root, [string]$Title, [string]$Body) {
    try {
        $dir = Join-Path (Get-EchoFilesFolder $Root) 'reading-nook\notifications'
        if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
        $now  = Get-Date
        $slug = ($Title.ToLowerInvariant() -replace '[^a-z0-9]+', '-').Trim('-')
        if ($slug.Length -gt 50) { $slug = $slug.Substring(0, 50).TrimEnd('-') }
        if (-not $slug) { $slug = 'note' }
        $name = $now.ToString('yyyy-MM-dd-HHmmss') + '-' + $slug + '.md'
        $file = Join-Path $dir $name
        $n = 2
        while (Test-Path $file) { $file = Join-Path $dir ($name -replace '\.md$', " ($n).md"); $n++ }
        $text = "# $Title`n*From Update Echo - $($now.ToString('yyyy-MM-dd HH:mm'))*`n`n$Body`n"
        [IO.File]::WriteAllText($file, $text, (New-Object System.Text.UTF8Encoding($false)))
        Write-Host "  left a notification in Echo's Reading Nook: $Title"
    } catch {
        Write-Host "  could not leave a notification in the Reading Nook: $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

# Leonardo Story 7045: save one update's times -- the run and every step -- in ONE call (stp_UpdateRun_Save), at the end
# of Update-Echo.ps1. Tony: "If the process failed, it simply would not be updated that time, no problem." So this never
# throws: a database that is down, or one without the UpdateRun table yet, only gets a line in the log.
# $Run: releaseTag, releaseVersion, fromVersion, outcome, message, startedBy, requested, processStart, finished, wholeMs.
# $Steps: {name, started, ms, detail}, in order.
function Save-EchoUpdateRun([string]$SqlServer, [string]$Database, [string]$SqlUser, [string]$SqlPassword, $Run, $Steps) {
    $conn = $null
    try {
        $sb = New-Object System.Text.StringBuilder
        [void]$sb.Append('<steps>')
        $n = 0
        foreach ($s in @($Steps)) {
            $n++
            $started = if ($s.started) { ([datetime]$s.started).ToString('yyyy-MM-ddTHH:mm:ss.fff', [Globalization.CultureInfo]::InvariantCulture) } else { '' }
            [void]$sb.AppendFormat('<s n="{0}" name="{1}" started="{2}" ms="{3}" detail="{4}"/>', $n,
                [Security.SecurityElement]::Escape([string]$s.name), $started, [int][Math]::Max(0, [double]$s.ms),
                [Security.SecurityElement]::Escape([string]$s.detail))
        }
        [void]$sb.Append('</steps>')
        $conn = New-EchoConnection $SqlServer $Database $SqlUser $SqlPassword
        $cmd = $conn.CreateCommand()
        $cmd.CommandText = 'dbo.stp_UpdateRun_Save'
        $cmd.CommandType = [System.Data.CommandType]::StoredProcedure
        $cmd.CommandTimeout = 30
        function Add-P([string]$Name, $Value) { [void]$cmd.Parameters.AddWithValue($Name, $(if ($null -eq $Value -or $Value -eq '') { [DBNull]::Value } else { $Value })) }
        Add-P '@prmReleaseTag' ([string]$Run.releaseTag)
        Add-P '@prmReleaseVersion' ([string]$Run.releaseVersion)
        Add-P '@prmFromVersion' ([string]$Run.fromVersion)
        Add-P '@prmOutcomeCode' ([string]$Run.outcome)
        $msg = [string]$Run.message
        if ($msg.Length -gt 1000) { $msg = $msg.Substring(0, 1000) }
        Add-P '@prmOutcomeMessage' $msg
        Add-P '@prmStartedByCode' ([string]$Run.startedBy)
        Add-P '@prmRequestedDate' $Run.requested
        Add-P '@prmProcessStartDate' $Run.processStart
        Add-P '@prmFinishedDate' $Run.finished
        Add-P '@prmWholeMs' ([int]$Run.wholeMs)
        Add-P '@prmComputerName' $env:COMPUTERNAME
        $px = $cmd.Parameters.Add('@prmStepsXml', [System.Data.SqlDbType]::Xml)
        $px.Value = $sb.ToString()
        $id = $cmd.ExecuteScalar()
        Write-Host ("  the times of this update were saved (update {0}, {1:N1} s in all) -- Settings, Update Times" -f $id, ($Run.wholeMs / 1000.0))
    } catch {
        Write-Host "  the times of this update were not saved: $($_.Exception.Message)" -ForegroundColor Yellow
    } finally {
        if ($conn) { $conn.Close() }
    }
}
# Publishing computer only: the private signing key, opened with this Windows user's DPAPI.
function Get-EchoSigningKeyXml {
    $p = Get-EchoSigningKeyPath
    if (-not (Test-Path $p)) {
        throw "There is no release signing key on this computer ($p). Run tools\New-EchoReleaseKey.ps1 once, commit and push scripts\release-public-key.xml, then publish."
    }
    Add-Type -AssemblyName System.Security
    $bytes = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($p), (Get-EchoSigningEntropy), 'CurrentUser')
    return [Text.Encoding]::UTF8.GetString($bytes)
}

function New-EchoReleaseSignature($Release, [string]$PrivateKeyXml) {
    $rsa = New-EchoRsa $PrivateKeyXml
    try {
        $sig = $rsa.SignData([Text.Encoding]::UTF8.GetBytes((Get-EchoReleaseMessage $Release)),
                             [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1)
    } finally { $rsa.Dispose() }
    return [Convert]::ToBase64String($sig)
}

# The public half of a private key, as XML.
function Get-EchoPublicKeyOf([string]$PrivateKeyXml) {
    $rsa = New-EchoRsa $PrivateKeyXml
    try { return $rsa.ToXmlString($false) } finally { $rsa.Dispose() }
}

# ==== The login vault key (Story 5653 / Story 5765, audit fence-5) ==================================
# Echo stores every login's password encrypted (LoginVault.java, Leonardo's "LV1" cipher) with
# echo.login.vault.key in config\application-local.properties -- outside the database, so a database
# backup alone no longer holds a readable work password. A copy of the key is kept DPAPI-protected for
# this computer in config\login-vault.key.dat, so a settings file written again (install.cmd -Reconfigure)
# gets the SAME key back: a new key could never open what the old one encrypted. Called by install.cmd and
# by every start (so the first update after this change, which restarts Echo, makes the key). Returns the
# key id (16 hex characters, as Settings would name it), never the key.
function Get-EchoVaultEntropy { return [Text.Encoding]::ASCII.GetBytes('Echo.LoginVault.v1') }

function Get-EchoVaultKeyId([byte[]]$Key) {
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $h = $sha.ComputeHash($Key) } finally { $sha.Dispose() }
    return (($h[0..7] | ForEach-Object { $_.ToString('x2') }) -join '')
}

function Initialize-EchoLoginVault([string]$Root) {
    Add-Type -AssemblyName System.Security
    $local  = Join-Path $Root 'config\application-local.properties'
    $mirror = Join-Path $Root 'config\login-vault.key.dat'
    if (-not (Test-Path $local)) { return '' }   # not installed yet: install.cmd writes the settings first
    $text = [IO.File]::ReadAllText($local)
    $key = $null
    if ($text -match '(?m)^[ \t]*echo\.login\.vault\.key[ \t]*=[ \t]*([A-Za-z0-9+/=]+)[ \t]*\r?$') {
        $key = [Convert]::FromBase64String($Matches[1])
        if ($key.Length -ne 32) { throw 'echo.login.vault.key in config\application-local.properties is not a 32-byte key.' }
    }
    $mirrorKey = $null
    if (Test-Path $mirror) {
        try { $mirrorKey = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($mirror), (Get-EchoVaultEntropy), 'LocalMachine') }
        catch { Write-Warning "config\login-vault.key.dat could not be read on this computer ($($_.Exception.Message)); it is left as it is." }
    }
    if ($key) {
        if (-not (Test-Path $mirror)) {
            [IO.File]::WriteAllBytes($mirror, [Security.Cryptography.ProtectedData]::Protect($key, (Get-EchoVaultEntropy), 'LocalMachine'))
        } elseif ($mirrorKey -and (Get-EchoVaultKeyId $mirrorKey) -ne (Get-EchoVaultKeyId $key)) {
            Write-Warning "config\login-vault.key.dat holds a different login vault key ($(Get-EchoVaultKeyId $mirrorKey)) than the settings ($(Get-EchoVaultKeyId $key)). Both are kept; Echo uses the settings' key."
        }
        return (Get-EchoVaultKeyId $key)
    }
    $made = $false
    if ($mirrorKey -and $mirrorKey.Length -eq 32) {
        $key = $mirrorKey
    } else {
        if (Test-Path $mirror) { throw 'config\login-vault.key.dat is there but cannot be read, so no new login vault key was made (it could not open the old one''s passwords). Nothing was changed.' }
        $key = New-Object byte[] 32
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($key)
        [IO.File]::WriteAllBytes($mirror, [Security.Cryptography.ProtectedData]::Protect($key, (Get-EchoVaultEntropy), 'LocalMachine'))
        $made = $true
    }
    $line = 'echo.login.vault.key=' + [Convert]::ToBase64String($key)
    $sep = if ($text.Length -gt 0 -and -not $text.EndsWith("`n")) { "`r`n" } else { '' }
    [IO.File]::AppendAllText($local, $sep + $line + "`r`n")
    $id = Get-EchoVaultKeyId $key
    if ($made) { Write-Host "  made the login vault key ($id): passwords saved in Echo are now kept encrypted" -ForegroundColor Yellow }
    else { Write-Host "  put the login vault key ($id) back into config\application-local.properties" -ForegroundColor Yellow }
    return $id
}

# ---- Story 7147: private folders -------------------------------------------------------------------------
# A check at work (2026-12-14) found the backup's unencrypted staging copy in C:\Users\Public, which every local
# sign-in may read, and config\ (the keys) open to Authenticated Users through the folder above it. These lock a
# folder to the person, SYSTEM and Administrators (plus, for staging, the SQL Server service) with inheritance cut
# off. Never throws: answers $null when done, else what went wrong.

# The person's accounts: this process's and, when an administrator elevated it, the desktop user's too.
function Get-EchoOwnerAccounts {
    $list = @([Security.Principal.WindowsIdentity]::GetCurrent().Name)
    $desk = Get-EchoDesktopAccount
    if ($desk -and ($list -notcontains $desk)) { $list += $desk }
    return $list
}

function Set-EchoPrivateFolder([string]$Path, [string[]]$ExtraModify = @()) {
    try {
        if (-not (Test-Path -LiteralPath $Path)) { New-Item -ItemType Directory -Force -Path $Path | Out-Null }
        $grants = @('*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F')
        foreach ($a in (Get-EchoOwnerAccounts)) { $grants += "${a}:(OI)(CI)F" }
        foreach ($a in $ExtraModify) { if ($a) { $grants += "${a}:(OI)(CI)M" } }
        $out = & icacls.exe $Path /inheritance:r /grant:r @grants 2>&1
        if ($LASTEXITCODE -ne 0) { return (($out | Out-String).Trim()) }
        return $null
    } catch { return $_.Exception.Message }
}

# config\ holds the keys: once its ACL is protected (inheritance cut) it is left alone, so a person may widen it.
function Protect-EchoConfigFolder([string]$Root) {
    $cfg = Join-Path $Root 'config'
    if (-not (Test-Path -LiteralPath $cfg)) { return $null }
    try { if ((Get-Acl -LiteralPath $cfg).AreAccessRulesProtected) { return $null } } catch { }
    $why = Set-EchoPrivateFolder $cfg
    if ($why) { return "config could not be locked to you, SYSTEM and Administrators: $why" }
    return 'locked config to you, SYSTEM and Administrators (Story 7147)'
}

# The SQL Server service's own account (NT SERVICE\MSSQL$X), or $null.
function Get-EchoSqlServiceAccount($conn) {
    try {
        $svc = [string](Invoke-EchoScalar $conn 'SELECT @@SERVICENAME')
        if (-not $svc) { return $null }
        if ($svc -eq 'MSSQLSERVER') { return 'NT SERVICE\MSSQLSERVER' }
        return "NT SERVICE\MSSQL`$$svc"
    } catch { return $null }
}

# Echo's backup staging folder (EchoBackup.java uses the same), locked; SQL Server reads and writes it.
# When Windows does not know the service's own account, the SERVICE group (S-1-5-6) stands in.
function Get-EchoBackupStaging([string]$Root, $conn) {
    $dir = Join-Path $Root 'backup-staging'
    $svc = Get-EchoSqlServiceAccount $conn
    $why = $null
    if ($svc) { $why = Set-EchoPrivateFolder $dir @($svc) }
    if (-not $svc -or $why) { $why = Set-EchoPrivateFolder $dir @('*S-1-5-6') }
    if ($why) { Write-Warning "The backup staging folder could not be locked: $why" }
    return $dir
}
