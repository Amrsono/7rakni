@echo off
cd /d "%~dp0"
title 7rakni - Tauri Standalone Desktop Builder (.exe)
color 0B

echo =================================================================
echo        7rakni 100%% Offline AI Studio - Tauri Native Builder
echo =================================================================
echo.

:: 1. Check Python
where python >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found in PATH!
    echo Please install Python 3.10+ from https://python.org
    pause
    exit /b 1
)

:: 2. Check Rust & Cargo (Required for Tauri native compilation)
where cargo >nul 2>&1
if %errorlevel% neq 0 (
    echo =================================================================
    echo [ERROR] Rust / Cargo compiler is not installed or not in PATH!
    echo =================================================================
    echo.
    echo Tauri requires the Rust toolchain to compile native Windows (.exe) binaries.
    echo.
    echo How to install Rust:
    echo   1. Run this command in PowerShell / Command Prompt:
    echo        winget install Rustlang.Rustup
    echo      or download and run rustup-init from: https://rustup.rs
    echo.
    echo   2. Close and re-open this terminal after installation.
    echo.
    echo * ALTERNATIVE:
    echo   You can build the standalone Windows (.exe) installer without Rust
    echo   by running: Build-Windows-Installer.bat
    echo =================================================================
    echo.
    pause
    exit /b 1
)

:: 3. Build Python Sidecar Binary
echo [1/3] Freezing 100%% Offline Python Sidecar Engine...
python build-sidecar.py
if %errorlevel% neq 0 (
    echo [WARN] Sidecar build encountered an issue, proceeding with script...
)

:: 4. Build Vite Frontend
echo.
echo [2/3] Building React Vite Frontend Bundle...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Frontend build failed!
    pause
    exit /b 1
)

:: 5. Run Tauri Build
echo.
echo [3/3] Compiling Tauri Native Windows Executable (.exe)...
call npx @tauri-apps/cli build
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Tauri compilation failed! Check errors above.
    pause
    exit /b 1
)

echo.
echo =================================================================
echo  SUCCESS: Standalone Tauri App generated in "src-tauri/target/release"!
echo =================================================================
echo.
if exist "src-tauri\target\release\bundle\nsis" (
    explorer "src-tauri\target\release\bundle\nsis"
) else if exist "src-tauri\target\release\bundle\msi" (
    explorer "src-tauri\target\release\bundle\msi"
) else (
    explorer "src-tauri\target\release"
)
pause
