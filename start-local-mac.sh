#!/bin/bash
# 7rakni - Apple Silicon (Mac) 1-Click Local AI Launcher
# Supports M1 / M2 / M3 / M4 Apple Neural Engine & Metal (MPS)

echo "================================================================="
echo "   7rakni Local AI Engine - macOS / Apple Silicon (M1/M2/M3/M4)"
echo "================================================================="
echo ""

cd "$(dirname "$0")"

# Check Python 3 installation
if ! command -v python3 &> /dev/null; then
    echo "[!] Python 3 not found. Please install Python 3 or Homebrew (brew install python)."
    exit 1
fi

echo "[1/2] Checking Python dependencies..."
python3 -c "import fastapi, uvicorn, imageio, psutil, PIL, numpy" 2>/dev/null
if [ $? -ne 0 ]; then
    echo "[*] Installing Python requirements for macOS..."
    pip3 install fastapi uvicorn pydantic imageio[ffmpeg] psutil pillow numpy
fi

echo ""
echo "[2/2] Starting 7rakni Local Engine on http://127.0.0.1:8000..."
echo "      Metal (MPS) Apple Silicon acceleration is enabled."
echo ""
python3 local_engine.py
