<#
.SYNOPSIS
    Switches "Start Echo when I sign in to Windows" on or off. Story 7012.

.DESCRIPTION
    Records the choice in config\echo-install.json ("autoStart") and makes the Startup shortcut agree:
    on makes Echo.lnk (it runs scripts\start-echo-at-logon.cmd, which needs no administrator), off puts it
    in the Recycle Bin. Settings -> Start with Windows runs this; so can a person. Every start and every
    update keeps the shortcut in step with the choice, so an update never undoes it.

    Prints one line: what it did.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, ParameterSetName = 'On')]  [switch]$On,
    [Parameter(Mandatory = $true, ParameterSetName = 'Off')] [switch]$Off
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'EchoCommon.ps1')

try {
    Set-EchoAutoStartChoice $root ([bool]$On)
    Write-Output (Sync-EchoStartupShortcut $root)
} catch {
    # One plain line, for Settings to show (Story 7012).
    Write-Output $_.Exception.Message
    exit 1
}
