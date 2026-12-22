<#
.SYNOPSIS
    Puts an Echo backup back: the database, Echo's files and the login vault key. Story 7050.

.DESCRIPTION
    Echo backs itself up once a week into one file (Settings, Backups): Echo-backup-<date>.echobak (encrypted with
    your backup passphrase) or .zip (when encryption is switched off). This script opens one and puts it back.

    Two ways to run it:

    restore-echo.cmd -File "<backup>"
        THE REAL RESTORE, over this Echo. Echo is stopped, today's database is backed up first (backup-echo.cmd's
        way), then the backup's database replaces it. The EchoFiles folder and the config folder are RENAMED to
        "...-before-restore-<stamp>", never deleted, and the backup's files take their place. Your sign-in
        settings for this computer (the database connection) are kept. Only the backup's login vault key comes
        back, so the saved logins in the restored database open. Then Echo starts again.

    restore-echo.cmd -File "<backup>" -AsDatabase EchoRestoreCheck
        A SIDE RESTORE, to look or to test: the database comes back under another name, the files and the config
        go into a folder beside it (-To, default backups\restore-<stamp>\), and nothing of the running Echo is
        touched. This is how a backup is proved to restore.

    The passphrase is asked for, or read from the environment variable ECHO_BACKUP_PASSPHRASE. A wrong passphrase
    or a damaged file is refused before anything is changed.

    Needs administrator (restoring a database needs it). The unencrypted working copy it makes goes to the
    Recycle Bin at the end, unless -KeepTemp.

.EXAMPLE
    restore-echo.cmd -File "C:\Users\me\OneDrive - Company\Echo Backups\Echo-backup-2026-12-09-220000.echobak"
.EXAMPLE
    restore-echo.cmd -File "...\Echo-backup-2026-12-09-220000.echobak" -AsDatabase EchoRestoreCheck
#>
[CmdletBinding()]
param(
    [string]$File,
    [string]$AsDatabase,
    [string]$To,
    [string]$SqlServer,
    [switch]$Yes,
    [switch]$KeepTemp
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'EchoCommon.ps1')
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$MAGIC = [Text.Encoding]::ASCII.GetBytes('ECHOBAK1')

# ---- the encrypted file: the same scheme as EchoBackup / BackupCipher.java ------------------------------------

function Test-SameBytes([byte[]]$a, [byte[]]$b) {
    if ($a.Length -ne $b.Length) { return $false }
    $d = 0; for ($i = 0; $i -lt $a.Length; $i++) { $d = $d -bor ($a[$i] -bxor $b[$i]) }
    return $d -eq 0
}

function Get-BackupPassphrase {
    $p = [Environment]::GetEnvironmentVariable('ECHO_BACKUP_PASSPHRASE')
    if ($p) { Write-Host 'Using the passphrase in ECHO_BACKUP_PASSPHRASE.'; return $p }
    $s = Read-Host -AsSecureString 'Backup passphrase'
    $p = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
    if (-not $p) { throw 'No passphrase given. Nothing was changed.' }
    return $p
}

