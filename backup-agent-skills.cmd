@echo off
rem Story 7000: make one encrypted, dated backup of the agent skills (first time: -Destination "<folder>").
rem Asks for the passphrase unless SKILLS_BACKUP_PASSPHRASE is set. No administrator needed.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\AgentSkillsBackup.ps1" %*
set "ECHO_RC=%errorlevel%"
echo.
pause
exit /b %ECHO_RC%
