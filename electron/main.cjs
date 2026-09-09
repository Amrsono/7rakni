/**
 * 7rakni - Native Windows Desktop Application Main Process
 */

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');
const EngineManager = require('./engine_manager.cjs');

// ─────────────────────────────────────────────────────────────
// 1. HARDWARE ACCELERATION & GPU FLAGS
// ─────────────────────────────────────────────────────────────
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-webgl2-compute-context');
// Re-enable acceleration for AI/WebGPU
app.commandLine.appendSwitch('enable-accelerated-video-decode');

// Prevent multiple instances
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;
const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

// Simplified and robust path resolution
const projectRoot = isDev ? path.join(__dirname, '..') : process.resourcesPath;

const engineManager = new EngineManager({
  port: 8000,
  projectRoot: projectRoot
});

// Ensure default exports directory exists
const defaultExportsDir = path.join(os.homedir(), 'Videos', '7rakni_Exports');
if (!fs.existsSync(defaultExportsDir)) {
  try {
    fs.mkdirSync(defaultExportsDir, { recursive: true });
  } catch (err) {
    console.error('Failed to create default exports dir:', err);
  }
}

// Ensure default models directory exists (matching local_engine.py: %LOCALAPPDATA%\7rakni\models)
const defaultModelsDir = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), '7rakni', 'models')
  : path.join(os.homedir(), '.local', 'share', '7rakni', 'models');
if (!fs.existsSync(defaultModelsDir)) {
  try {
    fs.mkdirSync(defaultModelsDir, { recursive: true });
  } catch (err) {
    console.error('Failed to create default models dir:', err);
  }
}

// ─────────────────────────────────────────────────────────────
// 2. BROWSER WINDOW CREATION
// ─────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0B0F17',
    title: '7rakni Studio - 100% Local AI Suite',
    show: false,
    frame: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false, // allow loading local file:// video/audio outputs
      allowRunningInsecureContent: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  if (isDev) {
    const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
    mainWindow.loadURL(devServerUrl).catch(() => {
      // Fallback if dev server is still starting
      setTimeout(() => mainWindow.loadURL(devServerUrl), 1500);
    });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Troubleshooting for black screen
  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error(`Failed to load: ${errorDescription} (${errorCode})`);
  });

  // Hotkey to open DevTools if black screen happens
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.control && input.shift && input.key.toLowerCase() === 'i') {
      mainWindow.webContents.openDevTools();
    }
  });
}

