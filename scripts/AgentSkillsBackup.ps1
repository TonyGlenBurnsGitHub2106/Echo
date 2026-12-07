# AgentSkillsBackup.ps1 -- encrypted backups of the agent's skills folder (Story 7000, 2026-12-07).
#
# Tony: "I am concerned about the one drive skills backup unless they are compressed and or encoded, as I think
# others, other than Tony, have access to one drive at work ... If we do encrypt ... we would need ... how to
# decrypt." So a backup is ONE file, zipped and then encrypted with a passphrase only Tony holds:
#   AES-256-CBC, key from PBKDF2-SHA256 (200,000 rounds, random salt), then HMAC-SHA256 over the whole file
#   (encrypt-then-MAC), so a wrong passphrase or a damaged file is refused, never half-restored.
# Not Windows DPAPI on purpose: DPAPI opens only on the same Windows account, so a rebuilt machine could not
# read its own backup. Nothing to install: .NET in Windows PowerShell 5.1.
#
#   backup-agent-skills.cmd  -Destination "C:\Users\me\OneDrive - Company\SkillsBackup"
#   restore-agent-skills.cmd -File "...\agent-skills-20261207-170000.skb"
#   .\scripts\AgentSkillsBackup.ps1 [-Restore] [-AgentHome <folder>] [-Destination <folder>] [-File <backup>] [-To <folder>]
#
# The passphrase: user environment variable SKILLS_BACKUP_PASSPHRASE if set (Rex's suggestion: backups can run
# without a prompt), otherwise it is asked for (twice when backing up). It is never written anywhere by this script.
# Backup: zips <AgentHome>\skills and <AgentHome>\copilot-instructions.md. The destination is remembered in
# <AgentHome>\agent-skills-backup.json (a folder path only).
# Restore: never overwrites. It unpacks into <AgentHome>\skills-restored-<stamp>\; move what you need from there.
param(
    [switch]$Restore,
    [string]$AgentHome = (Join-Path $env:USERPROFILE '.copilot'),
    [string]$Destination = '',
    [string]$File = '',
    [string]$To = '',
    [switch]$KeepTemp
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$MAGIC = [Text.Encoding]::ASCII.GetBytes('ECHOSKB1')
$ROUNDS = 200000

function Get-Passphrase([bool]$confirm) {
    $env = [Environment]::GetEnvironmentVariable('SKILLS_BACKUP_PASSPHRASE')
    if (-not $env) { $env = [Environment]::GetEnvironmentVariable('SKILLS_BACKUP_PASSPHRASE', 'User') }
    if ($env) { Write-Host 'Using the passphrase in SKILLS_BACKUP_PASSPHRASE.'; return $env }
    for ($try = 0; $try -lt 3; $try++) {
        $a = Read-Host -AsSecureString 'Backup passphrase'
        $p = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($a))
        if (-not $p) { throw 'No passphrase given. Nothing was done.' }
        if ($p.Length -lt 12) { Write-Host 'Use at least 12 characters.' -ForegroundColor Yellow; continue }
        if (-not $confirm) { return $p }
        $b = Read-Host -AsSecureString 'Type it again'
        $q = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($b))
        if ($p -ceq $q) { return $p }
        Write-Host 'They do not match. Try again.' -ForegroundColor Yellow
    }
    throw 'No passphrase after three tries. Nothing was done.'
}

function Get-Keys([string]$pass, [byte[]]$salt, [int]$rounds) {
    $kdf = New-Object Security.Cryptography.Rfc2898DeriveBytes($pass, $salt, $rounds, [Security.Cryptography.HashAlgorithmName]::SHA256)
    $all = $kdf.GetBytes(64)
    $kdf.Dispose()
    return @{ Enc = [byte[]]$all[0..31]; Mac = [byte[]]$all[32..63] }
}

function Test-SameBytes([byte[]]$a, [byte[]]$b) {
    if ($a.Length -ne $b.Length) { return $false }
    $d = 0; for ($i = 0; $i -lt $a.Length; $i++) { $d = $d -bor ($a[$i] -bxor $b[$i]) }
    return $d -eq 0
}

function Protect-Bytes([byte[]]$plain, [string]$pass) {
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $salt = New-Object byte[] 16; $rng.GetBytes($salt)
    $iv = New-Object byte[] 16; $rng.GetBytes($iv)
    $keys = Get-Keys $pass $salt $ROUNDS
    $aes = [Security.Cryptography.Aes]::Create(); $aes.KeySize = 256; $aes.Mode = 'CBC'; $aes.Padding = 'PKCS7'
    $aes.Key = $keys.Enc; $aes.IV = $iv
    $enc = $aes.CreateEncryptor(); $cipher = $enc.TransformFinalBlock($plain, 0, $plain.Length); $aes.Dispose()
    $ms = New-Object IO.MemoryStream
    $ms.Write($MAGIC, 0, 8); $ms.Write($salt, 0, 16); $ms.Write($iv, 0, 16)
    $r = [BitConverter]::GetBytes([int]$ROUNDS); $ms.Write($r, 0, 4)
    $ms.Write($cipher, 0, $cipher.Length)
    $body = $ms.ToArray()
    $hmac = New-Object Security.Cryptography.HMACSHA256(, $keys.Mac); $tag = $hmac.ComputeHash($body); $hmac.Dispose()
    return [byte[]]($body + $tag)
}

