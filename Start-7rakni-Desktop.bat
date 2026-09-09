@echo off
title 7rakni - Native Windows Desktop AI Studio
color 0A

echo =================================================================
echo        7rakni 100%% Local AI Studio - Native Windows App
echo =================================================================
echo.

:: 1. Verify Node and Python
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please install Node.js from https://nodejs.org
    pause
    exit /b 1
)

where python >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python is not installed or not in PATH!
    echo Please install Python 3.10+ from https://python.org
    pause
    exit /b 1
)

echo [1/2] Building latest frontend bundle...
call npm run build

echo.
echo [2/2] Launching 7rakni Native Windows Desktop App...
npx electron .

echo.
echo 7rakni Desktop session finished.
