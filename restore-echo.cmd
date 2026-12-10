@echo off
rem Story 7050: puts an Echo backup back (Settings, Backups makes them). Restoring a database needs administrator.
call "%~dp0scripts\require-admin.cmd" restore-echo.cmd || exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Restore-Echo.ps1" %*
set "ECHO_RC=%errorlevel%"
rem Story 5653: always wait for a key, so the last message can be read before the window closes.
echo.
pause
exit /b %ECHO_RC%
