#!/usr/bin/env bash
set -e

echo "================================================================="
echo "       7rakni 100% Offline AI Studio - Tauri Native Builder"
echo "================================================================="
echo ""

# 1. Build Sidecar Binary
echo "[1/3] Freezing 100% Offline Python Sidecar Engine..."
python3 build-sidecar.py

# 2. Build Frontend
echo ""
echo "[2/3] Building React Vite Frontend Bundle..."
npm run build

# 3. Compile Tauri
echo ""
echo "[3/3] Compiling Tauri Native Executable (.dmg / app)..."
npm run tauri:build

echo ""
echo "================================================================="
echo " SUCCESS: Standalone Tauri App generated in src-tauri/target/release!"
echo "================================================================="
