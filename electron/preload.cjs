const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  
  // System and hardware queries
  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),
  getEngineStatus: () => ipcRenderer.invoke('get-engine-status'),
  restartEngine: () => ipcRenderer.invoke('restart-engine'),
  
  // Native File dialogs & Explorer integration
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  selectFile: (options) => ipcRenderer.invoke('select-file', options),
  saveFileToDisk: (options) => ipcRenderer.invoke('save-file-to-disk', options),
  openPath: (targetPath) => ipcRenderer.invoke('open-path', targetPath),
  showItemInFolder: (filePath) => ipcRenderer.invoke('show-item-in-folder', filePath),
  getExportsDirectory: () => ipcRenderer.invoke('get-exports-dir'),
  getModelsDirectory: () => ipcRenderer.invoke('get-models-dir'),
  
  // Window controls
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  maximizeWindow: () => ipcRenderer.send('window-maximize'),
  closeWindow: () => ipcRenderer.send('window-close'),
  
  // Event listeners
  onEngineStatusChange: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('engine-status-change', handler);
    return () => ipcRenderer.removeListener('engine-status-change', handler);
  },
  onEngineLog: (callback) => {
    const handler = (_event, log) => callback(log);
    ipcRenderer.on('engine-log', handler);
    return () => ipcRenderer.removeListener('engine-log', handler);
  }
});
