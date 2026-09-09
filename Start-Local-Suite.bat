@echo off
cd /d "%~dp0"
SETLOCAL EnableDelayedExpansion
title 7rakni AI Studio - Local Suite Starter

echo ============================================================
echo   🎬 7rakni AI Studio — 100%% Offline Initialization
echo ============================================================

:: 1. Check Python
python --version >nul 2>&1
if %%ERRORLEVEL%% neq 0 (
    echo [ERROR] Python not found. Please install Python 3.10+ and add it to PATH.
    pause
    exit /b 1
)

:: 2. Setup Virtual Environment
if not exist "venv\" (
    echo [INFO] Creating Python virtual environment (one-time setup)...
    python -m venv venv
)

:: 3. Install Dependencies
echo [INFO] Verifying Python dependencies...
call venv\Scripts\activate.bat
python -m pip install --upgrade pip --quiet
python -m pip install -r requirements-local.txt --quiet

:: 4. Start Local Engine in Background
echo [INFO] Starting 7rakni AI Engine (Port 8000)...
start /B python local_engine.py > engine_startup.log 2>&1

:: 5. Launch Tauri App
echo [INFO] Launching 7rakni Studio Desktop...
if exist "src-tauri\target\release\7rakni.exe" (
    start "" "src-tauri\target\release\7rakni.exe"
) else (
    echo [WARN] Release binary not found. Launching in Dev Mode (requires npm)...
    npm run tauri:dev
)

echo [SUCCESS] 7rakni Suite is initializing.
echo ============================================================
exit /b 0