# Checks the HMAC over the whole file first, then decrypts to $OutZip. Streams, so a large backup is fine.
function Expand-EncryptedBackup([string]$Path, [string]$Pass, [string]$OutZip) {
    $size = (Get-Item -LiteralPath $Path).Length
    if ($size -lt 44 + 16 + 32) { throw 'That file is too short to be an Echo backup. Nothing was changed.' }
    $fs = [IO.File]::OpenRead($Path)
    try {
        $header = New-Object byte[] 44
        [void]$fs.Read($header, 0, 44)
        if (-not (Test-SameBytes ([byte[]]$header[0..7]) $MAGIC)) { throw 'That file is not an encrypted Echo backup (wrong header). Nothing was changed.' }
        $salt = [byte[]]$header[8..23]; $iv = [byte[]]$header[24..39]; $rounds = [BitConverter]::ToInt32($header, 40)
        $kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes($Pass, $salt, $rounds, [Security.Cryptography.HashAlgorithmName]::SHA256)
        $all = $kdf.GetBytes(64); $kdf.Dispose()
        $encKey = [byte[]]$all[0..31]; $macKey = [byte[]]$all[32..63]
        # 1. the HMAC over everything but the last 32 bytes
        $hmac = New-Object Security.Cryptography.HMACSHA256(, $macKey)
        [void]$hmac.TransformBlock($header, 0, 44, $null, 0)
        $left = $size - 44 - 32
        $buf = New-Object byte[] 65536
        while ($left -gt 0) {
            $n = $fs.Read($buf, 0, [int][Math]::Min($buf.Length, $left))
            if ($n -le 0) { throw 'The backup file ended early. Nothing was changed.' }
            [void]$hmac.TransformBlock($buf, 0, $n, $null, 0); $left -= $n
        }
        [void]$hmac.TransformFinalBlock((New-Object byte[] 0), 0, 0)
        $tag = New-Object byte[] 32; [void]$fs.Read($tag, 0, 32)
        if (-not (Test-SameBytes $hmac.Hash $tag)) { throw 'Wrong passphrase, or the file is damaged. Nothing was changed.' }
        $hmac.Dispose()
        # 2. decrypt the body to the zip
        [void]$fs.Seek(44, 'Begin')
        $aes = [Security.Cryptography.Aes]::Create(); $aes.KeySize = 256; $aes.Mode = 'CBC'; $aes.Padding = 'PKCS7'
        $aes.Key = $encKey; $aes.IV = $iv
        $out = [IO.File]::Create($OutZip)
        $cs = New-Object Security.Cryptography.CryptoStream($out, $aes.CreateDecryptor(), 'Write')
        $left = $size - 44 - 32
        while ($left -gt 0) {
            $n = $fs.Read($buf, 0, [int][Math]::Min($buf.Length, $left))
            $cs.Write($buf, 0, $n); $left -= $n
        }
        $cs.FlushFinalBlock(); $cs.Dispose(); $out.Dispose(); $aes.Dispose()
    } finally { $fs.Dispose() }
}

function Send-ToRecycleBin([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return }
    Add-Type -AssemblyName Microsoft.VisualBasic
    if ((Get-Item -LiteralPath $Path).PSIsContainer) {
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($Path, 'OnlyErrorDialogs', 'SendToRecycleBin')
    } else {
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($Path, 'OnlyErrorDialogs', 'SendToRecycleBin')
    }
}

function Copy-Tree([string]$From, [string]$Into) {
    if (-not (Test-Path -LiteralPath $From)) { return 0 }
    New-Item -ItemType Directory -Force -Path $Into | Out-Null
    $n = 0
    Get-ChildItem -LiteralPath $From -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($From.TrimEnd('\').Length).TrimStart('\')
        $dest = Join-Path $Into $rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $_.FullName -Destination $dest
        $n++
    }
    return $n
}

# ---- 1. open the backup ----------------------------------------------------------------------------------------

if (-not $File) { $File = Read-Host 'Which backup? (the full path of an Echo-backup-....echobak or .zip file)' }
$File = $File.Trim('"')
if (-not (Test-Path -LiteralPath $File)) { throw "No file at $File. Nothing was changed." }
$info = Read-EchoInstall $root
if (-not $SqlServer) { $SqlServer = $info.sqlServer }
$liveDb = $info.database
$side = [bool]$AsDatabase
if ($side) { Assert-EchoDatabaseName $AsDatabase; if ($AsDatabase -eq $liveDb) { throw "-AsDatabase must be a NEW name, not Echo's own database ($liveDb). For the real restore leave -AsDatabase out." } }

# The working folder must be one SQL Server can read the database backup from: the same staging place Echo backs up to.
# Story 7147: Echo's own backup-staging folder, locked to you, SYSTEM, Administrators and SQL Server (it was
# C:\Users\Public, which every local sign-in may read, and this copy is NOT encrypted).
$sc = New-EchoConnection -SqlServer $SqlServer -Database 'master'
try { $stagingDir = Get-EchoBackupStaging $root $sc } finally { $sc.Close() }
$work = Join-Path $stagingDir "restore-$stamp"
New-Item -ItemType Directory -Force -Path $work | Out-Null
$zip = Join-Path $work 'backup.zip'
Write-Host "== Opening $File"
try {
    if ($File.ToLower().EndsWith('.echobak')) {
        $pass = Get-BackupPassphrase
        Expand-EncryptedBackup $File $pass $zip
        Write-Host '  passphrase right, file whole (checked before anything was opened)'
    } else {
        Copy-Item -LiteralPath $File -Destination $zip
    }
    $unpacked = Join-Path $work 'unpacked'
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $unpacked)
    $manifestPath = Join-Path $unpacked 'manifest.json'
    if (-not (Test-Path $manifestPath)) { throw 'This zip has no manifest.json, so it is not an Echo backup. Nothing was changed.' }
    $manifest = Get-Content $manifestPath -Raw | ConvertFrom-Json
    $bak = Get-ChildItem (Join-Path $unpacked 'database') -Filter '*.bak' | Select-Object -First 1
    if (-not $bak) { throw 'The backup holds no database file. Nothing was changed.' }
} catch {
    # Nothing was changed: the half-opened working copy goes to the Recycle Bin (a partly decrypted file is no use).
    if (-not $KeepTemp) { Send-ToRecycleBin $work }
    throw
}
Write-Host ("  made {0} on {1}, Echo {2}, database {3}" -f $manifest.made, $manifest.machine, $manifest.version, $manifest.database)

