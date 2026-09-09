"""
7rakni Tauri Sidecar Builder
Compiles local_engine.py into a standalone binary matching the Tauri target triple naming convention.
"""

import os
import sys
import shutil
import platform
import subprocess
from pathlib import Path

def get_target_triple():
    machine = platform.machine().lower()
    system = platform.system().lower()
    
    if system == "windows":
        if "64" in machine:
            return "x86_64-pc-windows-msvc.exe"
        else:
            return "i686-pc-windows-msvc.exe"
    elif system == "darwin":
        if machine in ["arm64", "aarch64"]:
            return "aarch64-apple-darwin"
        else:
            return "x86_64-apple-darwin"
    elif system == "linux":
        if machine in ["arm64", "aarch64"]:
            return "aarch64-unknown-linux-gnu"
        else:
            return "x86_64-unknown-linux-gnu"
    return "unknown"

def main():
    project_root = Path(__file__).parent.resolve()
    engine_script = project_root / "local_engine.py"
    binaries_dir = project_root / "src-tauri" / "binaries"
    binaries_dir.mkdir(parents=True, exist_ok=True)
    
    target_name = f"7rakni-engine-{get_target_triple()}"
    output_bin = binaries_dir / target_name
    
    print("=" * 65)
    print(f"Building Tauri Sidecar Engine: {target_name}")
    print(f"Target Binary Path: {output_bin}")
    print("=" * 65)
    
    # Check if pyinstaller is available
    pyinstaller_cmd = shutil.which("pyinstaller")
    if not pyinstaller_cmd:
        print("[INFO] PyInstaller not detected. Installing pyinstaller...")
        subprocess.run([sys.executable, "-m", "pip", "install", "pyinstaller"], check=True)
        pyinstaller_cmd = shutil.which("pyinstaller") or [sys.executable, "-m", "PyInstaller"]

    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm",
        "--onedir" if "--onedir" in sys.argv else "--onefile",
        "--clean",
        "--name", "7rakni-engine",
        str(engine_script)
    ]
    
    print(f"Running: {' '.join(cmd)}")
    res = subprocess.run(cmd, cwd=str(project_root))
    
    if res.returncode == 0:
        dist_bin = project_root / "dist" / ("7rakni-engine.exe" if sys.platform == "win32" else "7rakni-engine")
        if dist_bin.exists():
            shutil.copy2(dist_bin, output_bin)
            print(f"\n[SUCCESS] Sidecar binary created at: {output_bin}")
        else:
            print(f"[WARN] Dist binary not found at {dist_bin}")
    else:
        print(f"\n[ERROR] PyInstaller failed with code {res.returncode}")

if __name__ == "__main__":
    main()