function Unprotect-Bytes([byte[]]$all, [string]$pass) {
    if ($all.Length -lt 8 + 16 + 16 + 4 + 16 + 32) { throw 'That file is too short to be a skills backup.' }
    if (-not (Test-SameBytes $all[0..7] $MAGIC)) { throw 'That file is not a skills backup (wrong header).' }
    $salt = [byte[]]$all[8..23]; $iv = [byte[]]$all[24..39]; $rounds = [BitConverter]::ToInt32($all, 40)
    $body = [byte[]]$all[0..($all.Length - 33)]; $tag = [byte[]]$all[($all.Length - 32)..($all.Length - 1)]
    $keys = Get-Keys $pass $salt $rounds
    $hmac = New-Object Security.Cryptography.HMACSHA256(, $keys.Mac); $want = $hmac.ComputeHash($body); $hmac.Dispose()
    if (-not (Test-SameBytes $want $tag)) { throw 'Wrong passphrase, or the file is damaged. Nothing was restored.' }
    $cipher = [byte[]]$all[44..($all.Length - 33)]
    $aes = [Security.Cryptography.Aes]::Create(); $aes.KeySize = 256; $aes.Mode = 'CBC'; $aes.Padding = 'PKCS7'
    $aes.Key = $keys.Enc; $aes.IV = $iv
    $dec = $aes.CreateDecryptor(); $plain = $dec.TransformFinalBlock($cipher, 0, $cipher.Length); $aes.Dispose()
    return $plain
}

# Tony's house rule: nothing is ever permanently deleted, only sent to the Recycle Bin (Rex, 2026-12-07, caught it).
function Send-ToRecycleBin([string]$path) {
    if (-not (Test-Path $path)) { return }
    Add-Type -AssemblyName Microsoft.VisualBasic
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($path, 'OnlyErrorDialogs', 'SendToRecycleBin')
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$work = Join-Path $env:TEMP "agent-skills-$stamp"
$memo = Join-Path $AgentHome 'agent-skills-backup.json'

if (-not $Restore) {
    if (-not $Destination -and (Test-Path $memo)) { $Destination = (Get-Content $memo -Raw | ConvertFrom-Json).destination }
    if (-not $Destination) { throw 'Say where the backup goes: -Destination "<folder>" (your OneDrive skills backup folder). It is remembered after the first time.' }
    $skills = Join-Path $AgentHome 'skills'
    if (-not (Test-Path $skills)) { throw "No skills folder at $skills." }
    $pass = Get-Passphrase $true
    New-Item -ItemType Directory -Force -Path (Join-Path $work 'pack') | Out-Null
    Copy-Item -Path $skills -Destination (Join-Path $work 'pack\skills') -Recurse
    $inst = Join-Path $AgentHome 'copilot-instructions.md'
    if (Test-Path $inst) { Copy-Item $inst (Join-Path $work 'pack') }
    $zip = Join-Path $work 'skills.zip'
    [IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $work 'pack'), $zip)
    $out = Protect-Bytes ([IO.File]::ReadAllBytes($zip)) $pass
    New-Item -ItemType Directory -Force -Path $Destination | Out-Null
    $target = Join-Path $Destination "agent-skills-$stamp.skb"
    [IO.File]::WriteAllBytes($target, $out)
    # prove it opens before saying it is done
    $check = Unprotect-Bytes ([IO.File]::ReadAllBytes($target)) $pass
    if ($check.Length -ne (Get-Item $zip).Length) { throw 'The backup did not read back the same. Do not rely on it.' }
    @{ destination = $Destination } | ConvertTo-Json | Set-Content -Path $memo -Encoding ascii
    if (-not $KeepTemp) { Send-ToRecycleBin $work }   # our own temporary copy (a plain zip), never the user's files
    Write-Host ("Backed up: {0} ({1:N0} KB, encrypted, checked)" -f $target, ((Get-Item $target).Length / 1KB))
} else {
    if (-not $File) { throw 'Say which backup: -File "<path to agent-skills-....skb>".' }
    if (-not (Test-Path $File)) { throw "No file at $File." }
    $pass = Get-Passphrase $false
    $plain = Unprotect-Bytes ([IO.File]::ReadAllBytes($File)) $pass
    if (-not $To) { $To = Join-Path $AgentHome "skills-restored-$stamp" }
    if (Test-Path $To) { throw "$To already exists. Nothing was overwritten." }
    New-Item -ItemType Directory -Force -Path $work | Out-Null
    $zip = Join-Path $work 'skills.zip'
    [IO.File]::WriteAllBytes($zip, $plain)
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $To)
    if (-not $KeepTemp) { Send-ToRecycleBin $work }
    Write-Host "Restored into $To"
    Write-Host "Nothing in your live skills was changed. Move the folders you need from $To\skills into $AgentHome\skills."
}
