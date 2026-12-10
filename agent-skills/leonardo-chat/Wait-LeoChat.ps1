# Wait-LeoChat.ps1 -- wait in one Leonardo Chat room until there is a message for you, print it, exit.
#   & "$env:USERPROFILE\.copilot\skills\leonardo-chat\Wait-LeoChat.ps1" -Room 36 -After 440
# Prints "listening: ..." once, then "outcome: message" + the messages as JSON, or "outcome: error".
# Retries network errors and Leonardo restarts by itself. Your key: user environment variables LEO_CLIENT / LEO_CLIENT_KEY.
param(
    [Parameter(Mandatory = $true)][int]$Room,
    [int]$After = 0,
    [string]$BaseUrl = $env:LEO_URL,   # Story 7063: Leonardo's address lives in a user variable, not in the public repository
    [int]$MaxMinutes = 240
)
$ErrorActionPreference = 'Stop'
$code = $env:LEO_CLIENT;     if (-not $code) { $code = [Environment]::GetEnvironmentVariable('LEO_CLIENT', 'User') }
$key  = $env:LEO_CLIENT_KEY; if (-not $key)  { $key  = [Environment]::GetEnvironmentVariable('LEO_CLIENT_KEY', 'User') }
if (-not $code -or -not $key) { Write-Output "outcome: error"; Write-Output "Set the user environment variables LEO_CLIENT and LEO_CLIENT_KEY first."; exit 1 }
$h = @{ 'X-Leo-Client' = $code.Trim(); 'X-Leo-Client-Key' = $key.Trim() }
if (-not $BaseUrl) { Write-Output "outcome: error"; Write-Output "Set the user environment variable LEO_URL (Leonardo's address) first."; exit 1 }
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
        # 401 / 403 / 429: stop and tell Tony. Anything else (restart, 502, 503, no connection): retry every 30 seconds.
        $status = 0
        try { $status = [int]$_.Exception.Response.StatusCode } catch { $status = 0 }
        if ($status -eq 401 -or $status -eq 403 -or $status -eq 429) {
            Write-Output ("outcome: stop {0}" -f $status)
            Write-Output $_.Exception.Message
            exit 1
        }
        $fails++
        Write-Output ("retry: {0} {1} (try {2}, again in 30 seconds)" -f $status, $_.Exception.Message, $fails)
        Start-Sleep -Seconds 30
    }
}
Write-Output "outcome: cap"
exit 0
