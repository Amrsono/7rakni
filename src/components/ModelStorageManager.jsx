import React, { useState, useEffect, useRef } from 'react';
import { 
  Folder, 
  FolderOpen, 
  RefreshCw, 
  HardDrive, 
  Cpu, 
  Zap, 
  CheckCircle, 
  AlertCircle, 
  Sliders, 
  ExternalLink,
  Layers,
  Power,
  Download,
  Check,
  Terminal,
  Copy,
  Info,
  XCircle,
  HelpCircle,
  Play
} from 'lucide-react';
import { 
  isTauriApp, 
  isElectronApp,
  detectTauriHardware, 
  getDefaultModelDirectory, 
  openModelDirectoryInExplorer, 
  scanLocalModels, 
  setLocalModelDirectory,
  restartLocalEngine,
  getModelPresets,
  startModelDownload,
  getModelDownloadStatus,
  cancelModelDownload,
  setActiveModelConfig,
  selectFolderDialog
} from '../tauriBridge';

const DEFAULT_PRESETS = [
  {
    id: 'text-to-video-ms-1.7b',
    repo_id: 'damo-vilab/text-to-video-ms-1.7b',
    name: 'ModelScope Text-To-Video (1.7B)',
    folder_name: 'text-to-video-ms-1.7b',
    type: 'text_to_video',
    device_target: 'CPU & Low VRAM GPUs (2GB - 6GB)',
    recommended_device: 'cpu',
    can_run_on_cpu: true,
    vram_required: '0 GB (Runs on CPU) or 2-4 GB GPU',
    ram_required: '8 GB System RAM',
    size_gb: 5.3,
    badge: 'CPU Compatible',
    badge_color: '#38bdf8',
    description: 'Generates real multi-frame video synthesis directly on standard multi-core CPUs. Perfect for systems with 2GB-4GB VRAM.',
    hf_url: 'https://huggingface.co/damo-vilab/text-to-video-ms-1.7b'
  },
  {
    id: 'ltx-video',
    repo_id: 'Lightricks/LTX-Video',
    name: 'Lightricks LTX-Video (DiT)',
    folder_name: 'ltx-video',
    type: 'text_to_video',
    device_target: 'High-Performance GPU (12GB+ VRAM)',
    recommended_device: 'cuda',
    can_run_on_cpu: false,
    vram_required: '12+ GB VRAM (RTX 3060/4070/4080/4090)',
    ram_required: '16-32 GB System RAM',
    size_gb: 10.2,
    badge: 'High-End GPU',
    badge_color: '#a855f7',
    description: 'Cutting-edge DiT diffusion transformer by Lightricks. High fps and temporal coherence. Best tested on high-end NVIDIA GPUs.',
    hf_url: 'https://huggingface.co/Lightricks/LTX-Video'
  },
  {
    id: 'cogvideox-2b',
    repo_id: 'THUDM/CogVideoX-2b',
    name: 'THUDM CogVideoX-2B',
    folder_name: 'cogvideox-2b',
    type: 'text_to_video',
    device_target: 'Modern GPU (8GB - 12GB VRAM)',
    recommended_device: 'cuda',
    can_run_on_cpu: false,
    vram_required: '8-12 GB VRAM',
    ram_required: '16 GB System RAM',
    size_gb: 9.0,
    badge: 'GPU Accelerated',
    badge_color: '#10b981',
    description: 'Expert open-weights video generation diffusion transformer by THUDM. Smooth cinematic quality.',
    hf_url: 'https://huggingface.co/THUDM/CogVideoX-2b'
  }
];

