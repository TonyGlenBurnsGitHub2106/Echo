@echo off
rem Story 7147: lock config\ (the keys) to you, SYSTEM and Administrators. Needs administrator once.
call "%~dp0scripts\require-admin.cmd" lock-config.cmd || exit /b 1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Protect-EchoConfig.ps1" %*
set "ECHO_RC=%errorlevel%"
rem Story 5653: always wait for a key, so the last message can be read before the window closes.
echo.
pause
exit /b %ECHO_RC%