# ---- 2. the database ---------------------------------------------------------------------------------------

$target = if ($side) { $AsDatabase } else { $liveDb }
if (-not $side -and -not $Yes) {
    Write-Host ''
    Write-Host "This REPLACES the database $liveDb with the one in the backup (made $($manifest.made))." -ForegroundColor Yellow
    Write-Host 'Today''s database is backed up first, and today''s files and config are renamed, not deleted.' -ForegroundColor Yellow
    $a = Read-Host 'Type YES to go on'
    if ($a -cne 'YES') { Write-Host 'Nothing was changed.'; if (-not $KeepTemp) { Send-ToRecycleBin $work }; exit 2 }
}

$wasRunning = $false
if (-not $side) {
    if (Get-EchoProcess $root) {
        Write-Host '== Stopping Echo'
        & (Join-Path $PSScriptRoot 'Stop-Echo.ps1')
        $wasRunning = $true
    }
    Write-Host '== Backing up today''s database first'
    & (Join-Path $PSScriptRoot 'Backup-EchoDatabase.ps1') -SqlServer $SqlServer -Database $liveDb
}

$c = New-EchoConnection -SqlServer $SqlServer -Database 'master'
try {
    $cmd = $c.CreateCommand(); $cmd.CommandTimeout = 600
    $cmd.CommandText = "RESTORE FILELISTONLY FROM DISK = N'$($bak.FullName -replace "'", "''")'"
    $r = $cmd.ExecuteReader(); $files = @(); while ($r.Read()) { $files += [pscustomobject]@{ Logical = [string]$r['LogicalName']; Type = [string]$r['Type']; Physical = [string]$r['PhysicalName'] } }; $r.Close()
    $moves = ''
    if ($side) {
        $dataDir = [string](Invoke-EchoScalar $c "SELECT CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS NVARCHAR(400))")
        if (-not $dataDir) { $dataDir = Split-Path -Parent $files[0].Physical }
        foreach ($f in $files) {
            $ext = if ($f.Type -eq 'L') { '_log.ldf' } else { '.mdf' }
            $moves += ", MOVE N'$($f.Logical -replace "'", "''")' TO N'$((Join-Path $dataDir ($target + '_' + $f.Logical + $ext)) -replace "'", "''")'"
        }
        if ([int](Invoke-EchoScalar $c "SELECT COUNT(*) FROM sys.databases WHERE name = N'$($target -replace "'", "''")'") -gt 0) {
            throw "A database named $target already exists. Pick another -AsDatabase name. Nothing was changed."
        }
    } else {
        Invoke-EchoNonQuery $c "ALTER DATABASE [$($liveDb -replace '\]', ']]')] SET SINGLE_USER WITH ROLLBACK IMMEDIATE"
    }
    Write-Host "== Restoring the database as $target"
    $replace = if ($side) { '' } else { ', REPLACE' }
    try {
        Invoke-EchoNonQuery $c "RESTORE DATABASE [$($target -replace '\]', ']]')] FROM DISK = N'$($bak.FullName -replace "'", "''")' WITH RECOVERY$replace$moves"
    } finally {
        if (-not $side) { try { Invoke-EchoNonQuery $c "ALTER DATABASE [$($liveDb -replace '\]', ']]')] SET MULTI_USER" } catch { } }
    }
    # A database from another computer knows echo_app by that computer's login: tie it to this one's.
    Invoke-EchoNonQuery $c @"
IF EXISTS (SELECT 1 FROM sys.server_principals WHERE name = 'echo_app')
    EXEC (N'USE [$($target -replace '\]', ']]')]; IF EXISTS (SELECT 1 FROM sys.database_principals WHERE name = ''echo_app'') ALTER USER echo_app WITH LOGIN = echo_app')
