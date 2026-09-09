================================================================================
          7RAKNI AI STUDIO - macOS INSTALLATION & USER GUIDE (.TXT)
================================================================================

This guide provides step-by-step instructions for installing, configuring,
and running 7rakni AI Studio on macOS (Apple Silicon M1/M2/M3/M4 & Intel x86_64)
with 100% offline on-device AI generation and Apple Silicon Metal (MPS) hardware
acceleration.

--------------------------------------------------------------------------------
1. SYSTEM REQUIREMENTS
--------------------------------------------------------------------------------

- Operating System : macOS 11.0 (Big Sur), macOS 12 (Monterey), 
                     macOS 13 (Ventura), macOS 14 (Sonoma), or macOS 15 (Sequoia)
- Processor        : Apple Silicon (M1, M2, M3, M4) recommended, or Intel Core i7
- Memory (RAM)     : 16 GB Unified Memory (32 GB+ recommended for large models)
- Storage          : 10 GB free SSD space (50 GB+ for local Diffusers weights)
- Acceleration     : Native Metal Performance Shaders (MPS) & Apple Neural Engine

--------------------------------------------------------------------------------
2. INSTALLATION METHODS
--------------------------------------------------------------------------------

METHOD A: Standalone DMG Installer (Recommended for End-Users)
--------------------------------------------------------------
1. Double-click the downloaded "7rakni-AI-Studio.dmg" file to mount the disk image.
2. In the installer window that appears, drag the "7rakni AI Studio" icon 
   into the "Applications" shortcut folder.
3. Open Finder -> Applications -> Double-click "7rakni AI Studio".

* NOTE FOR FIRST-TIME OPENING (macOS Gatekeeper):
  If macOS displays:
  "7rakni AI Studio cannot be opened because it is from an unidentified developer"
  
  Simply do one of the following:
  a) Right-click (or Control-click) "7rakni AI Studio.app" in Applications 
     and choose "Open", then click "Open" on the prompt.
  b) Or open Terminal and paste this one command:
     xattr -cr /Applications/7rakni\ AI\ Studio.app


METHOD B: Building from Source on macOS (For Developers)
--------------------------------------------------------
1. Install prerequisites (Homebrew, Node.js, Python, and Rust):
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   brew install node python@3.11 rust

2. Clone the repository and install dependencies:
   git clone https://github.com/Amrsono/7rakni.git
   cd 7rakni
   npm install
   pip3 install -r requirements-local.txt

3. One-Click Compile the macOS DMG:
   chmod +x Build-Tauri-App.sh
   ./Build-Tauri-App.sh

4. The compiled installer will be in:
   src-tauri/target/release/bundle/dmg/7rakni AI Studio_1.0.0_aarch64.dmg

--------------------------------------------------------------------------------
3. LOCAL AI MODEL STORAGE (100% OFFLINE)
--------------------------------------------------------------------------------

7rakni runs 100% locally with ZERO cloud APIs. All AI model weights are loaded
from your local macOS user directory.

Default macOS Model Storage Path:
~/Library/Application Support/7rakni/models

To open this directory in macOS Finder:
- Method 1: In the 7rakni app, go to Settings -> Local AI Model Storage -> Click "Open".
- Method 2: In Terminal, run:
  mkdir -p ~/Library/Application\ Support/7rakni/models
  open ~/Library/Application\ Support/7rakni/models

Supported Model Weights:
- Text-to-Video : LTX-Video, CogVideoX-5B, AnimateDiff
- Image-to-Video: Stable Video Diffusion (SVD)
- Image Gen     : SDXL, FLUX.1-schnell
- Face Swap     : InsightFace (inswapper_128.onnx)

--------------------------------------------------------------------------------
4. APPLE SILICON METAL (MPS) HARDWARE ACCELERATION
--------------------------------------------------------------------------------

When launched on an Apple Silicon Mac (M1/M2/M3/M4), 7rakni automatically:
- Enables PyTorch MPS backend: torch.device("mps")
- Utilizes FP16 precision optimized for Apple Neural Engine & GPU cores
- Uses unified memory for fast zero-copy tensor execution
- Displays live hardware telemetry in the application header

--------------------------------------------------------------------------------
5. FREQUENTLY ASKED QUESTIONS (FAQ)
--------------------------------------------------------------------------------

Q: Where are my exported videos and audio files saved?
A: Outputs are saved to:
   ~/Movies/7rakni_Exports
   or inside the local project folder at ./local_outputs
   You can click "Reveal in Finder" on any item in the Project Gallery.

Q: Can I use 7rakni with no internet connection at all?
A: YES. 7rakni is strictly engineered for zero-API offline operation. 
   Once your model weights are in place, turn off Wi-Fi and create freely!

================================================================================
              7rakni AI Studio - 100% Offline Creative Freedom
================================================================================
