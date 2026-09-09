# 🎬 7rakni AI Studio — 100% Offline Desktop AI Suite

**7rakni** is a cross-platform desktop application built with **Tauri 2.0**, **React 19**, and an embedded **PyTorch/Diffusers Execution Engine**. It delivers AI video generation, image creation, voice cloning, lip-syncing, and video editing running entirely on your computer's local hardware—**with zero external Web APIs**.

---

## ✨ Key Features

- **🎥 Text-to-Video & Image-to-Video**: Local neural rendering with director camera controls (Pan, Tilt, Zoom, Roll).
- **⚡ 100% Offline & Private**: Zero external cloud APIs. All computation, model loading, and rendering happen on-device.
- **🚀 Native Hardware Acceleration**:
  - **Windows**: NVIDIA CUDA / TensorRT GPU acceleration.
  - **macOS**: Apple Silicon Metal (MPS) & Apple Neural Engine acceleration.
  - **CPU Fallback**: Multi-threaded SIMD CPU engine.
- **📁 Local Model Storage**: Load weights from `%LOCALAPPDATA%/7rakni/models` (Windows) or `~/Library/Application Support/7rakni/models` (macOS).
- **🎨 AI Image Studio**: Inpainting, outpainting, background removal, upscaling, and photo restoration.
- **🎙️ Audio Studio & Lip-Sync**: Local speech synthesis, sound effects generation, and video lip-sync.
- **🤖 Local AI Creative Director**: Embedded WebLLM / Ollama agent for local prompting and scene design.

---

## 📖 Installation Guides

- 🪟 **[Windows Installation & WiX Setup Guide](file:///c:/New%20projects/7rakni/walkthrough.md)**
- 🍏 **[macOS Installation & DMG Guide](file:///c:/New%20projects/7rakni/README_MACOS.md)**

---

## 🛠️ Quick Start

### Windows One-Click Launch & Build
- **Launch Development Studio**: Double-click `Start-7rakni-Desktop.bat` or run `npm run tauri:dev`
- **Build Windows Installer (.exe / .msi)**: Double-click `Build-Tauri-App.bat`

### macOS Launch & Build
- **Compile Standalone DMG**: Run `./Build-Tauri-App.sh`
- **Launch Development Mode**: `npm run tauri:dev`

---

## 🏛️ Architecture Overview

```
7rakni Native Desktop App (Tauri 2.0)
 ├── Frontend: React 19 + Vite (dist/)
 ├── Desktop Bridge: Tauri IPC & Hardware Telemetry
 ├── Python Sidecar: 7rakni-engine (FastAPI on Port 8000)
 └── Hardware Acceleration: NVIDIA CUDA (Windows) / Metal MPS (macOS)
```

---

## 📜 License
MIT License. Created by the 7rakni Team.
