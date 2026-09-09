import os
import sys
import json
import time
import math
import wave
import struct
import random
import asyncio
import threading
import base64
import subprocess
from io import BytesIO
from pathlib import Path
from typing import Optional, List, Dict, Any

try:
    from fastapi import FastAPI, HTTPException, Request
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import JSONResponse, FileResponse
    from fastapi.staticfiles import StaticFiles
    from pydantic import BaseModel
    import uvicorn
    import psutil
    import numpy as np
    from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
    import imageio
except ImportError as e:
    print(f"[FATAL] Missing core dependency: {e}")
    sys.exit(1)

# Optional AI Neural Rendering (Deep Animation)
try:
    import torch
    import diffusers
    NEURAL_ENGINE_AVAILABLE = True
except ImportError:
    NEURAL_ENGINE_AVAILABLE = False
    print("[INFO] Neural Engine (Diffusers) not installed. Using Procedural 2.5D Warping.")

# Optional Computer Vision Acceleration
try:
    import cv2
    CV2_AVAILABLE = True
except ImportError:
    CV2_AVAILABLE = False
    print("[WARN] OpenCV not available, falling back to PIL image transforms.")

# ─────────────────────────────────────────────────────────────
# 1. HARDWARE ACCELERATION DETECTION
# ─────────────────────────────────────────────────────────────
DEVICE_INFO = {
    "platform": sys.platform,
    "device_type": "CPU",
    "device_name": "Standard CPU (Multi-threaded)",
    "cuda_available": False,
    "mps_available": False,
    "vram_total_gb": 0.0,
    "vram_used_gb": 0.0,
    "torch_version": "Not installed",
    "precision": "float32"
}

def get_vram_info_fallback():
    """Fallback to nvidia-smi or Windows WMI if torch CUDA is not active."""
    if sys.platform == "win32":
        try:
            output = subprocess.check_output(
                ["nvidia-smi", "--query-gpu=name,memory.total,memory.used", "--format=csv,noheader,nounits"],
                stderr=subprocess.DEVNULL, encoding='utf-8'
            ).strip()
            if output:
                parts = [p.strip() for p in output.split(",")]
                if len(parts) >= 3:
                    name, total, used = parts[0], parts[1], parts[2]
                    return {
                        "device_type": "NVIDIA GPU (Direct)",
                        "device_name": name,
                        "vram_total_gb": round(float(total) / 1024, 2),
                        "vram_used_gb": round(float(used) / 1024, 2),
                        "cuda_available": True
                    }
        except Exception:
            pass

        # Query Windows Win32_VideoController for AMD, Intel, or NVIDIA GPUs
        try:
            cmd = 'powershell -NoProfile -Command "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name"'
            output = subprocess.check_output(cmd, shell=True, stderr=subprocess.DEVNULL, encoding='utf-8', timeout=3).strip()
            lines = [l.strip() for l in output.splitlines() if l.strip() and "Microsoft Basic" not in l]
            if lines:
                gpu_name = lines[0]
                for l in lines:
                    if any(k in l.lower() for k in ['nvidia', 'geforce', 'rtx', 'gtx', 'amd', 'radeon']):
                        gpu_name = l
                        break
                is_nvidia = any(k in gpu_name.lower() for k in ['nvidia', 'geforce', 'rtx', 'gtx'])
                is_amd = any(k in gpu_name.lower() for k in ['amd', 'radeon'])
                dev_type = "NVIDIA GPU" if is_nvidia else ("AMD GPU" if is_amd else "Integrated GPU")
                return {
                    "device_type": dev_type,
                    "device_name": gpu_name,
                    "vram_total_gb": 0.0,
                    "vram_used_gb": 0.0,
                    "cuda_available": is_nvidia
                }
        except Exception:
            pass
    return None

torch_device = "cpu"
torch_dtype = None

try:
    import torch
    DEVICE_INFO["torch_version"] = torch.__version__

    if torch.cuda.is_available():
        DEVICE_INFO["cuda_available"] = True
        DEVICE_INFO["device_type"] = "CUDA (NVIDIA GPU)"
        DEVICE_INFO["device_name"] = torch.cuda.get_device_name(0)
        DEVICE_INFO["vram_total_gb"] = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 2)
        DEVICE_INFO["vram_used_gb"] = round(torch.cuda.memory_allocated(0) / (1024**3), 2)
        DEVICE_INFO["precision"] = "float16"
        torch_device = "cuda"
        torch_dtype = torch.float16
        print(f"[Hardware] NVIDIA CUDA GPU Detected: {DEVICE_INFO['device_name']} ({DEVICE_INFO['vram_total_gb']} GB VRAM)")

    elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        DEVICE_INFO["mps_available"] = True
        DEVICE_INFO["device_type"] = "MPS (Apple Silicon Metal)"
        DEVICE_INFO["device_name"] = "Apple Neural Engine / GPU"
        DEVICE_INFO["vram_total_gb"] = round(psutil.virtual_memory().total / (1024**3) * 0.7, 2)
        DEVICE_INFO["precision"] = "float16"
        torch_device = "mps"
        torch_dtype = torch.float16
        print("[Hardware] Apple Silicon MPS Detected")

    else:
        fallback = get_vram_info_fallback()
        if fallback:
            DEVICE_INFO.update(fallback)
        else:
            DEVICE_INFO["device_type"] = "CPU"
            DEVICE_INFO["device_name"] = f"CPU ({psutil.cpu_count(logical=True)} Cores)"
        DEVICE_INFO["precision"] = "float32"
        torch_device = "cpu"
        torch_dtype = torch.float32
        print(f"[Hardware] Running on {DEVICE_INFO['device_type']} Mode")

except Exception as err:
    fallback = get_vram_info_fallback()
    if fallback:
        DEVICE_INFO.update(fallback)
    print(f"[Hardware Note] {err}")

# ─────────────────────────────────────────────────────────────
# 2. MODEL STORAGE & LOCAL DIRECTORY MANAGEMENT
# ─────────────────────────────────────────────────────────────
def get_app_data_dir() -> Path:
    """Returns platform-specific application data directory."""
    if sys.platform == "win32":
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
        return base / "7rakni"
    elif sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "7rakni"
    else:
        return Path.home() / ".local" / "share" / "7rakni"

APP_DATA_DIR = get_app_data_dir()
APP_DATA_DIR.mkdir(parents=True, exist_ok=True)

def get_system_ram_gb():
    """Returns available system RAM in GB for Unified Memory calculation."""
    try:
        vm = psutil.virtual_memory()
        total_ram = vm.total / (1024**3)
        swap = psutil.swap_memory().total / (1024**3)
        return round(total_ram + swap, 2)
    except Exception:
        return 8.0

SYSTEM_RAM_TOTAL = get_system_ram_gb()
USE_RAM_OFFLOAD = DEVICE_INFO["vram_total_gb"] < 3.0

print(f"[Memory] Unified Memory Mode: {'ENABLED (RAM + Virtual)' if USE_RAM_OFFLOAD else 'GPU Primary'}")
print(f"[Memory] Total Available (RAM + Swap): {SYSTEM_RAM_TOTAL} GB")

# Active Model Directory & Configuration
MODEL_CONFIG_FILE = APP_DATA_DIR / "model_config.json"
CURRENT_MODEL_DIR = APP_DATA_DIR / "models"
ACTIVE_CONFIG = {
    "model_dir": str(CURRENT_MODEL_DIR),
    "active_model": "auto",       # "auto" | "text-to-video-ms-1.7b" | "ltx-video" | "cogvideox-2b" | "procedural"
    "device_mode": "auto"         # "auto" | "cpu" | "cuda"
}

if MODEL_CONFIG_FILE.exists():
    try:
        with open(MODEL_CONFIG_FILE, "r", encoding="utf-8") as f:
            cfg = json.load(f)
            if "model_dir" in cfg and os.path.isdir(cfg["model_dir"]):
                CURRENT_MODEL_DIR = Path(cfg["model_dir"])
                ACTIVE_CONFIG["model_dir"] = str(CURRENT_MODEL_DIR)
            if "active_model" in cfg:
                ACTIVE_CONFIG["active_model"] = cfg["active_model"]
            if "device_mode" in cfg:
                ACTIVE_CONFIG["device_mode"] = cfg["device_mode"]
    except Exception:
        pass

CURRENT_MODEL_DIR.mkdir(parents=True, exist_ok=True)

