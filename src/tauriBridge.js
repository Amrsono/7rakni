/**
 * 7rakni Desktop Bridge (Unified Tauri & Electron)
 * Interfaces frontend with native desktop commands and local offline sidecar.
 */

export const isDesktopApp = () => {
  return typeof window !== 'undefined' && (Boolean(window.__TAURI__) || Boolean(window.electronAPI));
};

export const isTauriApp = () => {
  return typeof window !== 'undefined' && Boolean(window.__TAURI__);
};

export const isElectronApp = () => {
  return typeof window !== 'undefined' && Boolean(window.electronAPI);
};

/**
 * Clean up raw GPU renderer string from WebGL
 */
export function cleanGpuName(renderer) {
  if (!renderer) return 'Unknown GPU';
  let name = renderer;

  // 1. Remove ANGLE wrapper: ANGLE (...) -> content inside
  name = name.replace(/^ANGLE\s*\((.*)\)$/i, '$1');
  if (name.startsWith('ANGLE (')) {
    name = name.replace(/^ANGLE\s*\(/i, '').replace(/\)$/, '');
  }

  // 2. Strip Direct3D / OpenGL / Vulkan / shader specs
  name = name
    .replace(/Direct3D\d*.*/i, '')
    .replace(/OpenGL.*/i, '')
    .replace(/Vulkan.*/i, '')
    .replace(/vs_\d+_\d+.*/i, '')
    .replace(/ps_\d+_\d+.*/i, '')
    .replace(/D3D\d+.*/i, '')
    .replace(/\/PCIe\/SSE2/i, '')
    .replace(/\(0x[0-9a-fA-F]+\)/g, '')
    .trim();

  // 3. Handle duplicated vendor names (e.g. "NVIDIA, NVIDIA GeForce RTX 3070...")
  if (name.includes(',')) {
    const parts = name.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length > 1 && parts[1].toLowerCase().includes(parts[0].toLowerCase())) {
      name = parts[1];
    } else if (parts.length > 0) {
      name = parts[parts.length - 1] || parts[0];
    }
  }

  // Clean trailing commas/dashes/spaces
  name = name.replace(/^[\s,:-]+|[\s,:-]+$/g, '').trim();

  return name || renderer;
}

/**
 * Detect GPU hardware using the browser's WebGL renderer info.
 * This works in any browser without needing the Python engine or a native shell.
 */
export function detectGpuViaWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return null;

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugExt) return null;

    const renderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '';
    const vendor = gl.getParameter(debugExt.UNMASKED_VENDOR_WEBGL) || '';

    // Clean up the canvas
    const loseCtx = gl.getExtension('WEBGL_lose_context');
    if (loseCtx) loseCtx.loseContext();

    if (!renderer) return null;

    const rendererLower = renderer.toLowerCase();
    const isNvidia = rendererLower.includes('nvidia') || rendererLower.includes('geforce') || rendererLower.includes('rtx') || rendererLower.includes('gtx') || rendererLower.includes('quadro');
    const isAmd = rendererLower.includes('amd') || rendererLower.includes('radeon') || rendererLower.includes('rx ');
    const isIntel = rendererLower.includes('intel') || rendererLower.includes('uhd') || rendererLower.includes('iris') || rendererLower.includes('arc');
    const isApple = rendererLower.includes('apple') || rendererLower.includes('m1') || rendererLower.includes('m2') || rendererLower.includes('m3') || rendererLower.includes('m4');

    // Determine GPU type label
    let gpuType = 'GPU';
    if (isNvidia) gpuType = 'NVIDIA GPU';
    else if (isAmd) gpuType = 'AMD GPU';
    else if (isIntel) gpuType = 'Intel Integrated';
    else if (isApple) gpuType = 'Apple Silicon GPU';

    const cleanedName = cleanGpuName(renderer);

    return {
      gpu_name: cleanedName,
      gpu_type: gpuType,
      gpu_vendor: vendor,
      is_cuda_available: isNvidia,
      is_mps_available: isApple,
      detection_source: 'webgl'
    };
  } catch (e) {
    console.warn('WebGL GPU detection failed:', e);
    return null;
  }
}

