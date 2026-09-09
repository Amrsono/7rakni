@echo off
cd /d "%~dp0"
title 7rakni - 100% Local AI Studio
color 0B

echo ===================================================
echo     7rakni 100%% Local AI Studio (Zero-API Edition)
echo ===================================================
echo.

:: 1. Check Python installation
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python is not installed or not in PATH!
    echo Please install Python 3.10 or 3.11 from python.org
    pause
    exit /b 1
)

:: 2. Start Local AI Engine (FastAPI on Port 8000)
echo [1/3] Starting 7rakni Local AI Engine (Port 8000)...
start "7rakni Local Engine" cmd /k "python local_engine.py"

:: 3. Start Ollama with CORS
echo [2/3] Starting Local LLM Director (Ollama on Port 11434)...
start "7rakni Ollama" cmd /k "set OLLAMA_ORIGINS=* && ollama serve"

:: 4. Start Web Studio (Vite)
echo [3/3] Starting 7rakni Studio Frontend (Port 5173)...
timeout /t 2 /nobreak >nul
start "7rakni Studio Web" cmd /k "npm run dev"

echo.
echo ===================================================
echo   All 7rakni Local Services are running!
echo.
echo   Local Engine:  http://127.0.0.1:8000
echo   Local LLM:     http://127.0.0.1:11434
echo   Studio App:    http://localhost:5173
echo.
echo   Opening 7rakni Studio in your browser...
echo ===================================================
echo.

timeout /t 3 /nobreak >nul
start http://localhost:5173

pause