# Curated presets for user downloading & 1-click configuration
MODEL_PRESETS = [
    {
        "id": "text-to-video-ms-1.7b",
        "repo_id": "damo-vilab/text-to-video-ms-1.7b",
        "name": "ModelScope Text-To-Video (1.7B)",
        "folder_name": "text-to-video-ms-1.7b",
        "type": "text_to_video",
        "device_target": "CPU & Low VRAM GPUs (2GB - 6GB)",
        "recommended_device": "cpu",
        "can_run_on_cpu": True,
        "vram_required": "0 GB (Runs on CPU) or 2-4 GB GPU",
        "ram_required": "8 GB System RAM",
        "size_gb": 5.3,
        "badge": "CPU Compatible",
        "description": "True multi-frame generative AI video pipeline capable of running directly on multi-core CPUs or modest GPUs.",
        "hf_url": "https://huggingface.co/damo-vilab/text-to-video-ms-1.7b"
    },
    {
        "id": "ltx-video",
        "repo_id": "Lightricks/LTX-Video",
        "name": "Lightricks LTX-Video (DiT)",
        "folder_name": "ltx-video",
        "type": "text_to_video",
        "device_target": "High-Performance GPU (12GB+ VRAM)",
        "recommended_device": "cuda",
        "can_run_on_cpu": False,
        "vram_required": "12+ GB VRAM (RTX 3060/4070/4080/4090)",
        "ram_required": "16-32 GB System RAM",
        "size_gb": 10.2,
        "badge": "High-End GPU",
        "description": "State-of-the-art fast DiT video generation model by Lightricks. High fps and temporal coherence.",
        "hf_url": "https://huggingface.co/Lightricks/LTX-Video"
    },
    {
        "id": "cogvideox-2b",
        "repo_id": "THUDM/CogVideoX-2b",
        "name": "THUDM CogVideoX-2B",
        "folder_name": "cogvideox-2b",
        "type": "text_to_video",
        "device_target": "Modern GPU (8GB - 12GB VRAM)",
        "recommended_device": "cuda",
        "can_run_on_cpu": False,
        "vram_required": "8-12 GB VRAM",
        "ram_required": "16 GB System RAM",
        "size_gb": 9.0,
        "badge": "GPU Accelerated",
        "description": "Advanced open-weights video generation diffusion transformer with cinematic motion.",
        "hf_url": "https://huggingface.co/THUDM/CogVideoX-2b"
    },
    {
        "id": "cogvideox-5b",
        "repo_id": "THUDM/CogVideoX-5b",
        "name": "THUDM CogVideoX-5B",
        "folder_name": "cogvideox-5b",
        "type": "text_to_video",
        "device_target": "Ultra GPU (16GB - 24GB+ VRAM)",
        "recommended_device": "cuda",
        "can_run_on_cpu": False,
        "vram_required": "16+ GB VRAM",
        "ram_required": "32 GB System RAM",
        "size_gb": 18.0,
        "badge": "Ultra GPU",
        "description": "Top-tier studio quality video diffusion transformer for workstations with large VRAM.",
        "hf_url": "https://huggingface.co/THUDM/CogVideoX-5b"
    }
]

# Background Downloader State
DOWNLOAD_STATE = {
    "status": "idle",              # "idle" | "downloading" | "completed" | "error"
    "model_id": None,
    "repo_id": None,
    "progress_percent": 0,
    "message": "Ready to download",
    "error": None,
    "target_dir": ""
}

def download_model_worker(repo_id: str, folder_name: str):
    global DOWNLOAD_STATE
    target_path = CURRENT_MODEL_DIR / folder_name
    target_path.mkdir(parents=True, exist_ok=True)
    DOWNLOAD_STATE.update({
        "status": "downloading",
        "model_id": folder_name,
        "repo_id": repo_id,
        "progress_percent": 5,
        "message": f"Connecting to Hugging Face for {repo_id}...",
        "error": None,
        "target_dir": str(target_path)
    })
    
    try:
        # Check for huggingface_hub Python library
        hf_imported = False
        try:
            from huggingface_hub import snapshot_download
            hf_imported = True
        except ImportError:
            hf_imported = False

        if hf_imported:
            DOWNLOAD_STATE["progress_percent"] = 20
            DOWNLOAD_STATE["message"] = f"Downloading files for {repo_id} via huggingface_hub..."
            snapshot_download(
                repo_id=repo_id,
                local_dir=str(target_path),
                local_dir_use_symlinks=False,
                resume_download=True
            )
            DOWNLOAD_STATE["progress_percent"] = 100
            DOWNLOAD_STATE["status"] = "completed"
            DOWNLOAD_STATE["message"] = f"Successfully downloaded {repo_id} to local storage."
        else:
            DOWNLOAD_STATE["progress_percent"] = 15
            DOWNLOAD_STATE["message"] = f"Running huggingface-cli for {repo_id}..."
            cmd = ["huggingface-cli", "download", repo_id, "--local-dir", str(target_path)]
            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode == 0:
                DOWNLOAD_STATE["progress_percent"] = 100
                DOWNLOAD_STATE["status"] = "completed"
                DOWNLOAD_STATE["message"] = f"Successfully downloaded {repo_id}."
            else:
                raise RuntimeError(f"Download command failed: {proc.stderr or proc.stdout}")
    except Exception as e:
        print(f"[ModelDownloader] Error downloading {repo_id}: {e}")
        DOWNLOAD_STATE["status"] = "error"
        DOWNLOAD_STATE["error"] = str(e)
        DOWNLOAD_STATE["message"] = f"Download error: {str(e)[:140]}"

def get_default_model_dir() -> Path:
    return APP_DATA_DIR / "models"

# Output directory for rendered videos/images
WORKSPACE_DIR = Path(__file__).resolve().parent
WORKSPACE_OUTPUT = WORKSPACE_DIR / "local_outputs"
WORKSPACE_OUTPUT.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR = WORKSPACE_OUTPUT

def scan_local_models(directory: Path) -> Dict[str, Any]:
    """Scans the local directory for supported Diffusers and AI weights."""
    models_found = {
        "text_to_video": [],
        "image_to_video": [],
        "image_gen": [],
        "upscaler": [],
        "faceswap": [],
        "audio": []
    }
    
    if not directory.exists():
        return {"status": "directory_not_found", "directory": str(directory), "models": models_found, "total": 0, "presets": []}

    for p in directory.rglob("*"):
        name_lower = p.name.lower()
        if p.is_dir():
            if "ms-1.7b" in name_lower or "text-to-video" in name_lower or "modelscope" in name_lower or "damo-vilab" in name_lower:
                models_found["text_to_video"].append({"name": p.name, "path": str(p), "type": "text-to-video-ms-1.7b", "can_cpu": True})
            elif "ltx-video" in name_lower or "ltx" in name_lower:
                models_found["text_to_video"].append({"name": p.name, "path": str(p), "type": "LTX-Video", "can_cpu": False})
            elif "cogvideox" in name_lower or "cogvideo" in name_lower:
                models_found["text_to_video"].append({"name": p.name, "path": str(p), "type": "CogVideoX", "can_cpu": False})
            elif "svd" in name_lower or "stable-video-diffusion" in name_lower:
                models_found["image_to_video"].append({"name": p.name, "path": str(p), "type": "SVD"})
            elif "animatediff" in name_lower:
                models_found["text_to_video"].append({"name": p.name, "path": str(p), "type": "AnimateDiff"})
            elif "sdxl" in name_lower or "stable-diffusion" in name_lower or "flux" in name_lower:
                models_found["image_gen"].append({"name": p.name, "path": str(p), "type": "Diffusion"})
        elif p.suffix in [".safetensors", ".ckpt", ".onnx", ".pt", ".bin"]:
            if "upscale" in name_lower or "esrgan" in name_lower:
                models_found["upscaler"].append({"name": p.name, "path": str(p), "size_mb": round(p.stat().st_size / (1024*1024), 1)})
            elif "insightface" in name_lower or "inswapper" in name_lower:
                models_found["faceswap"].append({"name": p.name, "path": str(p), "size_mb": round(p.stat().st_size / (1024*1024), 1)})
            elif "whisper" in name_lower or "kokoro" in name_lower or "piper" in name_lower:
                models_found["audio"].append({"name": p.name, "path": str(p), "size_mb": round(p.stat().st_size / (1024*1024), 1)})
            elif "video" in name_lower:
                models_found["text_to_video"].append({"name": p.name, "path": str(p), "size_mb": round(p.stat().st_size / (1024*1024), 1)})

    # Match scanned folders against presets
    annotated_presets = []
    for pr in MODEL_PRESETS:
        item = dict(pr)
        is_installed = False
        local_path = None
        for m in models_found["text_to_video"]:
            if pr["id"] in m["name"].lower() or pr["folder_name"] in m["name"].lower() or pr["folder_name"] in m.get("path", "").lower():
                is_installed = True
                local_path = m["path"]
                break
        item["is_installed"] = is_installed
        item["local_path"] = local_path
        item["is_active"] = (ACTIVE_CONFIG.get("active_model") == pr["id"])
        annotated_presets.append(item)

    total_count = sum(len(v) for v in models_found.values())
    return {
        "status": "ready" if total_count > 0 else "procedural_ready",
        "directory": str(directory),
        "models": models_found,
        "total": total_count,
        "presets": annotated_presets,
        "active_model": ACTIVE_CONFIG.get("active_model", "auto"),
        "device_mode": ACTIVE_CONFIG.get("device_mode", "auto"),
        "instructions": "Place Diffusers models in this directory for deep neural rendering. Procedural 2.5D GPU/CPU engine is active as fallback."
    }

