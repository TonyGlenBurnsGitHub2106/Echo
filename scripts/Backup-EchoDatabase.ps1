<#
.SYNOPSIS
    Backs up the Echo database to a dated .bak file. Story 5653.

.DESCRIPTION
    SQL Server itself writes a backup, so the file must go somewhere the SQL Server service may
    write. By default this is the server's own backup folder (a bare file name goes there); pass
    -Folder to choose another the service can reach. COPY_ONLY, so it never disturbs any backup
    plan the server already has. Afterwards it says where the file is.

    Every Update Echo runs this first, so these pile up (Story 7147: 55 of them, 2.4 GB, at work by
    2026-12-14). -Keep N keeps the newest N Echo backups in that folder and sends the older ones to the
    Recycle Bin -- only files named the way this script names them (<database>_yyyy_MM_dd__HH_mm_ss.bak),
    never anything else, and never straight off the disk. The default is 5; config\echo-install.json
    "updateBackupsKeep" changes it, and 0 keeps them all.

.EXAMPLE
    backup-echo.cmd
.EXAMPLE
    backup-echo.cmd -Folder D:\Backups\Echo
.EXAMPLE
    backup-echo.cmd -Keep 0
#>
[CmdletBinding()]
param(
    [string]$SqlServer,
    [string]$Database,
    [string]$SqlUser,
    [string]$SqlPassword,
    [string]$Folder,
    [int]$Keep = -1
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'EchoCommon.ps1')
$info = $null
try { $info = Read-EchoInstall $root } catch { }
if (-not $SqlServer -or -not $Database) {
    if (-not $info) { $info = Read-EchoInstall $root }
    if (-not $SqlServer) { $SqlServer = $info.sqlServer }
    if (-not $Database)  { $Database  = $info.database }
}
# Story 7147: how many to keep -- the -Keep given, else config's updateBackupsKeep, else 5.
if ($Keep -lt 0) {
    $Keep = 5
    if ($info -and ($info.PSObject.Properties.Name -contains 'updateBackupsKeep')) { $Keep = [int]$info.updateBackupsKeep }
}

$name = '{0}_{1}.bak' -f $Database, (Get-Date -Format 'yyyy_MM_dd__HH_mm_ss')
$target = if ($Folder) { Join-Path $Folder $name } else { $name }
$c = New-EchoConnection -SqlServer $SqlServer -Database 'master' -SqlUser $SqlUser -SqlPassword $SqlPassword
try {
    Invoke-EchoNonQuery $c "BACKUP DATABASE [$Database] TO DISK = N'$($target -replace "'", "''")' WITH COPY_ONLY, INIT, NAME = N'Echo backup'"
    $where = Invoke-EchoScalar $c @"
SELECT TOP 1 f.physical_device_name
FROM   msdb.dbo.backupset s JOIN msdb.dbo.backupmediafamily f ON f.media_set_id = s.media_set_id
WHERE  s.database_name = N'$Database' ORDER BY s.backup_finish_date DESC
"@
} finally { $c.Close() }
Write-Host "Echo database backed up to $where" -ForegroundColor Green

# Story 7147: keep the newest $Keep, the rest to the Recycle Bin. Only this script's own names.
$dir = Split-Path -Parent $where
if ($Keep -gt 0 -and (Test-Path $dir)) {
    $pattern = '^' + [regex]::Escape($Database) + '_\d{4}_\d{2}_\d{2}__\d{2}_\d{2}_\d{2}\.bak$'
    # SQL Server's own backup folder is often closed to everyone but the service and administrators: then say so.
    $mine = @(Get-ChildItem -LiteralPath $dir -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match $pattern } | Sort-Object Name -Descending)
    if ($mine.Count -eq 0) {
        Write-Host "  (older Echo backups in $dir could not be listed from this window; none were touched)"
    } else {
        $old = @($mine | Select-Object -Skip $Keep)
        if ($old.Count -gt 0) {
            Add-Type -AssemblyName Microsoft.VisualBasic
            $moved = 0
            foreach ($o in $old) {
                try {
                    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($o.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
                    $moved++
                } catch {
                    Write-Warning "Could not move $($o.Name) to the Recycle Bin: $($_.Exception.Message)"
                }
            }
            Write-Host "  kept the newest $Keep Echo backups; $moved older ones went to the Recycle Bin"
        }
    }
}
