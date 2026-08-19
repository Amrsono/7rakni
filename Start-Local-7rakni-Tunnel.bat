@echo off
TITLE 7rakni - Local Hardware Engine for Vercel Hosting
color 0B
cls
echo =====================================================================
echo   7rakni Local Hardware Engine + Remote Tunnel (for Vercel)
echo =====================================================================
echo.
echo   This script starts your Local Machine Engine (CPU/RAM/GPU)
echo   and connects it so your Vercel-hosted 7rakni app can do all
echo   rendering locally on your laptop/PC!
echo.
echo =====================================================================
echo.

cd /d "%~dp0"

echo [1/2] Checking Python dependencies...
python -c "import fastapi, uvicorn, imageio, psutil, PIL, numpy" 2>nul
if %errorlevel% neq 0 (
    echo [*] Installing missing Python requirements...
    pip install fastapi uvicorn pydantic imageio[ffmpeg] psutil pillow numpy
)

echo.
echo [2/2] Starting 7rakni Local AI Engine on port 8000...
start "7rakni Local AI Engine" cmd /k "python local_engine.py"

timeout /t 2 /nobreak >nul

echo.
echo =====================================================================
echo   Local Engine is LIVE at: http://127.0.0.1:8000
echo.
echo   To connect your Vercel deployment to this laptop:
echo   1. If testing on this laptop browser: Keep default http://127.0.0.1:8000
echo   2. For remote devices / Vercel HTTPS: Run ngrok http 8000 or
echo      cloudflared tunnel --url http://localhost:8000
echo   3. Paste the URL into Settings -> "7rakni Local Engine URL"
echo =====================================================================
echo.
pause