// ─────────────────────────────────────────────────────────────
// 3. IPC HANDLERS
// ─────────────────────────────────────────────────────────────
function registerIpcHandlers() {
  // System / Hardware telemetry
  ipcMain.handle('get-system-info', async () => {
    const cpus = os.cpus();
    const totalMemGb = round(os.totalmem() / (1024 ** 3), 2);
    const freeMemGb = round(os.freemem() / (1024 ** 3), 2);
    const usedMemGb = round(totalMemGb - freeMemGb, 2);

    // Detect GPU via nvidia-smi or Windows WMI
    let gpu = { name: null, type: 'CPU', is_cuda_available: false };
    if (process.platform === 'win32') {
      try {
        const smiResult = await new Promise((resolve) => {
          exec('nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits', { timeout: 3000 }, (err, stdout) => {
            if (err || !stdout) return resolve(null);
            const parts = stdout.trim().split(',').map(s => s.trim());
            if (parts.length >= 2) {
              resolve({ name: parts[0], vramMb: parseInt(parts[1], 10) });
            } else {
              resolve(null);
            }
          });
        });
        if (smiResult) {
          gpu.name = smiResult.name;
          gpu.type = 'NVIDIA CUDA GPU';
          gpu.is_cuda_available = true;
          gpu.vram_total_gb = round(smiResult.vramMb / 1024, 2);
        }
      } catch (e) {
        // nvidia-smi not available
      }

      // Fallback to PowerShell Win32_VideoController if nvidia-smi didn't return a GPU
      if (!gpu.name) {
        try {
          const wmiResult = await new Promise((resolve) => {
            exec('powershell -NoProfile -Command "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name"', { timeout: 3000 }, (err, stdout) => {
              if (err || !stdout) return resolve(null);
              const lines = stdout.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.includes('Microsoft Basic'));
              if (lines.length > 0) {
                let chosen = lines[0];
                for (const line of lines) {
                  const lower = line.toLowerCase();
                  if (lower.includes('nvidia') || lower.includes('geforce') || lower.includes('rtx') || lower.includes('gtx') || lower.includes('amd') || lower.includes('radeon')) {
                    chosen = line;
                    break;
                  }
                }
                resolve(chosen);
              } else {
                resolve(null);
              }
            });
          });
          if (wmiResult) {
            gpu.name = wmiResult;
            const lowerName = wmiResult.toLowerCase();
            if (lowerName.includes('nvidia') || lowerName.includes('geforce') || lowerName.includes('rtx') || lowerName.includes('gtx')) {
              gpu.type = 'NVIDIA GPU';
              gpu.is_cuda_available = true;
            } else if (lowerName.includes('amd') || lowerName.includes('radeon')) {
              gpu.type = 'AMD GPU';
            } else if (lowerName.includes('intel') || lowerName.includes('uhd') || lowerName.includes('iris')) {
              gpu.type = 'Intel Integrated';
            } else {
              gpu.type = 'GPU';
            }
          }
        } catch (e) {
          // PowerShell WMI query failed
        }
      }
    }

    return {
      platform: 'Windows ' + os.release(),
      arch: os.arch(),
      hostname: os.hostname(),
      cpu: {
        model: cpus.length > 0 ? cpus[0].model : 'Unknown CPU',
        cores: cpus.length,
        speedMhz: cpus.length > 0 ? cpus[0].speed : 0
      },
      memory: {
        totalGb: totalMemGb,
        usedGb: usedMemGb,
        freeGb: freeMemGb,
        percent: Math.round((usedMemGb / totalMemGb) * 100)
      },
      gpu: gpu,
      exportsDir: defaultExportsDir
    };
  });

  ipcMain.handle('get-engine-status', async () => {
    const health = await engineManager.checkHealth();
    return {
      status: engineManager.status,
      port: engineManager.port,
      health: health.ok ? health.data : null
    };
  });

  ipcMain.handle('restart-engine', async () => {
    engineManager.stop();
    const success = await engineManager.start();
    return { success, status: engineManager.status };
  });

  // Windows Directory Selection Dialog
  ipcMain.handle('select-directory', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  // Windows File Selection Dialog
  ipcMain.handle('select-file', async (_event, options = {}) => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: options.filters || [
        { name: 'All Media', extensions: ['mp4', 'png', 'jpg', 'jpeg', 'webp', 'mp3', 'wav'] }
      ]
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  // Direct save to Windows disk
  ipcMain.handle('save-file-to-disk', async (_event, { fileName, base64Data, targetDir }) => {
    try {
      const destDir = targetDir || defaultExportsDir;
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }
      const destPath = path.join(destDir, fileName);
      const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');
      fs.writeFileSync(destPath, Buffer.from(cleanBase64, 'base64'));
      return { success: true, filePath: destPath };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('open-path', async (_event, targetPath) => {
    if (!targetPath) return false;
    await shell.openPath(targetPath);
    return true;
  });

  ipcMain.handle('show-item-in-folder', async (_event, targetPath) => {
    if (!targetPath) return false;
    shell.showItemInFolder(targetPath);
    return true;
  });

  ipcMain.handle('get-exports-dir', () => defaultExportsDir);
  ipcMain.handle('get-models-dir', () => defaultModelsDir);

  // Window frame controls
  ipcMain.on('window-minimize', () => mainWindow?.minimize());
  ipcMain.on('window-maximize', () => {
    if (mainWindow?.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow?.maximize();
    }
  });
  ipcMain.on('window-close', () => mainWindow?.close());
}

function round(val, decimals = 2) {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

// ─────────────────────────────────────────────────────────────
// 4. APP LIFECYCLE
// ─────────────────────────────────────────────────────────────
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  registerIpcHandlers();
  
  // Forward engine logs and status to renderer
  engineManager.onLog((log) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine-log', log);
    }
  });

  engineManager.onStatusChange((status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('engine-status-change', status);
    }
  });

  // Start the local engine in background
  try {
    console.log('[Main] Initializing 7rakni Services...');
    const started = await engineManager.start();
    if (!started) {
      console.warn('[Main] Local engine initialization timed out, retrying once...');
      await engineManager.start();
    }
  } catch (err) {
    console.error('Failed to auto-start local engine:', err);
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  engineManager.stop();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  engineManager.stop();
});