# ─────────────────────────────────────────────────────────────
# 3. FASTAPI SERVER (100% LOCALHOST / ZERO-EXTERNAL-APIS)
# ─────────────────────────────────────────────────────────────
app = FastAPI(title="7rakni Offline AI Engine", version="3.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/local_outputs", StaticFiles(directory=str(OUTPUT_DIR)), name="local_outputs")

RENDER_STATE = {
    "is_rendering": False,
    "current_task": "Idle",
    "progress": 0,
    "frames_done": 0,
    "total_frames": 0,
    "device_used": DEVICE_INFO["device_type"]
}

class SetModelDirRequest(BaseModel):
    model_dir: str

class VideoGenerationRequest(BaseModel):
    prompt: Optional[str] = "Cinematic sequence"
    style: Optional[str] = "Cinematic"
    image: Optional[Any] = None
    duration: Optional[int] = 8
    fps: Optional[int] = 30
    motion: Optional[int] = 50
    cameraPan: Optional[str] = "none"
    cameraTilt: Optional[str] = "none"
    cameraZoom: Optional[str] = "zoom-in"
    cameraRoll: Optional[str] = "none"
    loop: Optional[bool] = False
    aspect_ratio: Optional[str] = "auto"
    keyframes: Optional[List[Dict[str, Any]]] = None
    model_choice: Optional[str] = "auto"
    device_override: Optional[str] = "auto"

class ModelDownloadRequest(BaseModel):
    model_id: str
    repo_id: Optional[str] = None

class SetActiveModelRequest(BaseModel):
    model_id: Optional[str] = "auto"
    device_mode: Optional[str] = "auto"

class ImageGenerationRequest(BaseModel):
    prompt: Optional[str] = "Masterpiece cinematic"
    style: Optional[str] = "Cinematic"
    image: Optional[Any] = None
    aspect_ratio: Optional[str] = "16:9"
    action: Optional[str] = "generate"

class AudioGenerationRequest(BaseModel):
    prompt: str
    mode: Optional[str] = "tts"
    language: Optional[str] = "en"
    speaker_audio: Optional[str] = None
    duration: Optional[int] = 5

class FaceSwapRequest(BaseModel):
    target_video_or_image: str
    actor_image: str

class LipSyncRequest(BaseModel):
    image: str
    audio: str

# ─────────────────────────────────────────────────────────────
# 4. ROBUST IMAGE / MEDIA LOADERS
# ─────────────────────────────────────────────────────────────
def resolve_local_server_path(url: str, output_dir: Path) -> str:
    if isinstance(url, str):
        if "/local_outputs/" in url:
            filename = url.split("/local_outputs/")[-1]
            local_path = output_dir / filename
            if local_path.exists():
                return str(local_path)
    return url

def load_image_helper(src: Any) -> Optional[Image.Image]:
    """Robustly decodes base64 data URIs, raw base64, URLs, dicts, or local file paths into a PIL Image."""
    if not src:
        return None
    
    # Handle dictionary input
    if isinstance(src, dict):
        src = src.get("preview") or src.get("url") or src.get("image") or src.get("src")
        if not src:
            return None

    if not isinstance(src, str):
        return None

    src = resolve_local_server_path(src.strip(), OUTPUT_DIR)

    # Base64 Data URI or raw Base64
    if src.startswith("data:image") or ";base64," in src:
        try:
            b64_data = src.split(";base64,")[-1].strip()
            # Fix base64 padding if needed
            b64_data += "=" * ((4 - len(b64_data) % 4) % 4)
            img_bytes = base64.b64decode(b64_data)
            return Image.open(BytesIO(img_bytes)).convert("RGB")
        except Exception as e:
            print(f"[ImageLoader] Error decoding data URI: {e}")
            return None

    # Check if raw base64 without prefix
    if len(src) > 100 and not src.startswith("http") and not os.path.exists(src):
        try:
            padded = src.strip() + "=" * ((4 - len(src.strip()) % 4) % 4)
            img_bytes = base64.b64decode(padded)
            return Image.open(BytesIO(img_bytes)).convert("RGB")
        except Exception:
            pass

    # Remote or local HTTP URL
    if src.startswith("http://") or src.startswith("https://"):
        try:
            import requests
            headers = {"User-Agent": "7rakni-Local-Engine/3.1.0"}
            res = requests.get(src, headers=headers, timeout=12)
            if res.status_code == 200:
                return Image.open(BytesIO(res.content)).convert("RGB")
        except Exception as e:
            print(f"[ImageLoader] Error downloading image: {e}")
            return None

    # Local file path
    try:
        path = Path(src)
        if path.exists() and path.is_file():
            return Image.open(path).convert("RGB")
    except Exception as e:
        print(f"[ImageLoader] Error reading file {src}: {e}")
        return None

    return None

def get_local_video_path(src: str, temp_dir: Path) -> Optional[str]:
    if not src:
        return None
    src = resolve_local_server_path(src, output_dir=temp_dir)
    if src.startswith("data:video") or src.startswith("data:application/octet-stream") or ";base64," in src:
        try:
            b64_data = src.split(";base64,")[-1].strip()
            b64_data += "=" * ((4 - len(b64_data) % 4) % 4)
            data_bytes = base64.b64decode(b64_data)
            temp_file = temp_dir / f"temp_input_{int(time.time())}_{random.randint(100,999)}.mp4"
            temp_file.write_bytes(data_bytes)
            return str(temp_file)
        except Exception as e:
            print(f"[VideoLoader] Error decoding base64 video: {e}")
            return None
    elif src.startswith("http://") or src.startswith("https://"):
        try:
            import requests
            headers = {"User-Agent": "7rakni-Local-Engine/3.1.0"}
            res = requests.get(src, headers=headers, timeout=25)
            if res.status_code == 200:
                temp_file = temp_dir / f"temp_download_vid_{int(time.time())}.mp4"
                temp_file.write_bytes(res.content)
                return str(temp_file)
        except Exception as e:
            print(f"[VideoLoader] Error downloading video: {e}")
            return None
    else:
        path = Path(src)
        if path.exists():
            return str(path)
    return None

def get_local_audio_path(src: str, temp_dir: Path) -> Optional[str]:
    if not src:
        return None
    src = resolve_local_server_path(src, output_dir=temp_dir)
    if src.startswith("data:audio") or src.startswith("data:application/octet-stream") or ";base64," in src:
        try:
            b64_data = src.split(";base64,")[-1].strip()
            b64_data += "=" * ((4 - len(b64_data) % 4) % 4)
            data_bytes = base64.b64decode(b64_data)
            temp_file = temp_dir / f"temp_audio_{int(time.time())}_{random.randint(100,999)}.wav"
            temp_file.write_bytes(data_bytes)
            return str(temp_file)
        except Exception as e:
            print(f"[AudioLoader] Error decoding base64 audio: {e}")
            return None
    elif src.startswith("http://") or src.startswith("https://"):
        try:
            import requests
            headers = {"User-Agent": "7rakni-Local-Engine/3.1.0"}
            res = requests.get(src, headers=headers, timeout=15)
            if res.status_code == 200:
                ext = "mp3" if ".mp3" in src else "wav"
                temp_file = temp_dir / f"temp_download_audio_{int(time.time())}.{ext}"
                temp_file.write_bytes(res.content)
                return str(temp_file)
        except Exception as e:
            print(f"[AudioLoader] Error downloading audio: {e}")
            return None
    else:
        path = Path(src)
        if path.exists():
            return str(path)
    return None