/**
 * Detects hardware info from all available sources:
 *   1. WebGL renderer baseline (fast client side)
 *   2. Native shell (Tauri detect_hardware / Electron getSystemInfo)
 *   3. Python engine /system_stats endpoint (Source of Truth for AI)
 *
 * @param {string} [engineUrl] - Override URL for the Python engine (defaults to 127.0.0.1:8000)
 */
export const detectTauriHardware = async (engineUrl) => {
  const resolvedEngineUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');

  let hardwareInfo = {
    os: 'Windows',
    arch: 'x64',
    cpu_brand: 'Unknown CPU',
    cpu_cores: 0,
    gpu_name: 'Detecting...',
    gpu_type: 'Unknown',
    is_cuda_available: false,
    is_mps_available: false,
    detection_source: 'none'
  };

  // Baseline client-side WebGL GPU detection
  const webglInfo = detectGpuViaWebGL();

  // 1. Get native OS/CPU/GPU info from Tauri or Electron
  if (isTauriApp() && window.__TAURI__?.core?.invoke) {
    try {
      const nativeInfo = await window.__TAURI__.core.invoke('detect_hardware');
      if (nativeInfo) {
        hardwareInfo = { ...hardwareInfo, ...nativeInfo, detection_source: 'tauri' };
      }
    } catch (err) {
      console.warn('Tauri detect_hardware failed:', err);
    }
  } else if (isElectronApp()) {
    try {
      const info = await window.electronAPI.getSystemInfo();
      if (info) {
        hardwareInfo = {
          ...hardwareInfo,
          os: info.platform || hardwareInfo.os,
          arch: info.arch || hardwareInfo.arch,
          cpu_brand: info.cpu?.model || hardwareInfo.cpu_brand,
          cpu_cores: info.cpu?.cores || hardwareInfo.cpu_cores,
          detection_source: 'electron'
        };
        if (info.gpu && info.gpu.name) {
          hardwareInfo.gpu_name = info.gpu.name;
          hardwareInfo.gpu_type = info.gpu.type || 'GPU';
          hardwareInfo.is_cuda_available = info.gpu.is_cuda_available || false;
        }
      }
    } catch (err) {
      console.warn('Electron getSystemInfo failed:', err);
    }
  }

  // 2. Fetch real GPU info from the Python Engine if online (Source of Truth for AI)
  const engineAddresses = [resolvedEngineUrl];
  if (resolvedEngineUrl !== 'http://127.0.0.1:8000') engineAddresses.push('http://127.0.0.1:8000');
  if (resolvedEngineUrl !== 'http://localhost:8000') engineAddresses.push('http://localhost:8000');

  let engineDetected = false;
  for (const addr of engineAddresses) {
    try {
      const res = await fetch(`${addr}/system_stats`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        const stats = await res.json();
        if (stats.device) {
          hardwareInfo.gpu_name = stats.device.device_name || hardwareInfo.gpu_name;
          hardwareInfo.gpu_type = stats.device.device_type || hardwareInfo.gpu_type;
          hardwareInfo.is_cuda_available = stats.device.cuda_available || false;
          hardwareInfo.is_mps_available = stats.device.mps_available || false;
          if (stats.device.vram_total_gb) hardwareInfo.vram_total_gb = stats.device.vram_total_gb;
          hardwareInfo.detection_source = 'engine';
          engineDetected = true;
          break;
        }
      }
    } catch (err) {
      // Engine not active
    }
  }

  // 3. WebGL Fallback — if engine & native shell didn't provide specific GPU info
  if (!engineDetected && (
    !hardwareInfo.gpu_name ||
    hardwareInfo.gpu_name === 'Detecting...' ||
    hardwareInfo.gpu_name === 'Standard CPU Processor' ||
    hardwareInfo.gpu_name === 'CPU Mode' ||
    hardwareInfo.gpu_name === 'CPU' ||
    hardwareInfo.gpu_name.startsWith('CPU ')
  )) {
    if (webglInfo && webglInfo.gpu_name) {
      hardwareInfo.gpu_name = webglInfo.gpu_name;
      hardwareInfo.gpu_type = webglInfo.gpu_type;
      hardwareInfo.is_cuda_available = webglInfo.is_cuda_available;
      hardwareInfo.is_mps_available = webglInfo.is_mps_available;
      hardwareInfo.detection_source = webglInfo.detection_source;
    }
  }

  return hardwareInfo;
};

