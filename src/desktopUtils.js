/**
 * 7rakni Native Desktop Integration Utilities
 * Seamlessly interfaces with Windows Electron IPC when running as a desktop app,
 * with graceful fallbacks for web browsers.
 */

export const isDesktopApp = () => {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
};

export const getDesktopSystemInfo = async () => {
  if (isDesktopApp() && window.electronAPI.getSystemInfo) {
    try {
      return await window.electronAPI.getSystemInfo();
    } catch (err) {
      console.warn('Failed to fetch desktop system info:', err);
    }
  }
  return null;
};

export const getDesktopEngineStatus = async () => {
  if (isDesktopApp() && window.electronAPI.getEngineStatus) {
    try {
      return await window.electronAPI.getEngineStatus();
    } catch (err) {
      console.warn('Failed to fetch desktop engine status:', err);
    }
  }
  return null;
};

export const restartDesktopEngine = async () => {
  if (isDesktopApp() && window.electronAPI.restartEngine) {
    try {
      return await window.electronAPI.restartEngine();
    } catch (err) {
      console.warn('Failed to restart engine:', err);
    }
  }
  return null;
};

export const selectDesktopDirectory = async () => {
  if (isDesktopApp() && window.electronAPI.selectDirectory) {
    try {
      return await window.electronAPI.selectDirectory();
    } catch (err) {
      console.warn('Failed to open directory picker:', err);
    }
  }
  return null;
};

export const revealInExplorer = async (filePath) => {
  if (isDesktopApp() && window.electronAPI.showItemInFolder) {
    try {
      await window.electronAPI.showItemInFolder(filePath);
      return true;
    } catch (err) {
      console.warn('Failed to reveal file in explorer:', err);
    }
  }
  return false;
};

export const openPathInExplorer = async (folderPath) => {
  if (isDesktopApp() && window.electronAPI.openPath) {
    try {
      await window.electronAPI.openPath(folderPath);
      return true;
    } catch (err) {
      console.warn('Failed to open folder in explorer:', err);
    }
  }
  return false;
};

export const getExportsDir = async () => {
  if (isDesktopApp() && window.electronAPI.getExportsDirectory) {
    try {
      return await window.electronAPI.getExportsDirectory();
    } catch (err) {
      console.warn('Failed to get exports dir:', err);
    }
  }
  return null;
};

export const saveMediaToDisk = async (fileName, base64Data, customDir = null) => {
  if (isDesktopApp() && window.electronAPI.saveFileToDisk) {
    try {
      return await window.electronAPI.saveFileToDisk({
        fileName,
        base64Data,
        targetDir: customDir
      });
    } catch (err) {
      console.warn('Failed to save file to disk:', err);
    }
  }
  return { success: false };
};