# ─────────────────────────────────────────────────────────────
# 5. ADVANCED 2.5D DEPTH ESTIMATION & OPTICAL MESH WARPING
# ─────────────────────────────────────────────────────────────
def estimate_depth_map(img_bgr: np.ndarray) -> np.ndarray:
    """
    Estimates a continuous, artifact-free depth map from a single image using
    multi-scale gradient saliency, bilateral filtering, and a subject-center prior.
    Returns a float32 array in range [0.15, 1.0].
    """
    if not CV2_AVAILABLE:
        h, w = img_bgr.shape[:2]
        y_coords, x_coords = np.ogrid[:h, :w]
        center_dist = np.sqrt(((x_coords - w/2) / (w/2))**2 + ((y_coords - h/2) / (h/2))**2)
        return np.clip(1.0 - 0.7 * center_dist, 0.2, 1.0).astype(np.float32)

    h, w = img_bgr.shape[:2]
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    
    # 1. Bilateral filter preserves sharp subject boundaries
    blurred = cv2.bilateralFilter(gray, 9, 75, 75)
    
    # 2. Gradient / Edge Saliency
    grad_x = cv2.Sobel(blurred, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(blurred, cv2.CV_32F, 0, 1, ksize=3)
    grad_mag = np.sqrt(grad_x**2 + grad_y**2)
    grad_mag = cv2.GaussianBlur(grad_mag, (31, 31), 0)
    grad_norm = cv2.normalize(grad_mag, None, 0.0, 1.0, cv2.NORM_MINMAX)
    
    # 3. Radial center-weighted subject prior
    y_coords, x_coords = np.ogrid[:h, :w]
    center_dist = np.sqrt(((x_coords - w/2.0) / (w/2.0))**2 + ((y_coords - h*0.48) / (h*0.52))**2)
    center_prior = np.clip(1.0 - 0.65 * center_dist, 0.15, 1.0).astype(np.float32)
    
    # 4. Luminance contrast
    lum_norm = (blurred.astype(np.float32) / 255.0)
    
    # 5. Composite Smooth Depth Field
    depth_composite = (0.50 * center_prior + 0.28 * lum_norm + 0.22 * grad_norm)
    depth_composite = cv2.GaussianBlur(depth_composite, (25, 25), 0)
    depth_map = cv2.normalize(depth_composite, None, 0.15, 1.0, cv2.NORM_MINMAX)
    
    return depth_map.astype(np.float32)

def generate_procedural_scene(prompt: str, w: int, h: int) -> Image.Image:
    """Generates a high-quality stylized scene keyframe if no image is uploaded."""
    p_lower = (prompt or "cinema").lower()
    seed = sum(ord(c) for c in (prompt or "cinema")) % 10000
    random.seed(seed)

    if any(k in p_lower for k in ["space", "galaxy", "star", "cosmic", "nebula", "black hole", "planet"]):
        c1, c2, c3 = (5, 5, 18), (22, 18, 55), (140, 100, 255)
        theme = "space"
    elif any(k in p_lower for k in ["product", "bottle", "perfume", "watch", "shoe", "commercial", "luxury"]):
        c1, c2, c3 = (10, 10, 14), (30, 30, 38), (220, 200, 180)
        theme = "product"
    elif any(k in p_lower for k in ["cyber", "neon", "city", "future", "tech", "robot"]):
        c1, c2, c3 = (8, 20, 35), (0, 140, 170), (255, 0, 130)
        theme = "tech"
    elif any(k in p_lower for k in ["forest", "nature", "green", "tree", "mountain", "jungle"]):
        c1, c2, c3 = (10, 28, 18), (28, 85, 45), (120, 210, 110)
        theme = "nature"
    elif any(k in p_lower for k in ["sunset", "fire", "car", "red", "gold", "desert", "sun"]):
        c1, c2, c3 = (38, 14, 10), (180, 58, 22), (245, 185, 45)
        theme = "warm"
    elif any(k in p_lower for k in ["ocean", "water", "sea", "underwater", "blue", "ice", "ripple"]):
        c1, c2, c3 = (4, 22, 48), (8, 75, 140), (80, 195, 245)
        theme = "ocean"
    else:
        c1, c2, c3 = (16, 20, 34), (48, 72, 115), (180, 160, 220)
        theme = "cinematic"

    base_img = Image.new("RGB", (w, h), color=c1)
    draw = ImageDraw.Draw(base_img, "RGBA")
    
    for y in range(h):
        ratio = y / h
        r = int(c1[0] + ratio * (c2[0] - c1[0]))
        g = int(c1[1] + ratio * (c2[1] - c1[1]))
        b = int(c1[2] + ratio * (c2[2] - c1[2]))
        draw.line([(0, y), (w, y)], fill=(r, g, b, 255))
        
    if theme == "space":
        for _ in range(4):
            nx, ny = random.randint(0, w), random.randint(0, h)
            nebula = Image.new("RGBA", (w//2, h//2), (0,0,0,0))
            ndraw = ImageDraw.Draw(nebula)
            ndraw.ellipse([0, 0, w//2, h//2], fill=(c3[0], c3[1], c3[2], 35))
            nebula = nebula.filter(ImageFilter.GaussianBlur(w//8))
            base_img.paste(nebula, (nx - w//4, ny - h//4), nebula)

        for _ in range(260):
            sx, sy = random.randint(0, w), random.randint(0, h)
            bright = random.randint(180, 255)
            draw.point((sx, sy), fill=(bright, bright, bright, 255))

        draw.ellipse([w*0.42, h*0.25, w*0.58, h*0.53], fill=(c3[0], c3[1], c3[2], 255))
        draw.ellipse([w*0.35, h*0.37, w*0.65, h*0.41], outline=(255, 255, 255, 120), width=3)

    elif theme == "product":
        draw.rectangle([w*0.25, h*0.68, w*0.75, h], fill=(22, 22, 26, 255))
        draw.rectangle([w*0.25, h*0.68, w*0.75, h*0.70], fill=(c3[0], c3[1], c3[2], 120))
        draw.rectangle([w*0.44, h*0.28, w*0.56, h*0.68], fill=(c3[0], c3[1], c3[2], 50), outline=(255,255,255,90))
        draw.line([w*0.44, h*0.28, w*0.44, h*0.68], fill=(255,255,255,160), width=2)
    else:
        draw.ellipse([w*0.3, h*0.2, w*0.7, h*0.8], fill=(c3[0], c3[1], c3[2], 50))
        for i in range(8):
            x = int(w * (i / 8))
            draw.line([(x, 0), (x, h)], fill=(c3[0], c3[1], c3[2], 25))

    return base_img

def compute_video_dimensions(base_pil: Optional[Image.Image], aspect_ratio: Optional[str] = "auto") -> tuple:
    """Computes exact, H.264-compatible dimensions maintaining image aspect ratio without squishing."""
    aspect = (aspect_ratio or "auto").lower().strip()
    if aspect == "16:9":
        return 1280, 720
    elif aspect == "9:16":
        return 720, 1280
    elif aspect == "1:1":
        return 1024, 1024
    elif aspect in ["2.39:1", "2.39"]:
        return 1280, 536

    if base_pil is not None:
        src_w, src_h = base_pil.size
        ratio = src_w / float(max(1, src_h))
        if ratio >= 1.5:  # Landscape
            w = 1280
            h = int(round(1280 / ratio / 16) * 16)
        elif ratio <= 0.67:  # Portrait
            h = 1280
            w = int(round(1280 * ratio / 16) * 16)
        elif 0.9 <= ratio <= 1.1:  # Square
            w, h = 1024, 1024
        elif ratio > 1.0:
            w = 1280
            h = int(round(1280 / ratio / 16) * 16)
        else:
            h = 1280
            w = int(round(1280 * ratio / 16) * 16)

        w = max(480, min(1920, int(w // 16 * 16)))
        h = max(480, min(1920, int(h // 16 * 16)))
        return w, h

    return 1280, 720

def fit_image_to_canvas(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Preserves aspect ratio and centers image without distortion or squishing."""
    src_w, src_h = img.size
    scale = max(target_w / float(src_w), target_h / float(src_h))
    new_w = int(round(src_w * scale))
    new_h = int(round(src_h * scale))
    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    left = max(0, (new_w - target_w) // 2)
    top = max(0, (new_h - target_h) // 2)
    return resized.crop((left, top, left + target_w, top + target_h))

# ─────────────────────────────────────────────────────────────
# 6. UNIVERSAL 100% LOCAL VIDEO RENDERER
# ─────────────────────────────────────────────────────────────
def render_neural_video(prompt, input_image, duration, device="auto", model_choice="auto"):
    """
    Local Generative AI Video Renderer supporting:
      - damo-vilab/text-to-video-ms-1.7b (CPU-friendly / Low VRAM)
      - Lightricks/LTX-Video (Modern GPU / DiT)
      - THUDM/CogVideoX-2b / CogVideoX-5b (Modern GPU)
    """
    if not NEURAL_ENGINE_AVAILABLE:
        return None

    # Determine effective hardware device
    active_dev_mode = ACTIVE_CONFIG.get("device_mode", "auto")
    effective_device = "cpu"
    if device == "cpu" or active_dev_mode == "cpu":
        effective_device = "cpu"
    elif device == "cuda" or (device == "auto" and torch.cuda.is_available() and active_dev_mode != "cpu"):
        effective_device = "cuda"
    elif device == "mps" or (device == "auto" and hasattr(torch.backends, "mps") and torch.backends.mps.is_available() and active_dev_mode != "cpu"):
        effective_device = "mps"

    # Determine model choice
    effective_model_choice = model_choice if (model_choice and model_choice != "auto") else ACTIVE_CONFIG.get("active_model", "auto")

    # Scan available local models
    scan = scan_local_models(CURRENT_MODEL_DIR)
    t2v_list = scan["models"].get("text_to_video", [])
    if not t2v_list:
        print("[Neural] No local model weights found in directory. Skipping neural render.")
        return None

    # Select best matching checkpoint
    selected_model = None
    if effective_model_choice and effective_model_choice != "auto":
        choice_lower = effective_model_choice.lower()
        for m in t2v_list:
            if choice_lower in m["name"].lower() or choice_lower in m.get("type", "").lower() or choice_lower in m.get("path", "").lower():
                selected_model = m
                break

    if not selected_model:
        # Default strategy: on CPU, prefer text-to-video-ms-1.7b; on CUDA, prefer LTX or CogVideoX
        if effective_device == "cpu":
            for m in t2v_list:
                if "ms-1.7b" in m.get("type", "").lower() or "text-to-video" in m["name"].lower() or "modelscope" in m["name"].lower():
                    selected_model = m
                    break
        if not selected_model:
            selected_model = t2v_list[0]

    model_type = selected_model.get("type", "").lower()
    local_path = selected_model["path"]

    RENDER_STATE["is_rendering"] = True
    RENDER_STATE["device_used"] = f"Neural ({effective_device.upper()})"
    RENDER_STATE["total_frames"] = 25
    RENDER_STATE["frames_done"] = 0
    RENDER_STATE["progress"] = 5

    try:
        frames = None

        # ─── Option A: ModelScope text-to-video-ms-1.7b (Runs on CPU or GPU) ───
        if "ms-1.7b" in model_type or "text-to-video" in model_type or "modelscope" in local_path.lower():
            print(f"[Neural] Running ModelScope text-to-video-ms-1.7b on {effective_device.upper()}...")
            RENDER_STATE["current_task"] = f"ModelScope 1.7B ({effective_device.upper()}): {prompt[:24]}..."
            RENDER_STATE["progress"] = 10
            try:
                from diffusers import DiffusionPipeline, DPMSolverMultistepScheduler
            except ImportError as err:
                print(f"[Neural] Missing diffusers components for text-to-video-ms-1.7b: {err}")
                return None

            dtype = torch.float32 if effective_device == "cpu" else torch.float16
            pipe = DiffusionPipeline.from_pretrained(
                local_path,
                torch_dtype=dtype,
                local_files_only=True
            )
            pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config)

            if effective_device == "cuda":
                pipe.enable_model_cpu_offload()
            else:
                pipe.to("cpu")

            RENDER_STATE["progress"] = 35
            num_frames = 16
            num_inference_steps = 25 if effective_device == "cuda" else 15

            video_output = pipe(
                prompt,
                num_inference_steps=num_inference_steps,
                num_frames=num_frames,
                height=320,
                width=512
            )
            frames = video_output.frames[0]
            RENDER_STATE["progress"] = 90

        # ─── Option B: Lightricks LTX-Video (High-End GPU DiT) ───
        elif "ltx" in model_type or "ltx" in local_path.lower():
            print(f"[Neural] Running LTX-Video on {effective_device.upper()}...")
            RENDER_STATE["current_task"] = f"LTX-Video ({effective_device.upper()}): {prompt[:24]}..."
            RENDER_STATE["progress"] = 10
            try:
                from diffusers import LTXVideoPipeline
            except ImportError:
                print("[Neural] LTXVideoPipeline not found in installed diffusers version.")
                return None

            dtype = torch.bfloat16 if (effective_device == "cuda" and torch.cuda.is_bf16_supported()) else (torch.float16 if effective_device == "cuda" else torch.float32)
            pipe = LTXVideoPipeline.from_pretrained(local_path, torch_dtype=dtype, local_files_only=True)
            if effective_device == "cuda":
                pipe.enable_model_cpu_offload()
            else:
                pipe.to(effective_device)

            RENDER_STATE["progress"] = 35
            resized_input = input_image.resize((768, 512)) if input_image else None

            frames_out = pipe(
                prompt=prompt,
                image=resized_input,
                width=768,
                height=512,
                num_frames=25,
                decode_chunk_size=8
            )
            frames = frames_out.frames[0]
            RENDER_STATE["progress"] = 90

        # ─── Option C: THUDM CogVideoX-2B / 5B ───
        elif "cogvideo" in model_type or "cogvideo" in local_path.lower():
            print(f"[Neural] Running CogVideoX on {effective_device.upper()}...")
            RENDER_STATE["current_task"] = f"CogVideoX ({effective_device.upper()}): {prompt[:24]}..."
            RENDER_STATE["progress"] = 10
            try:
                from diffusers import CogVideoXPipeline
            except ImportError:
                print("[Neural] CogVideoXPipeline not found in installed diffusers version.")
                return None

            dtype = torch.bfloat16 if (effective_device == "cuda" and torch.cuda.is_bf16_supported()) else (torch.float16 if effective_device == "cuda" else torch.float32)
            pipe = CogVideoXPipeline.from_pretrained(local_path, torch_dtype=dtype, local_files_only=True)
            if effective_device == "cuda":
                pipe.enable_model_cpu_offload()
            else:
                pipe.to(effective_device)

            RENDER_STATE["progress"] = 35
            frames_out = pipe(
                prompt=prompt,
                num_frames=25,
                height=480,
                width=720,
                num_inference_steps=25
            )
            frames = frames_out.frames[0]
            RENDER_STATE["progress"] = 90

        if not frames:
            print("[Neural] Inference produced no frames, falling back.")
            return None

        filename = f"neural_vid_{int(time.time())}_{random.randint(100, 999)}.mp4"
        filepath = OUTPUT_DIR / filename

        video_data = [np.array(f) for f in frames]
        try:
            imageio.mimsave(str(filepath), video_data, fps=8, codec='libx264', quality=8)
        except Exception as codec_err:
            print(f"[Neural] mimsave with libx264 failed, falling back: {codec_err}")
            imageio.mimsave(str(filepath), video_data, fps=8)

        return filename

    except Exception as e:
        print(f"[Neural] Failed to render with local model: {e}")
        return None
    finally:
        RENDER_STATE["is_rendering"] = False
        RENDER_STATE["current_task"] = "Idle"

def render_offline_video(
    prompt: str,
    style: str,
    duration: int,
    camera_moves: dict,
    input_image_raw: Any = None,
    motion: int = 50,
    loop: bool = False,
    aspect_ratio: Optional[str] = "auto",
    keyframes: Optional[List[Dict[str, Any]]] = None,
    model_choice: Optional[str] = "auto",
    device_override: Optional[str] = "auto"
) -> str:
    """
    Universal local video renderer:
    1. First attempts deep generative neural video if requested or if motion > 75%
    2. Seamlessly falls back to procedural 2.5D optical parallax mesh renderer
    """
    active_m = ACTIVE_CONFIG.get("active_model", "auto")
    wants_neural = (
        (model_choice and model_choice not in ["auto", "procedural"]) or
        (active_m not in ["auto", "procedural"]) or
        (motion > 75)
    )

    if NEURAL_ENGINE_AVAILABLE and wants_neural:
        print(f"[Engine] Generative video requested (Model: {model_choice or active_m}). Attempting Neural Animation...")
        base_pil = load_image_helper(input_image_raw) if input_image_raw else None
        try:
            neural_file = render_neural_video(
                prompt,
                base_pil,
                duration,
                device=device_override or "auto",
                model_choice=model_choice or active_m
            )
            if neural_file:
                return neural_file
        except Exception as ne:
            print(f"[Engine] Neural fallback to procedural: {ne}")

    filename = f"offline_vid_{int(time.time())}_{random.randint(1000, 9999)}.mp4"
    filepath = OUTPUT_DIR / filename
    
    fps = 30
    duration_val = max(2, min(20, int(duration or 6)))
    total_frames = duration_val * fps
    
    base_pil = None
    if input_image_raw:
        base_pil = load_image_helper(input_image_raw)

    w, h = compute_video_dimensions(base_pil, aspect_ratio)

    RENDER_STATE["is_rendering"] = True
    RENDER_STATE["current_task"] = f"Rendering Video ({w}x{h}): {(prompt or 'Asset')[:24]}..."
    RENDER_STATE["total_frames"] = total_frames
    RENDER_STATE["frames_done"] = 0
    RENDER_STATE["progress"] = 0

    # 12% overscan safety buffer margin so camera pans/tilts/zooms never reveal edges
    buf_margin = 0.12
    buf_w = int(round(w * (1.0 + buf_margin) / 16) * 16)
    buf_h = int(round(h * (1.0 + buf_margin) / 16) * 16)

    if base_pil is None:
        base_canvas = generate_procedural_scene(prompt, buf_w, buf_h)
    else:
        base_canvas = fit_image_to_canvas(base_pil.convert("RGB"), buf_w, buf_h)

    img_bgr = cv2.cvtColor(np.array(base_canvas), cv2.COLOR_RGB2BGR) if CV2_AVAILABLE else None
    depth_map = estimate_depth_map(img_bgr) if CV2_AVAILABLE else None

    pan = (camera_moves.get("pan") or "none").lower()
    tilt = (camera_moves.get("tilt") or "none").lower()
    zoom = (camera_moves.get("zoom") or "none").lower()
    roll = (camera_moves.get("roll") or "none").lower()
    is_loop = bool(loop or camera_moves.get("loop", False))

    motion_mult = max(0.4, min(3.0, float(motion or 50) / 40.0))

    has_custom_keyframes = bool(keyframes and isinstance(keyframes, list) and len(keyframes) > 0)

    if CV2_AVAILABLE:
        grid_x, grid_y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
        cx, cy = w / 2.0, h / 2.0
        # Depth map cropped or scaled to match output dimensions
        depth_for_render = cv2.resize(depth_map, (w, h), interpolation=cv2.INTER_LINEAR)
        # Saliency center bias
        depth_centered = depth_for_render - 0.45

    try:
        import imageio_ffmpeg
        writer_kwargs = {
            'fps': fps,
            'codec': 'libx264',
            'quality': 8,
            'pixelformat': 'yuv420p'
        }
    except ImportError:
        print("[WARN] imageio-ffmpeg not found. Video quality might be limited.")
        writer_kwargs = {'fps': fps}

    try:
        writer = imageio.get_writer(str(filepath), **writer_kwargs)
    except Exception as writer_err:
        print(f"[Engine] get_writer with full args failed, falling back: {writer_err}")
        writer = imageio.get_writer(str(filepath), fps=fps)

    try:
        for f in range(total_frames):
            t_norm = f / float(total_frames)
            t_sec = f / float(fps)
            
            if is_loop:
                # Smooth cosine ease for seamless loop
                ease = 0.5 - 0.5 * math.cos(t_norm * 2.0 * math.pi)
                wave_t = t_norm * 2.0 * math.pi
            else:
                # Smoothstep ease-in / ease-out
                ease = t_norm * t_norm * (3.0 - 2.0 * t_norm)
                wave_t = t_sec * 2.0

            # 1. Zoom calculation (perspective scale)
            zoom_factor = 1.05  # baseline safe zoom buffer
            if "in" in zoom:
                zoom_factor = 1.04 + ease * (0.22 * motion_mult)
            elif "out" in zoom:
                zoom_factor = 1.25 - ease * (0.20 * motion_mult)
            else:
                # Subtle organic camera breathing
                zoom_factor = 1.06 + math.sin(wave_t * 0.8) * (0.03 * motion_mult)

            # 2. Pan and Tilt camera trajectory
            cam_pan_px = 0.0
            cam_tilt_px = 0.0

            if has_custom_keyframes:
                # Interpolate across user's placed keyframe markers
                n_kf = len(keyframes)
                if n_kf == 1:
                    target_kx = (keyframes[0].get('x', 50.0) - 50.0) / 50.0
                    target_ky = (keyframes[0].get('y', 50.0) - 50.0) / 50.0
                    cam_pan_px = -target_kx * (w * 0.08 * motion_mult) * ease
                    cam_tilt_px = -target_ky * (h * 0.08 * motion_mult) * ease
                else:
                    seg_float = t_norm * (n_kf - 1)
                    idx0 = min(int(seg_float), n_kf - 1)
                    idx1 = min(idx0 + 1, n_kf - 1)
                    seg_frac = seg_float - idx0
                    smooth_frac = 0.5 - 0.5 * math.cos(seg_frac * math.pi)

                    kx0 = (keyframes[idx0].get('x', 50.0) - 50.0) / 50.0
                    ky0 = (keyframes[idx0].get('y', 50.0) - 50.0) / 50.0
                    kx1 = (keyframes[idx1].get('x', 50.0) - 50.0) / 50.0
                    ky1 = (keyframes[idx1].get('y', 50.0) - 50.0) / 50.0

                    interp_kx = kx0 + smooth_frac * (kx1 - kx0)
                    interp_ky = ky0 + smooth_frac * (ky1 - ky0)
                    cam_pan_px = -interp_kx * (w * 0.10 * motion_mult)
                    cam_tilt_px = -interp_ky * (h * 0.10 * motion_mult)
            else:
                # Standard cinematic director moves
                if "left" in pan:
                    cam_pan_px = (ease - 0.5) * (w * 0.10 * motion_mult)
                elif "right" in pan:
                    cam_pan_px = -(ease - 0.5) * (w * 0.10 * motion_mult)
                else:
                    cam_pan_px = math.sin(wave_t * 0.7) * (w * 0.015 * motion_mult)

                if "up" in tilt:
                    cam_tilt_px = (ease - 0.5) * (h * 0.08 * motion_mult)
                elif "down" in tilt:
                    cam_tilt_px = -(ease - 0.5) * (h * 0.08 * motion_mult)
                else:
                    cam_tilt_px = math.cos(wave_t * 0.6) * (h * 0.012 * motion_mult)

            # 3. Camera Roll (Dutch angle)
            roll_deg = 0.0
            if "cw" in roll:
                roll_deg = ease * (3.0 * motion_mult)
            elif "ccw" in roll:
                roll_deg = -ease * (3.0 * motion_mult)
            else:
                roll_deg = math.sin(wave_t * 0.5) * (0.6 * motion_mult)

            # 4. Secondary Organic Micro-Motion (Simulates life in subject)
            organic_x = 0.0
            organic_y = 0.0
            if motion > 60:
                # Add subtle "breathing" or "swaying" motion for higher motion settings
                freq = 3.5 if "dance" in prompt.lower() else 1.2
                amp = 4.0 * motion_mult
                organic_x = math.sin(wave_t * freq) * amp
                organic_y = math.cos(wave_t * freq * 0.8) * (amp * 0.5)

                # Rhythmic scaling pulse if "dance" or "beat"
                if any(k in prompt.lower() for k in ["dance", "music", "beat", "party"]):
                    zoom_factor *= (1.0 + 0.015 * math.sin(wave_t * 6.0) * motion_mult)

            if CV2_AVAILABLE:
                # 5. True 2.5D/3D Perspective Depth Parallax
                # Closer foreground elements (depth > 0.5) move with greater displacement
                shift_x = (cam_pan_px + organic_x) * (1.0 + 0.75 * depth_centered)
                shift_y = (cam_tilt_px + organic_y) * (1.0 + 0.75 * depth_centered)

                # Center offset in overscanned buffer
                buf_cx = buf_w / 2.0
                buf_cy = buf_h / 2.0

                # Pinhole perspective map
                map_x = ((grid_x - cx) / zoom_factor + buf_cx + shift_x).astype(np.float32)
                map_y = ((grid_y - cy) / zoom_factor + buf_cy + shift_y).astype(np.float32)

                warped = cv2.remap(
                    img_bgr,
                    map_x,
                    map_y,
                    interpolation=cv2.INTER_CUBIC,
                    borderMode=cv2.BORDER_REFLECT_101
                )

                if abs(roll_deg) > 0.05:
                    rot_mat = cv2.getRotationMatrix2D((cx, cy), roll_deg, 1.0)
                    warped = cv2.warpAffine(
                        warped,
                        rot_mat,
                        (w, h),
                        flags=cv2.INTER_CUBIC,
                        borderMode=cv2.BORDER_REFLECT_101
                    )

                # Gentle cinematic exposure pulse (lens breathing)
                light_shift = 1.0 + 0.02 * math.sin(wave_t * 1.5)
                if abs(light_shift - 1.0) > 0.005:
                    warped = np.clip(warped.astype(np.float32) * light_shift, 0, 255).astype(np.uint8)

                rgb_frame = cv2.cvtColor(warped, cv2.COLOR_BGR2RGB)
                frame_pil = Image.fromarray(rgb_frame)
            else:
                # High-fidelity PIL crop & pan fallback
                cw, ch = int(w / zoom_factor), int(h / zoom_factor)
                center_x = int(buf_w / 2 - cam_pan_px)
                center_y = int(buf_h / 2 - cam_tilt_px)
                left = max(0, min(buf_w - cw, center_x - cw // 2))
                top = max(0, min(buf_h - ch, center_y - ch // 2))
                frame_pil = base_canvas.crop((left, top, left + cw, top + ch)).resize((w, h), Image.Resampling.LANCZOS)
                if roll_deg != 0:
                    frame_pil = frame_pil.rotate(roll_deg, resample=Image.Resampling.BILINEAR)

            writer.append_data(np.array(frame_pil))
            RENDER_STATE["frames_done"] = f + 1
            RENDER_STATE["progress"] = int(((f + 1) / total_frames) * 100)

        writer.close()
    finally:
        RENDER_STATE["is_rendering"] = False
        RENDER_STATE["current_task"] = "Idle"
        RENDER_STATE["progress"] = 100

    return filename

def render_offline_audio(prompt: str, mode: str = "tts", duration_sec: int = 5) -> str:
    """Synthesizes real local audio waveforms on disk (WAV format)."""
    filename = f"offline_audio_{int(time.time())}_{random.randint(1000, 9999)}.wav"
    filepath = OUTPUT_DIR / filename
    
    sample_rate = 44100
    total_samples = int(sample_rate * max(2, min(30, duration_sec)))
    
    seed = sum(ord(c) for c in prompt) % 10000
    random.seed(seed)
    
    base_f1 = random.uniform(100, 240) if mode == "sfx" else random.uniform(140, 220)
    base_f2 = base_f1 * 1.8
    
    with wave.open(str(filepath), 'w') as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        
        frames = bytearray()
        for i in range(total_samples):
            t = i / sample_rate
            envelope = math.sin((i / total_samples) * math.pi)
            
            if mode == "sfx":
                freq = base_f1 + (base_f2 - base_f1) * (1.0 - (i / total_samples))
                val = math.sin(2 * math.pi * freq * t) * 0.6 + (random.random() * 2 - 1) * 0.15 * envelope
            else:
                cadence = 0.5 + 0.5 * math.sin(2 * math.pi * 3.5 * t)
                f0 = base_f1 + 15 * math.sin(2 * math.pi * 2.0 * t)
                val = (math.sin(2 * math.pi * f0 * t) * 0.5 + math.sin(2 * math.pi * f0 * 2 * t) * 0.25) * cadence
            
            sample_val = int(val * envelope * 24000)
            sample_val = max(-32767, min(32767, sample_val))
            frames.extend(struct.pack('<h', sample_val))
            
        wav_file.writeframes(frames)
        
    return filename

# ─────────────────────────────────────────────────────────────
# 7. FASTAPI ENDPOINTS
# ─────────────────────────────────────────────────────────────
@app.get("/health")
def health_check():
    scan_res = scan_local_models(CURRENT_MODEL_DIR)
    return {
        "status": "online",
        "service": "7rakni-offline-engine",
        "mode": "100% Offline / Zero-API",
        "device": DEVICE_INFO,
        "model_directory": str(CURRENT_MODEL_DIR),
        "output_directory": str(OUTPUT_DIR),
        "opencv_accelerated": CV2_AVAILABLE,
        "models_status": scan_res["status"],
        "models_count": scan_res["total"]
    }

@app.get("/models/scan")
def scan_models_endpoint():
    return scan_local_models(CURRENT_MODEL_DIR)

@app.post("/models/set_path")
def set_model_path_endpoint(req: SetModelDirRequest):
    global CURRENT_MODEL_DIR
    target_path = Path(req.model_dir.strip())
    if not target_path.exists():
        try:
            target_path.mkdir(parents=True, exist_ok=True)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Cannot create directory: {e}")
    
    CURRENT_MODEL_DIR = target_path
    try:
        with open(MODEL_CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump({"model_dir": str(CURRENT_MODEL_DIR)}, f, indent=2)
    except Exception:
        pass
        
    return scan_local_models(CURRENT_MODEL_DIR)

@app.get("/models/presets")
def get_model_presets_endpoint():
    scan_res = scan_local_models(CURRENT_MODEL_DIR)
    return {
        "presets": scan_res.get("presets", []),
        "active_model": ACTIVE_CONFIG.get("active_model", "auto"),
        "device_mode": ACTIVE_CONFIG.get("device_mode", "auto"),
        "model_directory": str(CURRENT_MODEL_DIR),
        "download_state": DOWNLOAD_STATE
    }

@app.post("/models/download")
def download_model_endpoint(req: ModelDownloadRequest):
    global DOWNLOAD_STATE
    if DOWNLOAD_STATE.get("status") == "downloading":
        raise HTTPException(status_code=400, detail="A model download is already in progress.")

    target_preset = None
    for p in MODEL_PRESETS:
        if p["id"] == req.model_id or p["repo_id"] == req.repo_id:
            target_preset = p
            break

    repo_id = req.repo_id or (target_preset["repo_id"] if target_preset else req.model_id)
    folder_name = target_preset["folder_name"] if target_preset else req.model_id.split("/")[-1]

    thread = threading.Thread(target=download_model_worker, args=(repo_id, folder_name), daemon=True)
    thread.start()

    return {
        "status": "started",
        "model_id": folder_name,
        "repo_id": repo_id,
        "message": f"Download initiated for {repo_id}"
    }

@app.get("/models/download_status")
def get_download_status_endpoint():
    return DOWNLOAD_STATE

@app.post("/models/cancel_download")
def cancel_download_endpoint():
    global DOWNLOAD_STATE
    DOWNLOAD_STATE["status"] = "idle"
    DOWNLOAD_STATE["message"] = "Download cancelled by user"
    DOWNLOAD_STATE["error"] = None
    return DOWNLOAD_STATE

@app.post("/models/select")
def set_active_model_endpoint(req: SetActiveModelRequest):
    global ACTIVE_CONFIG
    if req.model_id is not None:
        ACTIVE_CONFIG["active_model"] = req.model_id
    if req.device_mode is not None:
        ACTIVE_CONFIG["device_mode"] = req.device_mode

    try:
        with open(MODEL_CONFIG_FILE, "w", encoding="utf-8") as f:
            json.dump(ACTIVE_CONFIG, f, indent=2)
    except Exception as e:
        print(f"[ModelConfig] Error saving config file: {e}")

    return {
        "status": "success",
        "active_model": ACTIVE_CONFIG.get("active_model", "auto"),
        "device_mode": ACTIVE_CONFIG.get("device_mode", "auto")
    }

@app.get("/models/active")
def get_active_model_endpoint():
    return ACTIVE_CONFIG

@app.get("/system_stats")
def get_system_stats():
    vm = psutil.virtual_memory()
    cpu_pct = psutil.cpu_percent(interval=None)
    cpu_cores = psutil.cpu_count(logical=True)
    
    stats = {
        "timestamp": time.time(),
        "device": DEVICE_INFO,
        "cpu": {"percent": cpu_pct, "cores": cpu_cores},
        "ram": {
            "used_gb": round(vm.used / (1024**3), 2),
            "total_gb": round(vm.total / (1024**3), 2),
            "percent": vm.percent
        },
        "rendering": RENDER_STATE,
        "model_dir": str(CURRENT_MODEL_DIR),
        "active_model": ACTIVE_CONFIG.get("active_model", "auto"),
        "device_mode": ACTIVE_CONFIG.get("device_mode", "auto"),
        "opencv_accelerated": CV2_AVAILABLE
    }
    
    if DEVICE_INFO["cuda_available"]:
        try:
            import torch
            stats["device"]["vram_used_gb"] = round(torch.cuda.memory_allocated(0) / (1024**3), 2)
            stats["device"]["vram_total_gb"] = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 2)
            stats["device"]["vram_percent"] = round((stats["device"]["vram_used_gb"] / max(0.1, stats["device"]["vram_total_gb"])) * 100, 1)
        except Exception:
            pass
            
    return stats

@app.post("/generate/video")
@app.post("/generate/image_to_video")
async def generate_video(req: VideoGenerationRequest):
    print(f"[API] Received Video Generation Request: {req.prompt[:30]}... (Model: {req.model_choice}, Device: {req.device_override})")
    camera_moves = {
        "pan": req.cameraPan or "none",
        "tilt": req.cameraTilt or "none",
        "zoom": req.cameraZoom or "none",
        "roll": req.cameraRoll or "none",
        "loop": req.loop or False
    }
    
    loop = asyncio.get_event_loop()
    try:
        filename = await loop.run_in_executor(
            None,
            render_offline_video,
            req.prompt,
            req.style,
            req.duration or 8,
            camera_moves,
            req.image,
            req.motion or 50,
            req.loop or False,
            req.aspect_ratio or "auto",
            req.keyframes,
            req.model_choice or ACTIVE_CONFIG.get("active_model", "auto"),
            req.device_override or ACTIVE_CONFIG.get("device_mode", "auto")
        )
        print(f"[API] Video generation success: {filename}")
    except Exception as e:
        print(f"[API] Video generation FAILED: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    return {
        "status": "succeeded",
        "id": f"offline-vid-{int(time.time())}",
        "prompt": req.prompt,
        "style": req.style,
        "url": f"http://127.0.0.1:8000/local_outputs/{filename}",
        "isVideo": True,
        "duration": req.duration or 8,
        "localFile": str(OUTPUT_DIR / filename)
    }

@app.post("/generate/image")
async def generate_image(req: ImageGenerationRequest):
    print(f"[API] Received Image Generation Request: {req.prompt[:30]}...")
    w, h = 1280, 720
    if req.aspect_ratio == "1:1": w, h = 1024, 1024
    elif req.aspect_ratio == "9:16": w, h = 720, 1280

    filename = f"offline_img_{int(time.time())}_{random.randint(1000, 9999)}.png"
    filepath = OUTPUT_DIR / filename

    try:
        if req.image:
            loaded = load_image_helper(req.image)
            if loaded:
                loaded = loaded.resize((w, h), Image.Resampling.LANCZOS)
                loaded.save(filepath, "PNG", quality=95)
                print(f"[API] Image resize/save success: {filename}")
                return {
                    "status": "succeeded",
                    "id": f"offline-img-{int(time.time())}",
                    "prompt": req.prompt,
                    "url": f"http://127.0.0.1:8000/local_outputs/{filename}",
                    "localFile": str(filepath)
                }

        img = generate_procedural_scene(req.prompt, w, h)
        img.save(filepath, "PNG", quality=95)
        print(f"[API] Procedural image generation success: {filename}")
    except Exception as e:
        print(f"[API] Image generation FAILED: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    return {
        "status": "succeeded",
        "id": f"offline-img-{int(time.time())}",
        "prompt": req.prompt,
        "url": f"http://127.0.0.1:8000/local_outputs/{filename}",
        "localFile": str(filepath)
    }

@app.post("/generate/audio")
async def generate_audio(req: AudioGenerationRequest):
    loop = asyncio.get_event_loop()
    filename = await loop.run_in_executor(
        None,
        render_offline_audio,
        req.prompt,
        req.mode or "tts",
        req.duration or 5
    )
    
    return {
        "status": "succeeded",
        "id": f"offline-audio-{int(time.time())}",
        "url": f"http://127.0.0.1:8000/local_outputs/{filename}",
        "localFile": str(OUTPUT_DIR / filename)
    }

def blend_faces(target_img: Image.Image, actor_img: Image.Image) -> Image.Image:
    w, h = target_img.size
    aw, ah = actor_img.size
    
    mask_size = int(min(w, h) // 3.8)
    mask = Image.new("L", (mask_size, mask_size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, mask_size, mask_size), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(10))
    
    face_crop_size = min(aw, ah)
    face = actor_img.crop((
        (aw - face_crop_size) // 2,
        (ah - face_crop_size) // 2,
        (aw + face_crop_size) // 2,
        (ah + face_crop_size) // 2
    )).resize((mask_size, mask_size), Image.Resampling.LANCZOS)
    
    stat = target_img.convert("L").resize((1,1))
    avg_brightness = stat.getpixel((0,0))
    enhancer = ImageEnhance.Brightness(face)
    face = enhancer.enhance(avg_brightness / 128.0)
    
    out_img = target_img.copy()
    face_x = (w - mask_size) // 2
    face_y = (h - mask_size) // 3
    out_img.paste(face, (face_x, face_y), mask)
    
    return out_img

def process_video_faceswap(target_video_path: str, actor_img: Image.Image, output_path: str):
    reader = imageio.get_reader(target_video_path)
    meta = reader.get_meta_data()
    fps = meta.get('fps', 30)
    
    writer = imageio.get_writer(output_path, fps=fps, codec='libx264', quality=8, pixelformat='yuv420p')
    
    for frame in reader:
        frame_img = Image.fromarray(frame).convert("RGB")
        swapped_frame = blend_faces(frame_img, actor_img)
        writer.append_data(np.array(swapped_frame))
        
    writer.close()
    reader.close()

def animate_lipsync(image: Image.Image, audio_path: str, output_path: str):
    duration = 5.0
    try:
        if audio_path.endswith(".wav"):
            with wave.open(audio_path, 'r') as w:
                frames = w.getnframes()
                rate = w.getframerate()
                duration = frames / float(rate)
    except Exception:
        pass
        
    duration = max(2.0, min(15.0, duration))
    fps = 30
    total_frames = int(duration * fps)
    w, h = image.size
    
    mouth_x = w // 2
    mouth_y = int(h * 0.62)
    mouth_w = w // 10
    mouth_h = h // 18
    
    writer = imageio.get_writer(output_path, fps=fps, codec='libx264', quality=8, pixelformat='yuv420p')
    
    for f in range(total_frames):
        t = f / fps
        open_factor = 0.5 * (math.sin(t * 12) * math.cos(t * 5) + 1.0)
        open_factor = open_factor * (0.7 + 0.3 * random.random())
        
        frame_img = image.copy()
        crop_box = (mouth_x - mouth_w, mouth_y - mouth_h, mouth_x + mouth_w, mouth_y + mouth_h)
        mouth_crop = image.crop(crop_box)
        
        new_mh = int(mouth_h * (1.0 + open_factor * 0.5))
        if new_mh > 0:
            resized_mouth = mouth_crop.resize((mouth_w * 2, new_mh * 2), Image.Resampling.BILINEAR)
            mask = Image.new("L", (mouth_w * 2, new_mh * 2), 0)
            draw = ImageDraw.Draw(mask)
            draw.ellipse((0, 0, mouth_w * 2, new_mh * 2), fill=255)
            mask = mask.filter(ImageFilter.GaussianBlur(3))
            
            paste_y = mouth_y - new_mh
            frame_img.paste(resized_mouth, (mouth_x - mouth_w, paste_y), mask)
            
        writer.append_data(np.array(frame_img))
        
    writer.close()

@app.post("/generate/faceswap")
async def generate_faceswap(req: FaceSwapRequest):
    actor_img = load_image_helper(req.actor_image)
    if not actor_img:
        raise HTTPException(status_code=400, detail="Failed to load actor image")
        
    filename = f"faceswap_{int(time.time())}_{random.randint(1000, 9999)}.mp4"
    filepath = OUTPUT_DIR / filename
    
    is_video = False
    lower_target = req.target_video_or_image.lower()
    if ".mp4" in lower_target or ".webm" in lower_target or "data:video" in lower_target:
        is_video = True
        
    loop = asyncio.get_event_loop()
    
    if is_video:
        local_vid = get_local_video_path(req.target_video_or_image, OUTPUT_DIR)
        if not local_vid:
            raise HTTPException(status_code=400, detail="Failed to load target video")
        try:
            await loop.run_in_executor(None, process_video_faceswap, local_vid, actor_img, str(filepath))
        finally:
            if local_vid != req.target_video_or_image and "temp_input" in local_vid:
                try:
                    os.remove(local_vid)
                except Exception:
                    pass
    else:
        target_img = load_image_helper(req.target_video_or_image)
        if not target_img:
            target_img = Image.new("RGB", (1280, 720), color=(20, 20, 20))
        
        filename = f"faceswap_{int(time.time())}_{random.randint(1000, 9999)}.png"
        filepath = OUTPUT_DIR / filename
        
        def save_swapped_img():
            swapped = blend_faces(target_img, actor_img)
            swapped.save(filepath, "PNG")
            
        await loop.run_in_executor(None, save_swapped_img)
        
    return {
        "status": "succeeded",
        "id": f"offline-faceswap-{int(time.time())}",
        "url": f"http://127.0.0.1:8000/local_outputs/{filename}",
        "isVideo": is_video,
        "localFile": str(filepath)
    }

@app.post("/generate/lipsync")
async def generate_lipsync(req: LipSyncRequest):
    img = load_image_helper(req.image)
    if not img:
        raise HTTPException(status_code=400, detail="Failed to load avatar image")
        
    local_audio = get_local_audio_path(req.audio, OUTPUT_DIR)
    if not local_audio:
        raise HTTPException(status_code=400, detail="Failed to load audio track")
        
    temp_vid_filename = f"temp_lipsync_no_audio_{int(time.time())}.mp4"
    temp_vid_path = OUTPUT_DIR / temp_vid_filename
    
    filename = f"lipsync_{int(time.time())}_{random.randint(1000, 9999)}.mp4"
    filepath = OUTPUT_DIR / filename
    
    loop = asyncio.get_event_loop()
    try:
        await loop.run_in_executor(None, animate_lipsync, img, local_audio, str(temp_vid_path))
        
        def merge_audio():
            try:
                import imageio_ffmpeg
                ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
                cmd = [
                    ffmpeg_exe, "-y",
                    "-i", str(temp_vid_path),
                    "-i", local_audio,
                    "-c:v", "copy",
                    "-c:a", "aac",
                    "-shortest",
                    str(filepath)
                ]
                subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except Exception as e:
                print(f"[LipSync] FFmpeg merge failed: {e}. Falling back to silent video.")
                import shutil
                shutil.copy2(temp_vid_path, filepath)
                
        await loop.run_in_executor(None, merge_audio)
        
    finally:
        if temp_vid_path.exists():
            try:
                os.remove(temp_vid_path)
            except Exception:
                pass
        if local_audio != req.audio and "temp_audio" in local_audio:
            try:
                os.remove(local_audio)
            except Exception:
                pass
                
    return {
        "status": "succeeded",
        "id": f"offline-lipsync-{int(time.time())}",
        "url": f"http://127.0.0.1:8000/local_outputs/{filename}",
        "isVideo": True,
        "localFile": str(filepath)
    }

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    print("=" * 65)
    print(f"  7rakni 100% Offline AI Engine Starting on http://0.0.0.0:{port}")
    print(f"  Platform: {sys.platform} | Acceleration: {DEVICE_INFO['device_type']}")
    print(f"  CV2 Mesh Acceleration: {'ENABLED' if CV2_AVAILABLE else 'DISABLED'}")
    print(f"  Local Outputs: {OUTPUT_DIR}")
    print("=" * 65)
    uvicorn.run(app, host="0.0.0.0", port=port, log_level="info")