export const getDefaultModelDirectory = async () => {
  if (isTauriApp() && window.__TAURI__?.core?.invoke) {
    try {
      return await window.__TAURI__.core.invoke('get_default_model_directory');
    } catch (err) {
      console.warn('Tauri get_default_model_directory failed:', err);
    }
  } else if (isElectronApp() && window.electronAPI?.getModelsDirectory) {
    return await window.electronAPI.getModelsDirectory();
  }
  return null;
};

export const openModelDirectoryInExplorer = async (path = null) => {
  if (isTauriApp() && window.__TAURI__?.core?.invoke) {
    try {
      await window.__TAURI__.core.invoke('open_model_directory', { dirPath: path });
      return true;
    } catch (err) {
      console.warn('Tauri open_model_directory failed:', err);
    }
  } else if (isElectronApp() && window.electronAPI?.openPath) {
    return await window.electronAPI.openPath(path);
  }
  return false;
};

export const selectFolderDialog = async () => {
  if (isElectronApp() && window.electronAPI?.selectDirectory) {
    try {
      return await window.electronAPI.selectDirectory();
    } catch (err) {
      console.warn('Electron selectDirectory failed:', err);
    }
  }
  return null;
};

export const scanLocalModels = async (engineUrl = 'http://127.0.0.1:8000') => {
  try {
    const cleanUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/models/scan`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    // console.warn('Failed to scan models:', err);
  }
  return { total: 0, models: {}, presets: [], directory: localStorage.getItem('7rakni_model_dir') || '' };
};

export const getModelPresets = async (engineUrl = 'http://127.0.0.1:8000') => {
  try {
    const cleanUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/models/presets`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    // console.warn('Failed to fetch model presets:', err);
  }
  return null;
};

export const startModelDownload = async (modelId, repoId = null, engineUrl = 'http://127.0.0.1:8000') => {
  try {
    const cleanUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/models/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_id: modelId, repo_id: repoId })
    });
    return await res.json();
  } catch (err) {
    console.warn('Failed to start model download:', err);
    return { status: 'error', message: err.message };
  }
};

export const getModelDownloadStatus = async (engineUrl = 'http://127.0.0.1:8000') => {
  try {
    const cleanUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/models/download_status`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    // console.warn('Failed to get download status:', err);
  }
  return { status: 'idle', message: 'Engine offline' };
};

export const cancelModelDownload = async (engineUrl = 'http://127.0.0.1:8000') => {
  try {
    const cleanUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/models/cancel_download`, { method: 'POST' });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('Failed to cancel download:', err);
  }
  return { status: 'idle' };
};

export const setActiveModelConfig = async (modelId, deviceMode = 'auto', engineUrl = 'http://127.0.0.1:8000') => {
  localStorage.setItem('7rakni_active_model', modelId || 'auto');
  localStorage.setItem('7rakni_device_mode', deviceMode || 'auto');
  try {
    const cleanUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/models/select`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_id: modelId, device_mode: deviceMode })
    });
    if (res.ok) return await res.json();
  } catch (err) {
    console.warn('Failed to set active model in engine:', err);
  }
  return { status: 'saved_locally', active_model: modelId, device_mode: deviceMode };
};

export const setLocalModelDirectory = async (modelDir, engineUrl = 'http://127.0.0.1:8000') => {
  localStorage.setItem('7rakni_model_dir', modelDir);
  try {
    const cleanUrl = (engineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
    const res = await fetch(`${cleanUrl}/models/set_path`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_dir: modelDir })
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('Failed to set model path in backend:', err);
  }
  return { directory: modelDir, total: 0, models: {}, presets: [] };
};

export const restartLocalEngine = async () => {
  if (isElectronApp() && window.electronAPI?.restartEngine) {
    try {
      return await window.electronAPI.restartEngine();
    } catch (err) {
      console.warn('Electron restartEngine failed:', err);
    }
  }
  return { success: false, status: 'unavailable' };
};
