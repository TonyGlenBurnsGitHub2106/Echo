@echo off
rem Story 7000: copy Echo's agent skills (agent-skills\) into the agent's skills folder, filled in for this machine.
rem No administrator needed: it writes only under your own profile.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\Install-AgentSkills.ps1" %*
set "ECHO_RC=%errorlevel%"
echo.
pause
exit /b %ECHO_RC%
