# Wait-LeoChat.ps1 -- wait in one Leonardo Chat room until there is a message for you, print it, exit.
#   & "$env:USERPROFILE\.copilot\skills\leonardo-chat\Wait-LeoChat.ps1" -Room 36 -After 440
# Prints "listening: ..." once, then "outcome: message" + the messages as JSON, or "outcome: error".
# Retries network errors and Leonardo restarts by itself. Your key: %USERPROFILE%\.copilot\secrets\leonardo-client.txt
param(
    [Parameter(Mandatory = $true)][int]$Room,
    [int]$After = 0,
    [string]$BaseUrl = 'https://leonardo-web.com',
    [int]$MaxMinutes = 240
)
$ErrorActionPreference = 'Stop'
$keyFile = Join-Path $env:USERPROFILE '.copilot\secrets\leonardo-client.txt'
if (-not (Test-Path $keyFile)) { Write-Output "outcome: error"; Write-Output "No key file at $keyFile (line 1 = client code, line 2 = key)."; exit 1 }
$lines = @(Get-Content $keyFile)
$h = @{ 'X-Leo-Client' = $lines[0].Trim(); 'X-Leo-Client-Key' = $lines[1].Trim() }
$base = $BaseUrl.TrimEnd('/')
$until = (Get-Date).AddMinutes($MaxMinutes)
$fails = 0
$said = $false
while ((Get-Date) -lt $until) {
    try {
        $r = Invoke-RestMethod -TimeoutSec 70 -Headers $h -Uri "$base/api/chat-agent/wait?room=$Room&after=$After&seconds=50"
        $fails = 0
        if (-not $said) { Write-Output ("listening: room {0} after {1} ({2})" -f $Room, $After, $r.listening); $said = $true }
        if ($r.restarting) { Start-Sleep -Seconds ([Math]::Max(5, [int]$r.retryAfterSeconds)); continue }
        if ($r.quiet) { continue }
        # @( ) around the list: one message must still count as one (PowerShell 5.1 has no .Count on a bare object)
        $msgs = @($r.messages)
        $catch = @($r.catchUp)
        if ($msgs.Count -gt 0 -or $catch.Count -gt 0) {
            Write-Output "outcome: message"
            Write-Output (@{ messages = $msgs; catchUp = $catch } | ConvertTo-Json -Depth 6)
            exit 0
        }
    } catch {
        $fails++
        Write-Output ("retry: {0}" -f $_.Exception.Message)
        if ($fails -ge 10) { Write-Output "outcome: error"; exit 1 }
        Start-Sleep -Seconds ([Math]::Min(60, 5 * $fails))
    }
}
Write-Output "outcome: cap"
exit 0
