@echo off
TITLE 7rakni - Enable Windows Auto-Start
color 0A
cls
echo =====================================================================
echo   Enabling 7rakni Background Auto-Start on Windows Boot...
echo =====================================================================
echo.
powershell -ExecutionPolicy Bypass -File "%~dp0Enable-AutoStart.ps1"
echo.
pause
