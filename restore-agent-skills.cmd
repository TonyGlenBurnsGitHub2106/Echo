@echo off
rem Story 7000: unpack an encrypted skills backup into skills-restored-<stamp> (-File "<backup>"); never overwrites.
rem Asks for the passphrase unless SKILLS_BACKUP_PASSPHRASE is set. No administrator needed.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\AgentSkillsBackup.ps1" -Restore %*
set "ECHO_RC=%errorlevel%"
echo.
pause
exit /b %ECHO_RC%
