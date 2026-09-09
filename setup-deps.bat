@echo off
cd /d "%~dp0"
title 7rakni AI Studio - Setting up local plugins...
echo ============================================================
echo   📦 Initializing Local AI Plugins and Python Libraries
echo ============================================================

:: Check for bundled binary
if exist "7rakni-engine.exe" (
    echo [INFO] Found pre-compiled engine. No library setup needed.
    exit /b 0
)

:: Check for Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARN] Python not found in PATH.
    exit /b 0
)

:: Install Requirements directly or in venv if present
if exist "venv\Scripts\activate.bat" (
    call venv\Scripts\activate.bat
)

echo [INFO] Installing/verifying local AI libraries...
python -m pip install -r requirements-local.txt

echo [SUCCESS] Dependencies initialized!
echo ============================================================
pause
exit /b 0
