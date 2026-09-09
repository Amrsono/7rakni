@echo off
cd /d "%~dp0"
title 7rakni - Build Windows Standalone Installer (.exe)
color 0B

echo =================================================================
echo        7rakni AI Studio - Windows Installer (.exe) Builder
echo =================================================================
echo.

echo [1/3] Compiling local AI Python Engine binary (7rakni-engine.exe)...
:: Suppress Pydantic/Torch warnings during build on Python 3.14
set PYTHONWARNINGS=ignore
python -m PyInstaller --noconfirm --clean 7rakni-engine.spec
if %errorlevel% neq 0 (
    echo [WARNING] PyInstaller failed, checking if pre-built engine exists...
    if not exist "7rakni-engine.exe" (
        echo [ERROR] 7rakni-engine.exe is missing!
        pause
        exit /b 1
    )
) else (
    if exist "dist\7rakni-engine.exe" (
        copy /y "dist\7rakni-engine.exe" "7rakni-engine.exe" >nul
    )
)

echo.
echo [2/3] Compiling React Vite production bundle...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Frontend build failed!
    pause
    exit /b 1
)

echo.
echo [3/3] Packaging standalone Windows Executable ^& NSIS Setup...
call npx electron-builder --win
if %errorlevel% neq 0 (
    echo [ERROR] Electron packaging failed!
    pause
    exit /b 1
)

echo.
echo =================================================================
echo  SUCCESS: Windows Installer (.exe) generated in "dist-electron"!
echo =================================================================
echo.
if exist dist-electron (
    explorer dist-electron
)
pause
