# 🍏 7rakni AI Studio — macOS Installation & User Guide

This guide provides instructions for installing, configuring, and running **7rakni AI Studio** on **macOS (Apple Silicon M1/M2/M3/M4 & Intel x86_64)** with 100% offline on-device AI generation and Apple Silicon Metal (MPS) hardware acceleration.

---

## ⚡ System Requirements

| Component | Minimum | Recommended |
| :--- | :--- | :--- |
| **Operating System** | macOS 11.0 (Big Sur) | macOS 13 (Ventura), 14 (Sonoma), or 15 (Sequoia) |
| **Processor** | Apple Silicon (M1/M2/M3/M4) or Intel Core i7 | Apple Silicon (M-Series Pro / Max / Ultra) |
| **Memory (RAM)** | 16 GB Unified Memory | 32 GB+ Unified Memory |
| **Storage** | 10 GB free SSD space | 50 GB+ for local Diffusers weights |
| **Hardware Engine** | Metal Performance Shaders (MPS) | Apple Neural Engine + Metal GPU |

---

## 🚀 Installation Methods

### Method 1: Using the Standalone DMG Installer (Recommended)

1. **Mount the DMG**:
   - Double-click the downloaded `7rakni-AI-Studio.dmg` file to open the installer window.

2. **Install to Applications**:
   - Drag the **7rakni AI Studio** icon into the **Applications** shortcut in the window.

3. **Launch the App**:
   - Open **Finder** → **Applications** → double-click **7rakni AI Studio** (or launch from **Spotlight** / **Launchpad**).

> [!NOTE]
> **First-Time macOS Gatekeeper Notice:**
> If macOS displays a message saying *"7rakni AI Studio cannot be opened because it is from an unidentified developer"*:
> 1. Right-click (or Control-click) on `7rakni AI Studio.app` in `/Applications` and select **Open**.
> 2. Click **Open** in the confirmation dialog.
> 
> *Alternatively, run this one-line command in Terminal:*
> ```bash
> xattr -cr /Applications/7rakni\ AI\ Studio.app
> ```

---

### Method 2: Building from Source on macOS

If you are developing or compiling the latest source on your Mac:

#### 1. Install Prerequisites
Ensure you have **Homebrew**, **Node.js 18+**, **Python 3.10+**, and **Rust**:
```bash
# Install Homebrew (if not already installed)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js, Python, and Rust
brew install node python@3.11 rust
```

#### 2. Clone and Install Dependencies
```bash
git clone https://github.com/Amrsono/7rakni.git
cd 7rakni

# Install Node dependencies
npm install

# Install Python engine dependencies
pip3 install -r requirements-local.txt
```

#### 3. One-Click Compile the macOS DMG
Run the automated macOS build script:
```bash
chmod +x Build-Tauri-App.sh
./Build-Tauri-App.sh
```

The compiled standalone installer will be available at:
```
src-tauri/target/release/bundle/dmg/7rakni AI Studio_1.0.0_aarch64.dmg
```

---

## 🧠 Local AI Model Storage on macOS

7rakni operates **100% offline with zero cloud APIs**. AI weights and checkpoints are loaded from your local macOS application support directory.

### Default macOS Model Path:
```
~/Library/Application Support/7rakni/models
```

### How to Access the Model Folder:
1. Open **7rakni AI Studio**.
2. Go to **Settings** → scroll to **Local AI Model Storage**.
3. Click the **Open** button to open the folder directly in **macOS Finder**.

*Or open it directly via Terminal:*
```bash
mkdir -p ~/Library/Application\ Support/7rakni/models
open ~/Library/Application\ Support/7rakni/models
```

### Adding Model Weights:
Drop your Hugging Face Diffusers models or `.safetensors` checkpoints into the folder:
- **Text-to-Video**: `LTX-Video`, `CogVideoX-5B`, `AnimateDiff`
- **Image-to-Video**: `Stable Video Diffusion (SVD)`
- **Image Generation**: `SDXL`, `FLUX.1-schnell`
- **Face Swap**: `InsightFace (inswapper_128.onnx)`

---

## ⚙️ Apple Silicon MPS (Metal) Acceleration

When running on Apple Silicon (M1/M2/M3/M4), 7rakni automatically configures:
- **PyTorch MPS Backend**: `torch.device("mps")`
- **Precision**: `float16` / `bfloat16` optimized for Apple Neural Engine
- **Zero Memory Bottleneck**: Direct unified memory access between CPU and GPU
- **Hardware Telemetry**: View live memory usage directly in the top HUD status bar.

---

## 🛠️ macOS Troubleshooting & FAQ

### Q: The app opens but says "Local Engine Offline"?
Make sure port `8000` is free on your Mac. You can test the engine manually by running:
```bash
python3 local_engine.py
```

### Q: Where are generated videos and images saved?
Generated media files are saved to:
```
~/Movies/7rakni_Exports
# or inside the app's local output directory:
c:/New projects/7rakni/local_outputs
```
Click **Reveal in Finder** on any generation in the Project Gallery to view the actual file.

### Q: Can I run 7rakni completely disconnected from the Internet?
**Yes!** 7rakni is built with strict offline constraints. Once installed with your desired model checkpoints, disconnect Wi-Fi and the app will generate and render smoothly using only your Mac's hardware resources.
