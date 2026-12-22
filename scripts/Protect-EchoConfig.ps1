<#
.SYNOPSIS
    Locks Echo's config folder (the keys) to you, SYSTEM and Administrators. Story 7147.

.DESCRIPTION
    Echo tries this itself every time it starts. When install.cmd made config\ as administrator, the
    folder belongs to the Administrators group and a normal start may not change who can open it; then
    Echo leaves one notification saying to run lock-config.cmd once, as administrator. That is this.
    It changes nothing else.

.EXAMPLE
    lock-config.cmd
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'EchoCommon.ps1')

$cfg = Join-Path $root 'config'
if (-not (Test-Path -LiteralPath $cfg)) { Write-Host 'There is no config folder here: is Echo installed in this folder?' -ForegroundColor Yellow; exit 1 }
$why = Set-EchoPrivateFolder $cfg
if ($why) { Write-Host "config could not be locked: $why" -ForegroundColor Red; exit 1 }
Write-Host "config is now open only to $((Get-EchoOwnerAccounts) -join ', '), SYSTEM and Administrators." -ForegroundColor Green