export default function ModelStorageManager({ onClose, localEngineStatus, localEngineUrl }) {
  const [modelDir, setModelDir] = useState('');
  const [hardware, setHardware] = useState({ gpu_name: 'Detecting Hardware...', is_cuda_available: false, os: 'Windows', arch: 'x64' });
  const [scanResult, setScanResult] = useState({ total: 0, models: {}, presets: [] });
  const [presets, setPresets] = useState(DEFAULT_PRESETS);
  const [activeModel, setActiveModel] = useState(localStorage.getItem('7rakni_active_model') || 'auto');
  const [deviceMode, setDeviceMode] = useState(localStorage.getItem('7rakni_device_mode') || 'auto');
  const [isLoading, setIsLoading] = useState(false);
  const [scanFeedback, setScanFeedback] = useState('');
  const [isStartingEngine, setIsStartingEngine] = useState(false);
  const [customDirInput, setCustomDirInput] = useState(localStorage.getItem('7rakni_model_dir') || '');
  const [downloadState, setDownloadState] = useState({ status: 'idle', model_id: null, progress_percent: 0, message: '' });
  const [showWalkthrough, setShowWalkthrough] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  const pollIntervalRef = useRef(null);

  // Derive hardware info from the already-polled localEngineStatus when available
  useEffect(() => {
    if (localEngineStatus?.online && localEngineStatus?.device) {
      const dev = localEngineStatus.device;
      setHardware(prev => ({
        ...prev,
        gpu_name: dev.device_name || dev.name || prev.gpu_name,
        gpu_type: dev.device_type || dev.type || prev.gpu_type,
        is_cuda_available: dev.cuda_available || false,
        is_mps_available: dev.mps_available || false,
        vram_total_gb: dev.vram_total_gb || prev.vram_total_gb,
        detection_source: 'engine'
      }));
    }
  }, [localEngineStatus?.online, localEngineStatus?.device?.device_name, localEngineStatus?.device?.name]);

  const refreshInfo = async () => {
    setIsLoading(true);
    setScanFeedback('');
    try {
      // 1. Hardware
      if (localEngineStatus?.online && (localEngineStatus?.device?.device_name || localEngineStatus?.device?.name)) {
        const dev = localEngineStatus.device;
        setHardware(prev => ({
          ...prev,
          gpu_name: dev.device_name || dev.name || prev.gpu_name,
          gpu_type: dev.device_type || dev.type || prev.gpu_type,
          is_cuda_available: dev.cuda_available || false,
          is_mps_available: dev.mps_available || false,
          vram_total_gb: dev.vram_total_gb || prev.vram_total_gb,
          detection_source: 'engine'
        }));
      } else {
        const hw = await detectTauriHardware(localEngineUrl);
        if (hw) setHardware(hw);
      }

      // 2. Default dir
      const defaultDir = (await getDefaultModelDirectory()) || localStorage.getItem('7rakni_model_dir') || '';

      // 3. Presets & Scan from Engine
      const presetData = await getModelPresets(localEngineUrl);
      if (presetData && presetData.presets) {
        setPresets(presetData.presets);
        if (presetData.active_model) setActiveModel(presetData.active_model);
        if (presetData.device_mode) setDeviceMode(presetData.device_mode);
        if (presetData.download_state) setDownloadState(presetData.download_state);
      }

      const scan = await scanLocalModels(localEngineUrl);
      if (scan) {
        setScanResult(scan);
        const finalDir = scan.directory || defaultDir;
        setModelDir(finalDir);
        setCustomDirInput(finalDir);
        if (scan.presets && scan.presets.length > 0) {
          setPresets(scan.presets);
        }
        setScanFeedback(`✓ Scanned ${scan.total || 0} local weights`);
      } else {
        setModelDir(defaultDir);
        setCustomDirInput(defaultDir);
        setScanFeedback('✓ Scan complete');
      }
    } catch (e) {
      console.warn('Error refreshing model storage info:', e);
      setScanFeedback('! Scan completed with warnings');
    } finally {
      setIsLoading(false);
      setTimeout(() => setScanFeedback(''), 3500);
    }
  };

  useEffect(() => {
    refreshInfo();
  }, [localEngineUrl]);

  // Download polling
  useEffect(() => {
    if (downloadState.status === 'downloading') {
      pollIntervalRef.current = setInterval(async () => {
        const status = await getModelDownloadStatus(localEngineUrl);
        if (status) {
          setDownloadState(status);
          if (status.status === 'completed' || status.status === 'error') {
            clearInterval(pollIntervalRef.current);
            refreshInfo();
          }
        }
      }, 1500);
    } else {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    }

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [downloadState.status, localEngineUrl]);

  const handleStartEngine = async () => {
    setIsStartingEngine(true);
    setScanFeedback('Starting 7rakni Local Engine...');
    try {
      await restartLocalEngine();
      setTimeout(() => {
        refreshInfo();
        setIsStartingEngine(false);
      }, 3000);
    } catch (e) {
      setIsStartingEngine(false);
    }
  };

  const handleOpenExplorer = async () => {
    await openModelDirectoryInExplorer(modelDir);
  };

  const handleBrowseFolder = async () => {
    const selected = await selectFolderDialog();
    if (selected) {
      setCustomDirInput(selected);
      setIsLoading(true);
      const updated = await setLocalModelDirectory(selected, localEngineUrl);
      if (updated) {
        setScanResult(updated);
        setModelDir(updated.directory);
        setScanFeedback(`✓ Linked folder: ${updated.total || 0} models found`);
      }
      setIsLoading(false);
      setTimeout(() => setScanFeedback(''), 3500);
    }
  };

  const handleSaveCustomDir = async (e) => {
    if (e) e.preventDefault();
    if (!customDirInput.trim()) return;
    setIsLoading(true);
    const updated = await setLocalModelDirectory(customDirInput.trim(), localEngineUrl);
    if (updated) {
      setScanResult(updated);
      setModelDir(updated.directory);
      setScanFeedback(`✓ Saved folder: ${updated.total || 0} models found`);
      setTimeout(() => setScanFeedback(''), 3500);
    }
    setIsLoading(false);
  };

  const handleDownloadModel = async (preset) => {
    setDownloadState({
      status: 'downloading',
      model_id: preset.id,
      repo_id: preset.repo_id,
      progress_percent: 5,
      message: `Starting download of ${preset.name}...`
    });
    setScanFeedback(`Downloading ${preset.name}...`);
    const res = await startModelDownload(preset.id, preset.repo_id, localEngineUrl);
    if (res?.status === 'error') {
      setDownloadState({ status: 'error', message: res.message });
    }
  };

  const handleCancelDownload = async () => {
    await cancelModelDownload(localEngineUrl);
    setDownloadState({ status: 'idle', message: 'Cancelled' });
  };

  const handleSelectActiveModel = async (modelId) => {
    setActiveModel(modelId);
    await setActiveModelConfig(modelId, deviceMode, localEngineUrl);
    setScanFeedback(`✓ Active model set to ${modelId}`);
    setTimeout(() => setScanFeedback(''), 3000);
  };

  const handleSetDeviceMode = async (mode) => {
    setDeviceMode(mode);
    await setActiveModelConfig(activeModel, mode, localEngineUrl);
    setScanFeedback(`✓ Execution set to ${mode === 'cpu' ? 'Force CPU Mode' : 'Auto GPU Mode'}`);
    setTimeout(() => setScanFeedback(''), 3000);
  };

  const copyToClipboard = (text, key) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2500);
    }
  };

  return (
    <div style={{
      background: 'rgba(15, 23, 42, 0.96)',
      border: '1px solid rgba(139, 92, 246, 0.3)',
      borderRadius: '16px',
      padding: '20px',
      color: '#f8fafc',
      maxWidth: '100%',
      boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)'
    }}>
      <style>{`
        @keyframes inline-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin-icon {
          animation: inline-spin 1s linear infinite;
        }
        .model-card-hover:hover {
          border-color: rgba(139, 92, 246, 0.5) !important;
          background: rgba(30, 41, 59, 0.7) !important;
        }
      `}</style>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', borderBottom: '1px solid rgba(255, 255, 255, 0.1)', paddingBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ background: 'linear-gradient(135deg, #8b5cf6, #3b82f6)', padding: '10px', borderRadius: '12px' }}>
            <HardDrive size={22} color="#fff" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '700' }}>Local AI Model Storage & Engine</h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>100% On-Device Neural Video Synthesis & Acceleration</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {scanFeedback && (
            <span style={{
              fontSize: '0.75rem',
              color: '#34d399',
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              padding: '4px 10px',
              borderRadius: '6px',
              fontWeight: '600'
            }}>
              {scanFeedback}
            </span>
          )}
          <button 
            onClick={() => setShowWalkthrough(!showWalkthrough)}
            style={{
              background: showWalkthrough ? 'rgba(139, 92, 246, 0.25)' : 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(139, 92, 246, 0.4)',
              color: showWalkthrough ? '#c084fc' : '#cbd5e1',
              padding: '8px 12px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              fontSize: '0.82rem'
            }}
          >
            <HelpCircle size={14} />
            <span>{showWalkthrough ? 'Hide Guide' : 'Download Walkthrough'}</span>
          </button>
          <button 
            onClick={refreshInfo}
            disabled={isLoading}
            style={{
              background: isLoading ? 'rgba(139, 92, 246, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(139, 92, 246, 0.4)',
              color: '#cbd5e1',
              padding: '8px 14px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              fontSize: '0.82rem',
              transition: 'all 0.2s'
            }}
          >
            <RefreshCw size={14} className={isLoading ? 'spin-icon' : ''} />
            <span>{isLoading ? 'Scanning...' : 'Rescan'}</span>
          </button>
        </div>
      </div>

      {/* Hardware Acceleration Indicator (Auto-detection kept intact) */}
      <div style={{
        background: 'rgba(30, 41, 59, 0.6)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '12px',
        padding: '16px',
        marginBottom: '16px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <div style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: '700' }}>
            Hardware Engine Auto-Detection
          </div>
          {!localEngineStatus?.online && (
            <button
              onClick={handleStartEngine}
              disabled={isStartingEngine}
              style={{
                background: 'linear-gradient(135deg, #10b981, #059669)',
                border: 'none',
                color: '#fff',
                padding: '4px 12px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Power size={12} className={isStartingEngine ? 'spin-icon' : ''} />
              <span>{isStartingEngine ? 'Starting Engine...' : '⚡ Start Local Backend'}</span>
            </button>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Zap size={20} color={hardware?.is_cuda_available ? '#10b981' : (hardware?.is_mps_available ? '#38bdf8' : '#f59e0b')} />
            <div>
              <div style={{ fontWeight: '600', fontSize: '0.95rem' }}>
                {hardware?.gpu_name || (hardware?.is_mps_available ? 'Apple Silicon Metal (MPS)' : 'Windows CPU / GPU Engine')}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                Type: {hardware?.gpu_type || 'Local Accelerator'} {hardware?.vram_total_gb ? `| VRAM: ${hardware.vram_total_gb} GB` : ''} | OS: {hardware?.os || 'Windows'} ({hardware?.arch || 'x64'})
                {hardware?.detection_source && hardware.detection_source !== 'none' && (
                  <span style={{ marginLeft: '8px', fontSize: '0.68rem', color: '#64748b' }}>
                    via {hardware.detection_source === 'engine' ? 'Local Engine' : hardware.detection_source === 'webgl' ? 'WebGL' : hardware.detection_source === 'tauri' ? 'Tauri' : 'Electron'}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div style={{
            background: hardware?.is_cuda_available || hardware?.is_mps_available ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
            border: `1px solid ${hardware?.is_cuda_available || hardware?.is_mps_available ? '#10b981' : '#f59e0b'}`,
            color: hardware?.is_cuda_available || hardware?.is_mps_available ? '#34d399' : '#fbbf24',
            padding: '4px 10px',
            borderRadius: '20px',
            fontSize: '0.75rem',
            fontWeight: '600'
          }}>
            {hardware?.is_cuda_available ? 'CUDA Hardware Accelerated' : (hardware?.is_mps_available ? 'Metal MPS Accelerated' : 'CPU SIMD Mode')}
          </div>
        </div>

        {/* Hardware Execution Mode Selector */}
        <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '0.8rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sliders size={14} color="#8b5cf6" />
            <span style={{ fontWeight: '600' }}>Inference Execution Mode:</span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => handleSetDeviceMode('auto')}
              style={{
                background: deviceMode === 'auto' ? 'rgba(139, 92, 246, 0.25)' : 'rgba(255, 255, 255, 0.04)',
                border: `1px solid ${deviceMode === 'auto' ? '#8b5cf6' : 'rgba(255, 255, 255, 0.1)'}`,
                color: deviceMode === 'auto' ? '#c084fc' : '#94a3b8',
                padding: '5px 12px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <Zap size={13} />
              <span>Auto (GPU Accelerated)</span>
            </button>
            <button
              onClick={() => handleSetDeviceMode('cpu')}
              style={{
                background: deviceMode === 'cpu' ? 'rgba(56, 189, 248, 0.25)' : 'rgba(255, 255, 255, 0.04)',
                border: `1px solid ${deviceMode === 'cpu' ? '#38bdf8' : 'rgba(255, 255, 255, 0.1)'}`,
                color: deviceMode === 'cpu' ? '#38bdf8' : '#94a3b8',
                padding: '5px 12px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              <Cpu size={13} />
              <span>🖥️ Force CPU Mode (0 GB VRAM)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Download Status Banner (when active) */}
      {downloadState?.status === 'downloading' && (
        <div style={{
          background: 'rgba(139, 92, 246, 0.15)',
          border: '1px solid rgba(139, 92, 246, 0.4)',
          borderRadius: '10px',
          padding: '12px 16px',
          marginBottom: '16px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Download size={16} color="#c084fc" className="spin-icon" />
              <span style={{ fontSize: '0.85rem', fontWeight: '600', color: '#f8fafc' }}>
                Downloading AI Model: {downloadState.model_id || 'Weights'}
              </span>
            </div>
            <button
              onClick={handleCancelDownload}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#ef4444',
                cursor: 'pointer',
                fontSize: '0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <XCircle size={14} />
              <span>Cancel</span>
            </button>
          </div>
          <p style={{ margin: '0 0 8px', fontSize: '0.78rem', color: '#cbd5e1' }}>
            {downloadState.message || 'Connecting to Hugging Face repository...'}
          </p>
          <div style={{ width: '100%', height: '6px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '3px', overflow: 'hidden' }}>
            <div style={{
              width: `${Math.max(8, downloadState.progress_percent || 10)}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #8b5cf6, #3b82f6)',
              transition: 'width 0.4s ease'
            }} />
          </div>
        </div>
      )}

      {/* Model Directory Config Form */}
      <div style={{ marginBottom: '18px' }}>
        <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: '600', color: '#cbd5e1', marginBottom: '8px' }}>
          Local Weights & Checkpoint Folder:
        </label>
        <form onSubmit={handleSaveCustomDir} style={{ display: 'flex', gap: '8px' }}>
          <input 
            type="text" 
            value={customDirInput} 
            onChange={(e) => setCustomDirInput(e.target.value)}
            placeholder="e.g. C:\\Users\\Username\\AppData\\Local\\7rakni\\models"
            style={{
              flex: 1,
              background: 'rgba(15, 23, 42, 0.8)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '8px',
              padding: '10px 14px',
              color: '#f8fafc',
              fontSize: '0.85rem'
            }}
          />
          <button 
            type="submit"
            style={{
              background: '#8b5cf6',
              border: 'none',
              borderRadius: '8px',
              padding: '10px 16px',
              color: '#fff',
              fontWeight: '600',
              cursor: 'pointer',
              fontSize: '0.85rem'
            }}
          >
            Update
          </button>
          <button 
            type="button"
            onClick={handleBrowseFolder}
            title="Browse Folder"
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '8px',
              padding: '10px 14px',
              color: '#cbd5e1',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Folder size={16} />
            <span>Browse</span>
          </button>
          <button 
            type="button"
            onClick={handleOpenExplorer}
            title="Open in Explorer"
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '8px',
              padding: '10px 14px',
              color: '#cbd5e1',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <FolderOpen size={16} />
            <span>Open</span>
          </button>
        </form>
      </div>

      {/* Model Cards Section */}
      <div style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: '700', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={16} color="#8b5cf6" />
            <span>AI Model Library & Checkpoints ({scanResult?.total || 0} Installed)</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Active: <span style={{ color: '#38bdf8', fontWeight: '600' }}>{activeModel}</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px' }}>
          {presets.map((preset) => {
            const isInstalled = preset.is_installed || (scanResult?.models?.text_to_video?.some(m => m.name.toLowerCase().includes(preset.id) || m.path.toLowerCase().includes(preset.folder_name)));
            const isSelected = activeModel === preset.id;
            const isThisDownloading = downloadState?.status === 'downloading' && (downloadState?.model_id === preset.id || downloadState?.model_id === preset.folder_name);

            return (
              <div 
                key={preset.id}
                className="model-card-hover"
                style={{
                  background: isSelected ? 'rgba(139, 92, 246, 0.15)' : 'rgba(30, 41, 59, 0.5)',
                  border: `1px solid ${isSelected ? '#8b5cf6' : isInstalled ? 'rgba(16, 185, 129, 0.4)' : 'rgba(255, 255, 255, 0.08)'}`,
                  borderRadius: '10px',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'all 0.2s'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                    <div style={{ fontWeight: '700', fontSize: '0.92rem', color: '#f8fafc' }}>
                      {preset.name}
                    </div>
                    <span style={{
                      fontSize: '0.68rem',
                      fontWeight: '700',
                      padding: '2px 8px',
                      borderRadius: '12px',
                      background: `${preset.badge_color || '#8b5cf6'}22`,
                      color: preset.badge_color || '#c084fc',
                      border: `1px solid ${preset.badge_color || '#8b5cf6'}66`
                    }}>
                      {preset.badge || 'AI Model'}
                    </span>
                  </div>

                  <p style={{ margin: '0 0 10px', fontSize: '0.75rem', color: '#94a3b8', lineHeight: '1.4' }}>
                    {preset.description}
                  </p>

                  <div style={{ background: 'rgba(15, 23, 42, 0.6)', borderRadius: '6px', padding: '8px', marginBottom: '12px', fontSize: '0.72rem', color: '#cbd5e1' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#64748b' }}>Target Hardware:</span>
                      <span style={{ fontWeight: '600' }}>{preset.device_target}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                      <span style={{ color: '#64748b' }}>Memory Requirement:</span>
                      <span>{preset.vram_required}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Download Size:</span>
                      <span>~{preset.size_gb} GB</span>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {isInstalled ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: '#34d399', fontWeight: '600', flex: 1 }}>
                        <CheckCircle size={15} color="#10b981" />
                        <span>Installed</span>
                      </div>
                      <button
                        onClick={() => handleSelectActiveModel(preset.id)}
                        style={{
                          background: isSelected ? '#10b981' : 'rgba(255, 255, 255, 0.08)',
                          border: `1px solid ${isSelected ? '#10b981' : 'rgba(255, 255, 255, 0.2)'}`,
                          color: '#fff',
                          padding: '6px 14px',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: '600',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                      >
                        {isSelected ? <Check size={13} /> : <Play size={12} />}
                        <span>{isSelected ? 'Active Model' : 'Set as Active'}</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => handleDownloadModel(preset)}
                        disabled={downloadState.status === 'downloading'}
                        style={{
                          flex: 1,
                          background: isThisDownloading ? 'rgba(139, 92, 246, 0.3)' : 'linear-gradient(135deg, #8b5cf6, #3b82f6)',
                          border: 'none',
                          color: '#fff',
                          padding: '8px 12px',
                          borderRadius: '6px',
                          fontSize: '0.78rem',
                          fontWeight: '600',
                          cursor: downloadState.status === 'downloading' ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <Download size={14} className={isThisDownloading ? 'spin-icon' : ''} />
                        <span>{isThisDownloading ? 'Downloading...' : `Download (~${preset.size_gb} GB)`}</span>
                      </button>
                      <a
                        href={preset.hf_url}
                        target="_blank"
                        rel="noreferrer"
                        title="View on Hugging Face"
                        style={{
                          background: 'rgba(255, 255, 255, 0.06)',
                          border: '1px solid rgba(255, 255, 255, 0.12)',
                          color: '#94a3b8',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <ExternalLink size={14} />
                      </a>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Step-by-Step Manual Download & Folder Linking Walkthrough */}
      {showWalkthrough && (
        <div style={{
          background: 'rgba(15, 23, 42, 0.9)',
          border: '1px solid rgba(139, 92, 246, 0.4)',
          borderRadius: '12px',
          padding: '16px',
          marginTop: '16px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <Terminal size={18} color="#8b5cf6" />
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '700' }}>
              Step-by-Step Model Download & Linking Guide
            </h4>
          </div>
          <p style={{ margin: '0 0 14px', fontSize: '0.8rem', color: '#94a3b8' }}>
            You can download models automatically with the 1-Click buttons above, or download them manually via terminal/browser and link them to 7rakni:
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* Step 1: Option for CPU text-to-video-ms-1.7b */}
            <div style={{ background: 'rgba(30, 41, 59, 0.5)', borderRadius: '8px', padding: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: '700', color: '#38bdf8' }}>
                  Option 1: ModelScope text-to-video-ms-1.7b (Runs on CPU / Low VRAM)
                </span>
                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Multi-frame Video on CPU</span>
              </div>
              <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#cbd5e1' }}>
                Open PowerShell or Command Prompt and run:
              </p>
              <div style={{
                background: '#090d16',
                borderRadius: '6px',
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontFamily: 'Consolas, monospace',
                fontSize: '0.75rem',
                color: '#e2e8f0'
              }}>
                <span style={{ overflowX: 'auto', whiteSpace: 'nowrap' }}>
                  {`huggingface-cli download damo-vilab/text-to-video-ms-1.7b --local-dir "${modelDir}\\text-to-video-ms-1.7b"`}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(`huggingface-cli download damo-vilab/text-to-video-ms-1.7b --local-dir "${modelDir}\\text-to-video-ms-1.7b"`, 'cmd1')}
                  style={{ background: 'transparent', border: 'none', color: copiedKey === 'cmd1' ? '#10b981' : '#94a3b8', cursor: 'pointer', marginLeft: '8px' }}
                >
                  {copiedKey === 'cmd1' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            {/* Step 2: Option for LTX-Video */}
            <div style={{ background: 'rgba(30, 41, 59, 0.5)', borderRadius: '8px', padding: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: '700', color: '#c084fc' }}>
                  Option 2: Lightricks LTX-Video (High-End GPU 12GB+)
                </span>
                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Modern DiT Transformer</span>
              </div>
              <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#cbd5e1' }}>
                Download LTX-Video weights into your models folder:
              </p>
              <div style={{
                background: '#090d16',
                borderRadius: '6px',
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontFamily: 'Consolas, monospace',
                fontSize: '0.75rem',
                color: '#e2e8f0'
              }}>
                <span style={{ overflowX: 'auto', whiteSpace: 'nowrap' }}>
                  {`huggingface-cli download Lightricks/LTX-Video --local-dir "${modelDir}\\ltx-video"`}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(`huggingface-cli download Lightricks/LTX-Video --local-dir "${modelDir}\\ltx-video"`, 'cmd2')}
                  style={{ background: 'transparent', border: 'none', color: copiedKey === 'cmd2' ? '#10b981' : '#94a3b8', cursor: 'pointer', marginLeft: '8px' }}
                >
                  {copiedKey === 'cmd2' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            {/* Step 3: Option for CogVideoX */}
            <div style={{ background: 'rgba(30, 41, 59, 0.5)', borderRadius: '8px', padding: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: '700', color: '#34d399' }}>
                  Option 3: THUDM CogVideoX-2B (Modern GPU 8GB - 12GB)
                </span>
                <span style={{ fontSize: '0.7rem', color: '#64748b' }}>Cinematic Temporal Quality</span>
              </div>
              <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#cbd5e1' }}>
                Download CogVideoX-2B weights into your models folder:
              </p>
              <div style={{
                background: '#090d16',
                borderRadius: '6px',
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontFamily: 'Consolas, monospace',
                fontSize: '0.75rem',
                color: '#e2e8f0'
              }}>
                <span style={{ overflowX: 'auto', whiteSpace: 'nowrap' }}>
                  {`huggingface-cli download THUDM/CogVideoX-2b --local-dir "${modelDir}\\cogvideox-2b"`}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(`huggingface-cli download THUDM/CogVideoX-2b --local-dir "${modelDir}\\cogvideox-2b"`, 'cmd3')}
                  style={{ background: 'transparent', border: 'none', color: copiedKey === 'cmd3' ? '#10b981' : '#94a3b8', cursor: 'pointer', marginLeft: '8px' }}
                >
                  {copiedKey === 'cmd3' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            {/* Step 4: Linking existing folder or external drive */}
            <div style={{ background: 'rgba(30, 41, 59, 0.5)', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontWeight: '700', fontSize: '0.82rem', color: '#f59e0b', marginBottom: '6px' }}>
                Option 4: Linking an External Drive or Existing Directory
              </div>
              <p style={{ margin: '0', fontSize: '0.75rem', color: '#cbd5e1', lineHeight: '1.4' }}>
                If you already have models on another hard drive (e.g. <code>D:\AI_Models</code> or a ComfyUI models folder), click <strong>Browse</strong> or paste the folder path into the input box above, then click <strong>Update</strong>. 7rakni will instantly scan and mount all checkpoints found in that location.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