"@
} finally { $c.Close() }
Write-Host '  database restored'

# ---- 3. the files and the keys -----------------------------------------------------------------------------

$nFiles = 0
if ($side) {
    if (-not $To) { $To = Join-Path $root "backups\restore-$stamp" }
    foreach ($part in 'EchoFiles', 'DailyWorkFiles', 'config') { $nFiles += Copy-Tree (Join-Path $unpacked $part) (Join-Path $To $part) }
    Write-Host "  $nFiles files and the config folder are in $To (the running Echo was not touched)"
} else {
    $filesDir = Get-EchoFilesFolder $root
    if (Test-Path -LiteralPath $filesDir) {
        Rename-Item -LiteralPath $filesDir -NewName ((Split-Path -Leaf $filesDir) + "-before-restore-$stamp")
        Write-Host "  today's files were renamed to $(Split-Path -Leaf $filesDir)-before-restore-$stamp"
    }
    $nFiles = Copy-Tree (Join-Path $unpacked 'EchoFiles') $filesDir
    if (Test-Path (Join-Path $unpacked 'DailyWorkFiles')) {
        $dwTo = Join-Path $root "DailyWorkFiles-from-backup-$stamp"
        $n2 = Copy-Tree (Join-Path $unpacked 'DailyWorkFiles') $dwTo
        Write-Host "  $n2 Daily Work files kept outside EchoFiles are in $dwTo. Move them to your Daily Work files folder (Settings shows it)."
    }
    Write-Host "  $nFiles files put back in $filesDir"
    # config: keep this computer's connection, bring back the login vault key so the restored logins open.
    $cfg = Join-Path $root 'config'
    $fromCfg = Join-Path $root "config-from-backup-$stamp"
    [void](Copy-Tree (Join-Path $unpacked 'config') $fromCfg)
    $local = Join-Path $cfg 'application-local.properties'
    $backupProps = Join-Path $fromCfg 'application-local.properties'
    if ((Test-Path $local) -and (Test-Path $backupProps)) {
        $oldLine = ([IO.File]::ReadAllLines($backupProps) | Where-Object { $_ -match '^\s*echo\.login\.vault\.key\s*=' } | Select-Object -First 1)
        if ($oldLine) {
            Copy-Item $local "$local.before-restore-$stamp"
            $lines = [IO.File]::ReadAllLines($local) | Where-Object { $_ -notmatch '^\s*echo\.login\.vault\.key\s*=' }
            [IO.File]::WriteAllLines($local, [string[]](@($lines) + $oldLine))
            $mirror = Join-Path $cfg 'login-vault.key.dat'
            if (Test-Path $mirror) { Rename-Item $mirror "login-vault.key.dat.before-restore-$stamp" }
            [void](Initialize-EchoLoginVault $root)
            Write-Host '  the backup''s login vault key is back, so saved logins open'
        }
    }
    Write-Host "  the backup's whole config folder is in $fromCfg, to read if needed"
}

if (-not $KeepTemp) { Send-ToRecycleBin $work; Write-Host '  the unencrypted working copy went to the Recycle Bin' }
else { Write-Host "  working copy kept in $work (it is NOT encrypted)" -ForegroundColor Yellow }

if (-not $side -and $wasRunning) {
    Write-Host '== Starting Echo'
    & (Join-Path $PSScriptRoot 'Start-Echo.ps1')
}
Write-Host ''
Write-Host "Restored: $($manifest.made) backup into $target." -ForegroundColor Green
