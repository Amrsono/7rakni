@echo off
title 7rakni - Starting Local AI...
color 0A

echo.
echo  ================================
echo   7rakni Local AI Startup
echo  ================================
echo.
echo  [1/2] Starting Ollama with CORS enabled...
start "Ollama Server" cmd /k "set OLLAMA_ORIGINS=* && ollama serve"

timeout /t 3 /nobreak >nul

echo  [2/2] Starting ngrok tunnel...
start "ngrok Tunnel" cmd /k "ngrok http --domain=overbite-avenue-astonish.ngrok-free.dev 11434"

timeout /t 2 /nobreak >nul

echo.
echo  ================================
echo   Both services are running!
echo.
echo   Your Ollama URL is always:
echo   https://overbite-avenue-astonish.ngrok-free.dev
echo.
echo   You can close this window.
echo  ================================
echo.
pause
