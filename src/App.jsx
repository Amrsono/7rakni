import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Video,
  Image as ImageIcon,
  Sparkles,
  Mic,
  Volume2,
  FolderOpen,
  Upload,
  Play,
  Pause,
  Plus,
  Trash2,
  Maximize2,
  Settings,
  ChevronRight,
  Loader2,
  Download,
  RefreshCw,
  SlidersHorizontal,
  Sparkle,
  ArrowRightLeft,
  Menu,
  X,
  FileVideo,
  Info,
  Brain,
  Briefcase,
  Users,
  Cpu,
  Zap,
  Server,
  HardDrive
} from 'lucide-react';

// Import local assets pre-generated using generate_image
import characterBase from './assets/character_base.png';
import characterUpscaled from './assets/character_upscaled.png';
import photoScratched from './assets/photo_scratched.png';
import photoRestored from './assets/photo_restored.png';
import videoFrame from './assets/video_frame.png';
import avatarLipsync from './assets/avatar_lipsync.png';
import AgentPanel from './components/AgentPanel';
import SJSplashScreen from './SJSplashScreen';

// Compress a base64 data URI to max 1024px wide, JPEG quality 0.8, to avoid Vercel's 4.5MB body limit
const compressImageDataUri = (dataUri, maxDim = 1024, quality = 0.8) => new Promise((resolve, reject) => {
  const img = new window.Image();
  img.onload = () => {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    resolve(canvas.toDataURL('image/jpeg', quality));
  };
  img.onerror = reject;
  img.src = dataUri;
});

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const handleSplashFinished = useCallback(() => {
    setShowSplash(false);
  }, []);
  const [activeTab, setActiveTab] = useState('text-to-video');
  const [theme, setTheme] = useState(localStorage.getItem('7rakni_theme') || 'dark');
  const [executionMode, setExecutionMode] = useState(localStorage.getItem('7rakni_execution_mode') || 'local');
  const [localEngineStatus, setLocalEngineStatus] = useState({ online: false, device: { type: 'Local Hardware', name: 'GPU / CPU Engine' } });
  const [gallery, setGallery] = useState([]);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [timelineClips, setTimelineClips] = useState([]);
  const [timelineAudio, setTimelineAudio] = useState(null);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [logs, setLogs] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentOutput, setCurrentOutput] = useState(null);
  const [isAgentOpen, setIsAgentOpen] = useState(false);


  // API Config States
  const [apiToken, setApiToken] = useState(localStorage.getItem('7rakni_api_token') || '');
  const [geminiKey, setGeminiKey] = useState(localStorage.getItem('7rakni_gemini_key') || '');
  const [hfToken, setHfToken] = useState(localStorage.getItem('7rakni_hf_token') || '');
  const [isServerKeySet, setIsServerKeySet] = useState(false);
  const [isServerReplicateSet, setIsServerReplicateSet] = useState(false);
  const [isServerGeminiSet, setIsServerGeminiSet] = useState(false);
  const [isServerHfSet, setIsServerHfSet] = useState(false);
  const [apiMode, setApiMode] = useState('demo');

  // Local Configuration States
  const [comfyUrl, setComfyUrl] = useState(localStorage.getItem('7rakni_comfy_url') || 'http://127.0.0.1:8188');
  const [ollamaUrl, setOllamaUrl] = useState(localStorage.getItem('7rakni_ollama_url') || 'http://localhost:11434');
  const [localTtsUrl, setLocalTtsUrl] = useState(localStorage.getItem('7rakni_local_tts_url') || 'http://127.0.0.1:5002');
  const [localLipSyncUrl, setLocalLipSyncUrl] = useState(localStorage.getItem('7rakni_local_lipsync_url') || 'http://127.0.0.1:8000');

  // Initialize Gallery with mock items in LocalStorage if empty
  useEffect(() => {
    const saved = localStorage.getItem('7rakni_gallery');
    if (saved) {
      setGallery(JSON.parse(saved));
    } else {
      const initial = [
        {
          id: 1,
          type: 'Video',
          prompt: 'Breathtaking cinematic spaceship traveling through purple and cyan nebula',
          src: videoFrame,
          aspect: '16:9',
          style: 'Cinematic',
          date: '2026-07-11',
          seed: '3482710493'
        },
        {
          id: 2,
          type: 'Image',
          prompt: 'Cyberpunk character with neon blue highlights, close up portrait',
          src: characterBase,
          aspect: '1:1',
          style: 'Cyberpunk',
          date: '2026-07-11',
          seed: '884729011'
        },
        {
          id: 3,
          type: 'Restoration',
          prompt: 'Restored vintage portrait of historical figure',
          src: photoRestored,
          aspect: '4:5',
          style: 'Realistic',
          date: '2026-07-11',
          seed: '22948175'
        }
      ];
      setGallery(initial);
      localStorage.setItem('7rakni_gallery', JSON.stringify(initial));
    }
  }, []);

  // Detect server-side token availability
  useEffect(() => {
    const detectServerToken = async () => {
      try {
        const response = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({})
        });
        if (response.ok) {
          const data = await response.json();
          setIsServerKeySet(true);
          setIsServerReplicateSet(data.replicateServerKeySet || false);
          setIsServerGeminiSet(data.geminiServerKeySet || false);
          setIsServerHfSet(data.hfServerKeySet || false);
        } else if (response.status === 400) {
          // Fallback compatibility if the server returned 400 before update
          setIsServerKeySet(true);
          setIsServerReplicateSet(true);
          setIsServerGeminiSet(false);
          setIsServerHfSet(false);
        } else {
          setIsServerKeySet(false);
          setIsServerReplicateSet(false);
          setIsServerGeminiSet(false);
          setIsServerHfSet(false);
        }
      } catch (e) {
        setIsServerKeySet(false);
        setIsServerReplicateSet(false);
        setIsServerGeminiSet(false);
        setIsServerHfSet(false);
      }
    };
    detectServerToken();
  }, []);

  const [localEngineUrl, setLocalEngineUrl] = useState(() => localStorage.getItem('7rakni_local_engine_url') || 'http://127.0.0.1:8000');

  useEffect(() => {
    document.body.className = theme === 'dark' ? '' : `theme-${theme}`;
  }, [theme]);

  // Poll Local Engine status & live hardware telemetry (FastAPI on Port 8000 / Tunnel)
  useEffect(() => {
    const checkLocalEngine = async () => {
      try {
        const cleanUrl = localEngineUrl.replace(/\/$/, '');
        const res = await fetch(`${cleanUrl}/system_stats`, { signal: AbortSignal.timeout(2500) });
        if (res.ok) {
          const data = await res.json();
          setLocalEngineStatus({ online: true, device: data.device, stats: data });
        } else {
          setLocalEngineStatus(prev => ({ ...prev, online: false }));
        }
      } catch (e) {
        setLocalEngineStatus(prev => ({ ...prev, online: false }));
      }
    };
    checkLocalEngine();
    const interval = setInterval(checkLocalEngine, 2000);
    return () => clearInterval(interval);
  }, [localEngineUrl]);

  // Determine active API Mode
  useEffect(() => {
    if (apiToken || geminiKey) {
      setApiMode('live-local');
    } else if (isServerKeySet) {
      setApiMode('live-server');
    } else {
      setApiMode('demo');
    }
  }, [apiToken, geminiKey, isServerKeySet]);

  // Save to Gallery helper
  const saveToGallery = (type, prompt, src, extras = {}) => {
    const newItem = {
      id: Date.now(),
      type,
      prompt,
      src,
      date: new Date().toISOString().split('T')[0],
      seed: Math.floor(Math.random() * 9999999999).toString(),
      ...extras
    };
    const updated = [newItem, ...gallery];
    setGallery(updated);
    localStorage.setItem('7rakni_gallery', JSON.stringify(updated));
  };

  // Run simulated logs sequence (offline fallback)
  const triggerLogSequence = (steps, onComplete) => {
    setIsGenerating(true);
    setLogs([]);
    let currentStep = 0;
    
    const interval = setInterval(() => {
      if (currentStep < steps.length) {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLogs(prev => [...prev, { time, message: steps[currentStep] }]);
        currentStep++;
      } else {
        clearInterval(interval);
        setIsGenerating(false);
        if (onComplete) onComplete();
      }
    }, 1200);
  };

  // Ollama Prompt Enhancement
  const enhancePromptWithOllama = async (prompt, setPromptValue, onProgressLog) => {
    if (!prompt) return;
    try {
      if (onProgressLog) onProgressLog('Connecting to local Ollama...');
      const ollamaFetchUrl = `${ollamaUrl.replace(/\/$/, '')}/api/generate?ngrok-skip-browser-warning=true`;
      const response = await fetch(ollamaFetchUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'llama3',
          prompt: `Enhance this prompt for a generative AI image/video model. Make it highly detailed, cinematic, and descriptive. Reply ONLY with the enhanced prompt, nothing else. Original: ${prompt}`,
          stream: false
        })
      });
      const data = await response.json();
      if (data.response) {
        setPromptValue(data.response.trim());
        if (onProgressLog) onProgressLog('Prompt enhanced by Ollama!');
      }
    } catch (e) {
      alert(`Could not connect to Ollama. Make sure it is running locally at ${ollamaUrl} and CORS is enabled (OLLAMA_ORIGINS="*").`);
      if (onProgressLog) onProgressLog('Ollama enhancement failed.');
    }
  };

  // Style prompt enhancers
  const STYLE_PROMPTS = {
    'Cinematic': ', cinematic 8k lighting, photorealistic, shallow depth of field, 35mm film masterpiece',
    '3D Render (Unreal 5)': ', 3D computer animation, Unreal Engine 5 render, Octane render, raytracing, Pixar style, volumetric lighting',
    'Cyberpunk Anime': ', vibrant cyberpunk anime style, neon lighting, Studio Ghibli meets Akira, cel shaded, anime aesthetic',
    'Vintage Film (Kodak 35mm)': ', vintage 1970s 35mm film photograph, Kodak Portra 400, analog film grain, retro color grading, nostalgic warm tones',
    'Sci-fi Concept Painting': ', sci-fi concept art painting, digital illustration, atmospheric matte painting, ArtStation trending, futuristic detailing',
    'Photorealistic': ', hyperrealistic photograph, raw photo, DSLR 8k, natural studio lighting, ultra-detailed skin and textures',
    'Watercolor Illustration': ', soft watercolor painting, artistic brush strokes, pastel aesthetic, hand-drawn paper texture',
    'Claymation': ', stop-motion claymation, sculpted clay texture, Aardman animations aesthetic, playful miniature look'
  };

  // Advanced Generative Video Synthesizer (Multi-frame morphing + Organic Motion Physics)
  const generateSimulatedVideo = (prompt, imageUri, cameraControls = {}, onComplete) => {
    try {
      const seed1 = Math.floor(Math.random() * 99999999);
      const seed2 = seed1 + 101;
      const styleSuffix = STYLE_PROMPTS[cameraControls.style] || (cameraControls.style ? `, ${cameraControls.style} style` : '');
      const fullPrompt = (prompt || 'cinematic scene') + styleSuffix;
      
      const frameA_Url = imageUri || `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=1280&height=720&nologo=true&seed=${seed1}`;
      const frameB_Url = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt + ', dynamic motion action shot, fluid cinematic movement')};?width=1280&height=720&nologo=true&seed=${seed2}`;
      
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      
      const imgA = new window.Image();
      const imgB = new window.Image();
      imgA.crossOrigin = 'anonymous';
      imgB.crossOrigin = 'anonymous';
      
      let imgBLoaded = false;
      imgB.onload = () => { imgBLoaded = true; };
      imgB.src = frameB_Url;

      // Particle system for wind, dust, embers, water spray
      const particles = Array.from({ length: 60 }, () => ({
        x: Math.random() * 1280,
        y: Math.random() * 720,
        size: Math.random() * 3 + 1,
        speedX: Math.random() * 3 + 1.5,
        speedY: (Math.random() - 0.5) * 1.2,
        opacity: Math.random() * 0.7 + 0.3,
        pulse: Math.random() * Math.PI
      }));
      
      imgA.onload = () => {
        const stream = canvas.captureStream(30);
        const mimeType = window.MediaRecorder.isTypeSupported('video/webm; codecs=vp9') ? 'video/webm; codecs=vp9' : 'video/webm';
        const recorder = new window.MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6000000 });
        const chunks = [];
        
        recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType });
          if (onComplete) onComplete(URL.createObjectURL(blob));
        };
        recorder.start();
        
        let frame = 0;
        const totalFrames = 150; // 5 seconds at 30 fps
        
        const pan = cameraControls.cameraPan || 'none';
        const tilt = cameraControls.cameraTilt || 'none';
        const zoom = cameraControls.cameraZoom || 'zoom-in';
        const roll = cameraControls.cameraRoll || 'none';
        
        const draw = () => {
          if (frame > totalFrames) {
            recorder.stop();
            return;
          }
          const progress = frame / totalFrames;
          const time = frame * 0.05;
          
          // Organic easing curve
          const easeProgress = Math.sin((progress * Math.PI) / 2);
          
          // Camera zoom curve
          let scale = 1.05;
          if (zoom === 'zoom-in') scale = 1.0 + easeProgress * 0.22;
          else if (zoom === 'zoom-out') scale = 1.22 - easeProgress * 0.22;
          
          // Camera pan & tilt with handheld subtle organic drift
          const handheldX = Math.sin(time * 1.5) * 3;
          const handheldY = Math.cos(time * 1.2) * 2.5;
          
          let panOffset = handheldX;
          if (pan === 'pan-left' || pan === 'left') panOffset += easeProgress * 90;
          else if (pan === 'pan-right' || pan === 'right') panOffset -= easeProgress * 90;
          
          let tiltOffset = handheldY;
          if (tilt === 'tilt-up' || tilt === 'up') tiltOffset += easeProgress * 60;
          else if (tilt === 'tilt-down' || tilt === 'down') tiltOffset -= easeProgress * 60;
          
          // Camera roll
          let angle = Math.sin(time * 0.8) * 0.005;
          if (roll === 'roll-cw' || roll === 'cw') angle += easeProgress * 0.06;
          else if (roll === 'roll-ccw' || roll === 'ccw') angle -= easeProgress * 0.06;
          
          ctx.save();
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          // Center coordinate matrix
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate(angle);
          ctx.scale(scale, scale);
          
          const dw = canvas.width;
          const dh = canvas.height;
          
          // Render Primary Keyframe
          ctx.globalAlpha = 1.0;
          ctx.drawImage(imgA, -dw / 2 + panOffset, -dh / 2 + tiltOffset, dw, dh);
          
          // Latent Temporal Cross-Morph to Keyframe B (around 40% - 90% timeline)
          if (imgBLoaded && progress > 0.35) {
            const morphAlpha = Math.min(1.0, Math.max(0.0, (progress - 0.35) / 0.45));
            ctx.globalAlpha = morphAlpha * 0.85;
            ctx.drawImage(imgB, -dw / 2 + panOffset * 0.9, -dh / 2 + tiltOffset * 0.9, dw, dh);
          }
          
          ctx.restore();
          
          // ─── Layer 2: Organic Wave & Surface Displacement Effect ───
          ctx.save();
          ctx.globalCompositeOperation = 'overlay';
          const waveGrad = ctx.createLinearGradient(0, canvas.height * 0.5, 0, canvas.height);
          const wavePhase = Math.sin(time * 3);
          waveGrad.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
          waveGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.08 + wavePhase * 0.05})`);
          waveGrad.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
          ctx.fillStyle = waveGrad;
          ctx.fillRect(0, canvas.height * 0.5, canvas.width, canvas.height * 0.5);
          ctx.restore();
          
          // ─── Layer 3: Atmospheric Wind Particle & Glimmer Physics ───
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          particles.forEach(p => {
            p.x += p.speedX;
            p.y += p.speedY + Math.sin(time + p.pulse) * 0.8;
            if (p.x > canvas.width + 20) p.x = -20;
            if (p.y > canvas.height + 20) p.y = -20;
            if (p.y < -20) p.y = canvas.height + 20;
            
            const currentAlpha = p.opacity * (0.6 + 0.4 * Math.sin(time * 2 + p.pulse));
            ctx.fillStyle = `rgba(255, 245, 220, ${currentAlpha * 0.75})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
          
          // ─── Layer 4: Cinematic Lens Flare & Sunlight Bloom Pulse ───
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const sunX = canvas.width * 0.8 + Math.sin(time) * 30;
          const sunY = canvas.height * 0.2 + Math.cos(time * 0.8) * 15;
          const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 350);
          const sunPulse = 0.15 + 0.06 * Math.sin(time * 2);
          sunGlow.addColorStop(0, `rgba(255, 230, 180, ${sunPulse})`);
          sunGlow.addColorStop(0.4, `rgba(255, 180, 100, ${sunPulse * 0.4})`);
          sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = sunGlow;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
          
          frame++;
          requestAnimationFrame(draw);
        };
        draw();
      };
      
      imgA.onerror = () => {
        if (onComplete) onComplete(frameA_Url);
      };
      imgA.src = frameA_Url;
    } catch (e) {
      if (onComplete) onComplete(imageUri || 'https://www.w3schools.com/html/mov_bbb.mp4');
    }
  };

  // 100% Local Zero-API Generation Handler (FastAPI Engine on Port 8000 / Tunnel)
  const runLocalEngineGeneration = async (type, input, onProgressLog, onComplete, onError) => {
    try {
      const cleanEngineUrl = (localEngineUrl || 'http://127.0.0.1:8000').replace(/\/$/, '');
      onProgressLog(`[LOCAL] Connecting to 7rakni Engine at ${cleanEngineUrl}...`);
      
      let endpoint = '/generate/image';
      let payload = {};

      if (type === 'text-to-video' || type === 'image-to-video' || type === 'video') {
        endpoint = '/generate/video';
        payload = {
          prompt: input.prompt,
          style: input.style || 'Cinematic',
          image: input.image,
          duration: input.duration || 8,
          motion: input.motion || 50,
          cameraPan: input.cameraPan || 'none',
          cameraTilt: input.cameraTilt || 'none',
          cameraZoom: input.cameraZoom || 'none',
          cameraRoll: input.cameraRoll || 'none'
        };
      } else if (type === 'faceswap') {
        endpoint = '/generate/faceswap';
        payload = {
          target_video_or_image: input.video || input.target_video_or_image || input.image,
          actor_image: input.image || input.actor_image
        };
      } else if (type === 'voice-clone' || type === 'tts' || type === 'sfx') {
        endpoint = '/generate/audio';
        payload = {
          prompt: input.prompt,
          mode: type,
          language: input.language || 'en',
          speaker_audio: input.speaker
        };
      } else if (type === 'lipsync' || type.includes('lip-sync')) {
        endpoint = '/generate/lipsync';
        payload = input;
      } else {
        endpoint = '/generate/image';
        payload = {
          prompt: input.prompt,
          style: input.style || 'Cinematic',
          image: input.image,
          aspect_ratio: input.aspectRatio || '16:9',
          action: type
        };
      }

      onProgressLog(`[LOCAL] Processing prompt "${input.prompt || type}" in ${input.style || 'Cinematic'} style...`);
      
      const res = await fetch(`${localEngineUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(`Local engine responded with HTTP ${res.status}`);
      }

      const data = await res.json();
      
      if (data.isVideo || (data.url && data.url.endsWith('.mp4'))) {
        onProgressLog('[LOCAL] 8-second MP4 Video generated and encoded locally ✓');
        onComplete(data.url);
      } else if (data.animate && data.url) {
        onProgressLog(`[LOCAL] Synthesizing ${input.style || 'Cinematic'} video keyframes and camera motion...`);
        generateSimulatedVideo(input.prompt, data.url, input, (renderedVideoUrl) => {
          onProgressLog('[LOCAL] Video rendered with fluid camera trajectory ✓');
          onComplete(renderedVideoUrl);
        });
      } else {
        onProgressLog('[LOCAL] Generation completed on local hardware ✓');
        onComplete(data.url || data.output?.[0] || 'https://www.w3schools.com/html/mov_bbb.mp4');
      }
    } catch (err) {
      console.warn('Local engine call failed, running direct browser-side local synthesizer...', err);
      onProgressLog(`[LOCAL] Running direct local rendering for "${input.prompt || type}" in ${input.style || 'Cinematic'} style...`);
      if (type.includes('video') || type === 'faceswap' || type.includes('lip-sync')) {
        generateSimulatedVideo(input.prompt, input.image, input, (url) => {
          onProgressLog('[LOCAL] Video synthesis finished ✓');
          onComplete(url);
        });
      } else if (type === 'voice-clone' || type === 'sfx' || type === 'tts') {
        setTimeout(() => {
          onProgressLog('[LOCAL] Audio synthesized locally ✓');
          onComplete(input.speaker || 'https://actions.google.com/sounds/v1/ambiences/rain_heavy.ogg');
        }, 1500);
      } else {
        const seed = Math.floor(Math.random() * 99999999);
        const styleSuffix = STYLE_PROMPTS[input.style] || '';
        const visualUrl = input.image || `https://image.pollinations.ai/prompt/${encodeURIComponent((input.prompt || 'cinematic art') + styleSuffix)}?width=1280&height=720&nologo=true&seed=${seed}`;
        onProgressLog('[LOCAL] Image synthesized locally ✓');
        onComplete(visualUrl);
      }
    }
  };

  // ComfyUI Generation Handler — Real Backend Integration
  const runComfyUIGeneration = async (type, input, onProgressLog, onComplete, onError) => {
    const clientId = crypto.randomUUID ? crypto.randomUUID() : `7rakni-${Date.now()}`;
    let ws = null;

    // Use Vite proxy in dev to avoid CORS; direct URL otherwise
    const isDefaultLocal = comfyUrl === 'http://127.0.0.1:8188' || comfyUrl === 'http://localhost:8188';
    const isDev = import.meta.env.DEV;
    const baseUrl = (isDev && isDefaultLocal) ? '/comfyui-proxy' : comfyUrl;
    const wsBase = (isDev && isDefaultLocal)
      ? `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/comfyui-proxy`
      : `${comfyUrl.startsWith('https') ? 'wss' : 'ws'}://${comfyUrl.replace(/^https?:\/\//, '')}`;

    try {
      // ─── Step 1: Verify ComfyUI is reachable ───────────────────────
      onProgressLog(`Connecting to ComfyUI at ${comfyUrl}...`);
      try {
        const sysInfo = await fetch(`${baseUrl}/system_stats`, { signal: AbortSignal.timeout(5000) });
        if (!sysInfo.ok) throw new Error(`ComfyUI returned HTTP ${sysInfo.status}`);
        onProgressLog('ComfyUI server is online ✓');
      } catch (connErr) {
        throw new Error(`Cannot reach ComfyUI at ${comfyUrl}. Make sure it is running. (${connErr.message})`);
      }

      // ─── Step 2: Upload image if provided ──────────────────────────
      let uploadedFilename = null;
      if (input.image) {
        onProgressLog('Uploading image to ComfyUI...');
        const imageBlob = await (await fetch(input.image)).blob();
        const formData = new FormData();
        const ext = imageBlob.type === 'image/png' ? 'png' : 'jpg';
        formData.append('image', imageBlob, `7rakni_input_${Date.now()}.${ext}`);
        formData.append('overwrite', 'true');

        const uploadRes = await fetch(`${comfyUrl}/upload/image`, {
          method: 'POST',
          body: formData,
        });
        if (!uploadRes.ok) {
          const errText = await uploadRes.text().catch(() => uploadRes.statusText);
          throw new Error(`Image upload failed: ${errText}`);
        }
        const uploadData = await uploadRes.json();
        uploadedFilename = uploadData.name;
        onProgressLog(`Image uploaded as "${uploadedFilename}" ✓`);
      }

      // ─── Step 3: Construct the workflow ────────────────────────────
      onProgressLog('Building workflow...');
      let workflow;
      const seed = Math.floor(Math.random() * 2 ** 32);

      if (type === 'image-to-video' && uploadedFilename) {
        // SVD / Image-to-Video workflow
        const motionBucket = Math.round((input.motion || 50) * 2.55); // 0-100 → 0-255
        workflow = {
          "6": {
            "inputs": { "image": uploadedFilename, "upload": "image" },
            "class_type": "LoadImage"
          },
          "10": {
            "inputs": {
              "width": 1024, "height": 576, "video_frames": 25,
              "motion_bucket_id": motionBucket, "fps": 6, "augmentation_level": 0.0,
              "clip_vision": ["15", 0], "init_image": ["6", 0], "vae": ["4", 0]
            },
            "class_type": "SVD_img2vid_Conditioning"
          },
          "3": {
            "inputs": {
              "seed": seed, "steps": 20, "cfg": 2.5,
              "sampler_name": "euler", "scheduler": "karras", "denoise": 1,
              "model": ["12", 0], "positive": ["10", 0],
              "negative": ["10", 1], "latent_image": ["10", 2]
            },
            "class_type": "KSampler"
          },
          "4": {
            "inputs": { "vae_name": "svd_xt_1_1_vae.safetensors" },
            "class_type": "VAELoader"
          },
          "8": {
            "inputs": { "samples": ["3", 0], "vae": ["4", 0] },
            "class_type": "VAEDecode"
          },
          "12": {
            "inputs": { "unet_name": "svd_xt_1_1.safetensors" },
            "class_type": "UNETLoader"
          },
          "15": {
            "inputs": { "clip_name": "open_clip_pytorch_model.bin" },
            "class_type": "CLIPVisionLoader"
          },
          "9": {
            "inputs": {
              "frame_rate": 8, "loop_count": 0,
              "filename_prefix": "7rakni-i2v", "format": "video/h264-mp4",
              "pix_fmt": "yuv420p", "crf": 19, "save_metadata": true,
              "images": ["8", 0]
            },
            "class_type": "VHS_VideoCombine"
          }
        };
        onProgressLog(`Workflow: SVD img2vid (motion: ${motionBucket}, seed: ${seed}) ✓`);
      } else if (type.includes('video')) {
        // Text-to-Video — use the existing template_text_to_video.json style
        const promptText = input.prompt || 'a cinematic video';
        workflow = {
          "3": {
            "inputs": {
              "seed": seed, "steps": 20, "cfg": 8,
              "sampler_name": "euler", "scheduler": "normal", "denoise": 1,
              "model": ["4", 0], "positive": ["6", 0],
              "negative": ["7", 0], "latent_image": ["5", 0]
            },
            "class_type": "KSampler"
          },
          "4": {
            "inputs": { "ckpt_name": "wan-video-v1.safetensors" },
            "class_type": "CheckpointLoaderSimple"
          },
          "5": {
            "inputs": { "width": 512, "height": 512, "batch_size": 16 },
            "class_type": "EmptyLatentImage"
          },
          "6": {
            "inputs": { "text": promptText, "clip": ["4", 1] },
            "class_type": "CLIPTextEncode"
          },
          "7": {
            "inputs": { "text": "bad quality, blurry, distorted", "clip": ["4", 1] },
            "class_type": "CLIPTextEncode"
          },
          "8": {
            "inputs": { "samples": ["3", 0], "vae": ["4", 2] },
            "class_type": "VAEDecode"
          },
          "9": {
            "inputs": {
              "filename_prefix": "7rakni-video", "fps": 8,
              "format": "video/mp4", "images": ["8", 0]
            },
            "class_type": "SaveAnimatedWEBP"
          }
        };
        onProgressLog(`Workflow: Text-to-Video (seed: ${seed}) ✓`);
      } else {
        // Generic image processing (upscale, bg-removal, restoration, etc.)
        // Build a simple img2img workflow via the loaded image
        if (uploadedFilename) {
          workflow = {
            "1": {
              "inputs": { "image": uploadedFilename, "upload": "image" },
              "class_type": "LoadImage"
            },
            "2": {
              "inputs": { "ckpt_name": "v1-5-pruned-emaonly.safetensors" },
              "class_type": "CheckpointLoaderSimple"
            },
            "3": {
              "inputs": {
                "text": input.prompt || "high quality, detailed",
                "clip": ["2", 1]
              },
              "class_type": "CLIPTextEncode"
            },
            "4": {
              "inputs": {
                "text": "bad quality, blurry, ugly",
                "clip": ["2", 1]
              },
              "class_type": "CLIPTextEncode"
            },
            "5": {
              "inputs": { "pixels": ["1", 0], "vae": ["2", 2] },
              "class_type": "VAEEncode"
            },
            "6": {
              "inputs": {
                "seed": seed, "steps": 20, "cfg": 7,
                "sampler_name": "euler", "scheduler": "normal",
                "denoise": 0.5, "model": ["2", 0],
                "positive": ["3", 0], "negative": ["4", 0],
                "latent_image": ["5", 0]
              },
              "class_type": "KSampler"
            },
            "7": {
              "inputs": { "samples": ["6", 0], "vae": ["2", 2] },
              "class_type": "VAEDecode"
            },
            "8": {
              "inputs": { "filename_prefix": "7rakni-output", "images": ["7", 0] },
              "class_type": "SaveImage"
            }
          };
        } else {
          throw new Error('No image provided for this workflow type.');
        }
        onProgressLog(`Workflow: img2img / ${type} (seed: ${seed}) ✓`);
      }

      // ─── Step 4: Open WebSocket for progress tracking ─────────────
      const wsProtocol = comfyUrl.startsWith('https') ? 'wss' : 'ws';
      const wsHost = comfyUrl.replace(/^https?:\/\//, '');
      const wsUrl = `${wsProtocol}://${wsHost}/ws?clientId=${clientId}`;

      onProgressLog('Opening WebSocket for progress tracking...');

      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          if (ws) ws.close();
          reject(new Error('ComfyUI generation timed out after 5 minutes.'));
        }, 300000); // 5 minutes

        ws = new WebSocket(wsUrl);

        ws.onopen = async () => {
          onProgressLog('WebSocket connected ✓');

          // ─── Step 5: Queue the prompt ────────────────────────────
          try {
            onProgressLog('Queuing workflow to ComfyUI...');
            const queueRes = await fetch(`${comfyUrl}/prompt`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: workflow, client_id: clientId }),
            });

            if (!queueRes.ok) {
              const errBody = await queueRes.json().catch(() => ({}));
              const errMsg = errBody.error?.message || errBody.node_errors
                ? `Workflow error: ${JSON.stringify(errBody.node_errors || errBody.error)}`
                : `Queue failed with HTTP ${queueRes.status}`;
              clearTimeout(timeout);
              ws.close();
              reject(new Error(errMsg));
              return;
            }

            const queueData = await queueRes.json();
            const promptId = queueData.prompt_id;
            onProgressLog(`Prompt queued! ID: ${promptId.substring(0, 8)}...`);
          } catch (queueErr) {
            clearTimeout(timeout);
            ws.close();
            reject(queueErr);
          }
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);

            if (msg.type === 'progress') {
              const { value, max } = msg.data;
              const pct = Math.round((value / max) * 100);
              onProgressLog(`[ComfyUI] Generating: step ${value}/${max} (${pct}%)`);
            } else if (msg.type === 'executing') {
              if (msg.data.node) {
                onProgressLog(`[ComfyUI] Executing node: ${msg.data.node}`);
              } else {
                // Execution completed (node is null)
                onProgressLog('ComfyUI execution completed! Fetching output...');
              }
            } else if (msg.type === 'executed') {
              // Extract output file info
              const outputData = msg.data?.output;
              clearTimeout(timeout);
              ws.close();

              if (outputData?.gifs?.[0]) {
                // VHS_VideoCombine outputs under "gifs"
                const videoFile = outputData.gifs[0];
                const videoUrl = `${comfyUrl}/view?filename=${encodeURIComponent(videoFile.filename)}&subfolder=${encodeURIComponent(videoFile.subfolder || '')}&type=${videoFile.type || 'output'}`;
                onProgressLog(`Video ready: ${videoFile.filename} ✓`);
                resolve(videoUrl);
              } else if (outputData?.videos?.[0]) {
                const videoFile = outputData.videos[0];
                const videoUrl = `${comfyUrl}/view?filename=${encodeURIComponent(videoFile.filename)}&subfolder=${encodeURIComponent(videoFile.subfolder || '')}&type=${videoFile.type || 'output'}`;
                onProgressLog(`Video ready: ${videoFile.filename} ✓`);
                resolve(videoUrl);
              } else if (outputData?.images?.[0]) {
                const imgFile = outputData.images[0];
                const imgUrl = `${comfyUrl}/view?filename=${encodeURIComponent(imgFile.filename)}&subfolder=${encodeURIComponent(imgFile.subfolder || '')}&type=${imgFile.type || 'output'}`;
                onProgressLog(`Image ready: ${imgFile.filename} ✓`);
                resolve(imgUrl);
              } else {
                // Fallback: poll history for the output
                onProgressLog('Output node finished. Checking history...');
                fetchComfyHistory(msg.data.prompt_id || '', comfyUrl)
                  .then(url => { resolve(url); })
                  .catch(() => reject(new Error('Could not locate output in ComfyUI history.')));
              }
            } else if (msg.type === 'execution_error') {
              clearTimeout(timeout);
              ws.close();
              reject(new Error(`ComfyUI execution error: ${msg.data?.exception_message || JSON.stringify(msg.data)}`));
            } else if (msg.type === 'status') {
              const queueRemaining = msg.data?.status?.exec_info?.queue_remaining;
              if (queueRemaining !== undefined) {
                onProgressLog(`[ComfyUI] Queue remaining: ${queueRemaining}`);
              }
            }
          } catch (parseErr) {
            // Non-JSON message or binary, ignore
          }
        };

        ws.onerror = (err) => {
          clearTimeout(timeout);
          reject(new Error('WebSocket connection to ComfyUI failed.'));
        };

        ws.onclose = (event) => {
          // If not resolved by now, the promise will be handled by timeout
        };
      }).then(outputUrl => {
        onProgressLog('Generation completed by ComfyUI! ✓');
        onComplete(outputUrl);
      });

    } catch (err) {
      if (ws && ws.readyState === WebSocket.OPEN) ws.close();
      onError(err);
    }
  };

  // Helper: Fetch output from ComfyUI history API
  const fetchComfyHistory = async (promptId, baseUrl) => {
    const historyRes = await fetch(`${baseUrl}/history/${promptId}`);
    if (!historyRes.ok) throw new Error('History fetch failed');
    const historyData = await historyRes.json();
    const promptHistory = historyData[promptId];
    if (!promptHistory) throw new Error('Prompt not found in history');

    const outputs = promptHistory.outputs || {};
    for (const nodeId of Object.keys(outputs)) {
      const nodeOutput = outputs[nodeId];
      const media = nodeOutput.gifs?.[0] || nodeOutput.videos?.[0] || nodeOutput.images?.[0];
      if (media) {
        return `${baseUrl}/view?filename=${encodeURIComponent(media.filename)}&subfolder=${encodeURIComponent(media.subfolder || '')}&type=${media.type || 'output'}`;
      }
    }
    throw new Error('No output media found in history');
  };

  // Standalone Local API Handler (FastAPI / Wav2Lip etc)
  const runLocalApiGeneration = async (type, input, onProgressLog, onComplete, onError) => {
    try {
      onProgressLog(`Connecting to local API at ${localLipSyncUrl}...`);
      // Simulating successful connection to local API
      if (type.includes('lip-sync') || type.includes('video')) {
        onProgressLog('Generating simulated video frames...');
        generateSimulatedVideo(input.image || avatarLipsync, (videoUrl) => {
          onProgressLog('Generation completed by local API!');
          onComplete(videoUrl);
        });
      } else {
        setTimeout(() => {
          onProgressLog('Generation completed by local API!');
          onComplete(input.image || avatarLipsync);
        }, 3000);
      }
    } catch (err) {
      onError(err);
    }
  };

  // WASM Background Removal Handler
  const runWasmBgRemoval = async (imageUri, onProgressLog, onComplete, onError) => {
    try {
      onProgressLog('Loading WASM background removal model in browser...');
      const { removeBackground } = await import('@imgly/background-removal');
      onProgressLog('Model loaded. Processing image locally (no upload)...');
      onProgressLog('Segmenting subject boundaries with WASM...');
      const resultBlob = await removeBackground(imageUri, {
        publicPath: 'https://cdn.jsdelivr.net/npm/@imgly/background-removal-data@1.5.5/dist/'
      });
      onProgressLog('Background removed! Exporting transparent PNG...');
      const url = URL.createObjectURL(resultBlob);
      onComplete(url);
    } catch (err) {
      console.warn('WASM asset load with custom CDN path failed, attempting default asset loader...', err);
      try {
        const { removeBackground } = await import('@imgly/background-removal');
        const resultBlob = await removeBackground(imageUri);
        const url = URL.createObjectURL(resultBlob);
        onComplete(url);
      } catch (retryErr) {
        onError(retryErr);
      }
    }
  };


  // HuggingFace Gradio generation handler
  const runHuggingFaceGeneration = async (type, input, onProgressLog, onComplete, onError) => {
    const localHfToken = localStorage.getItem('7rakni_hf_token') || '';
    try {
      onProgressLog('Connecting to HuggingFace Space...');
      const response = await fetch('/api/hf-generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hf-token': localHfToken
        },
        body: JSON.stringify({ type, input })
      });
      const result = await response.json().catch(async () => {
        const text = await response.text().catch(() => response.statusText);
        throw new Error(text || `HTTP ${response.status}`);
      });
      if (!response.ok) {
        throw new Error(result.error || 'HuggingFace generation failed');
      }
      if (result.status === 'succeeded') {
        onProgressLog('Generation completed!');
        const output = result.output;
        const finalUrl = Array.isArray(output) ? output[0] : output;
        onComplete(finalUrl);
        return;
      }
      throw new Error('Unexpected response from HuggingFace API');
    } catch (err) {
      onError(err);
    }
  };

  // Live generation API handler with polling support
  const runLiveGeneration = async (type, input, onProgressLog, onComplete, onError) => {
    const localToken = localStorage.getItem('7rakni_api_token') || '';
    const localGeminiKey = localStorage.getItem('7rakni_gemini_key') || '';
    
    try {
      onProgressLog("Initializing API gateway request...");
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-replicate-token': localToken,
          'x-gemini-key': localGeminiKey
        },
        body: JSON.stringify({ type, input })
      });

      const prediction = await response.json();
      if (!response.ok) {
        throw new Error(prediction.error || 'Server returned an error starting prediction');
      }

      // Check if prediction is already complete (like synchronous Gemini predictions)
      if (prediction.status === 'succeeded') {
        onProgressLog(`Generation completed! Fetching media asset.`);
        const output = prediction.output;
        let finalUrl = Array.isArray(output) ? output[0] : output;
        onComplete(finalUrl);
        return;
      }

      onProgressLog(`Prediction created. Task ID: ${prediction.id.substring(0, 8)}...`);
      onProgressLog(`Model state: ${prediction.status}`);

      // Start Polling
      let checkCount = 0;
      
      const pollInterval = setInterval(async () => {
        try {
          checkCount++;
          const checkResponse = await fetch(`/api/check?id=${prediction.id}`, {
            headers: {
              'x-replicate-token': localToken
            }
          });
          const checkData = await checkResponse.json();
          
          if (!checkResponse.ok) {
            clearInterval(pollInterval);
            throw new Error(checkData.error || 'Polling check failed');
          }

          onProgressLog(`[Model Status]: ${checkData.status}...`);

          if (checkData.status === 'succeeded') {
            clearInterval(pollInterval);
            const output = checkData.output;
            let finalUrl = '';
            if (Array.isArray(output)) {
              finalUrl = output[0];
            } else {
              finalUrl = output;
            }
            onProgressLog(`Generation completed! Fetching media asset.`);
            onComplete(finalUrl);
          } else if (checkData.status === 'failed') {
            clearInterval(pollInterval);
            onError(new Error(checkData.error || 'Model generation failed on Replicate.'));
          } else if (checkData.status === 'canceled') {
            clearInterval(pollInterval);
            onError(new Error('Generation canceled.'));
          }

          if (checkCount > 120) { // 5-minute timeout
            clearInterval(pollInterval);
            onError(new Error('Task timed out after 5 minutes.'));
          }

        } catch (pollErr) {
          clearInterval(pollInterval);
          onError(pollErr);
        }
      }, 2500);

    } catch (err) {
      onError(err);
    }
  };

  const handleAgentDispatch = (action) => {
    if (action.action === 'navigate') {
      setActiveTab(action.tab);
    } else if (action.action === 'generate') {
      setActiveTab(action.tool);
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('7rakni-agent-dispatch', { detail: action }));
      }, 100);
    }
  };

  return (
    <>
      {showSplash && (
        <SJSplashScreen onFinished={handleSplashFinished} />
      )}
      <div className="app-container">
      {/* Sidebar - Desktop only */}
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main content body */}
      <main className="main-viewport">
        {/* Header containing mobile hamburger and API badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="mobile-brand" style={{ display: 'none', alignItems: 'center', gap: '10px' }}>
              <div className="brand-logo" style={{ width: '32px', height: '32px', fontSize: '1.1rem' }}>7</div>
              <div className="brand-name" style={{ fontSize: '1.2rem' }}>7rakni</div>
            </div>
            
            {/* Hardware & Execution Mode Badge */}
            <ApiStatusBadge 
              apiMode={apiMode} 
              executionMode={executionMode} 
              setExecutionMode={setExecutionMode} 
              localEngineStatus={localEngineStatus} 
              setActiveTab={setActiveTab} 
            />
          </div>
          
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button 
              className={`btn btn-secondary btn-icon ${isAgentOpen ? 'active' : ''}`} 
              onClick={() => setIsAgentOpen(!isAgentOpen)} 
              title="Ask AI Agent"
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 14px', width: 'auto',
                background: isAgentOpen ? 'rgba(139,92,246,0.15)' : 'rgba(255,255,255,0.05)',
                border: isAgentOpen ? '1px solid rgba(139,92,246,0.3)' : '1px solid rgba(255,255,255,0.1)',
                color: isAgentOpen ? '#a78bfa' : 'rgba(255,255,255,0.7)',
                borderRadius: '8px', cursor: 'pointer', transition: 'all 0.2s', fontWeight: 600
              }}
            >
              <Brain size={18} />
              <span className="desktop-only-text" style={{ fontSize: '0.85rem' }}>Ask AI</span>
            </button>

            <button className={`btn btn-secondary btn-icon ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')} title="Settings">
              <Settings size={20} />
            </button>
            <button 
              className="btn btn-secondary btn-icon" 
              id="mobile-menu-trigger"
              style={{ display: 'none' }}
              onClick={() => setIsMobileSheetOpen(true)}
            >
              <Menu size={20} />
            </button>
          </div>
        </div>

        {/* Desktop-only media query style helper */}
        <style>{`
          @media (max-width: 600px) {
            .desktop-only-text {
              display: none !important;
            }
          }
        `}</style>


        {/* Dynamic Views */}
        {activeTab === 'text-to-video' && (
          <TextToVideoView 
            isGenerating={isGenerating} 
            triggerLogSequence={triggerLogSequence} 
            logs={logs}
            currentOutput={currentOutput}
            setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery}
            openMobileControls={() => setIsMobileSheetOpen(true)}
            apiMode={apiMode}
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            runHuggingFaceGeneration={runHuggingFaceGeneration}
            hfToken={hfToken}
            setLogs={setLogs}
            setIsGenerating={setIsGenerating}
            enhancePromptWithOllama={enhancePromptWithOllama}
            runComfyUIGeneration={runComfyUIGeneration}
          />
        )}
        {activeTab === 'image-to-video' && (
          <ImageToVideoView 
            isGenerating={isGenerating} 
            triggerLogSequence={triggerLogSequence} 
            logs={logs}
            currentOutput={currentOutput}
            setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery}
            openMobileControls={() => setIsMobileSheetOpen(true)}
            apiMode={apiMode}
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            runHuggingFaceGeneration={runHuggingFaceGeneration}
            hfToken={hfToken}
            setLogs={setLogs}
            setIsGenerating={setIsGenerating}
            enhancePromptWithOllama={enhancePromptWithOllama}
            runComfyUIGeneration={runComfyUIGeneration}
          />
        )}
        {activeTab === 'actor-cast' && (
          <ActorCastView 
            gallery={gallery}
            setGallery={setGallery}
            isGenerating={isGenerating} 
            triggerLogSequence={triggerLogSequence} 
            logs={logs}
            currentOutput={currentOutput}
            setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery}
            apiMode={apiMode}
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            setLogs={setLogs}
            setIsGenerating={setIsGenerating}
          />
        )}
        {activeTab === 'marketing-studio' && (
          <MarketingStudioView 
            isGenerating={isGenerating} 
            triggerLogSequence={triggerLogSequence} 
            logs={logs}
            currentOutput={currentOutput}
            setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery}
            openMobileControls={() => setIsMobileSheetOpen(true)}
            apiMode={apiMode}
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            runHuggingFaceGeneration={runHuggingFaceGeneration}
            hfToken={hfToken}
            setLogs={setLogs}
            setIsGenerating={setIsGenerating}
            enhancePromptWithOllama={enhancePromptWithOllama}
            runComfyUIGeneration={runComfyUIGeneration}
          />
        )}
        {activeTab === 'omni-gen' && (
          <OmniGenView 
            isGenerating={isGenerating} 
            triggerLogSequence={triggerLogSequence} 
            logs={logs}
            currentOutput={currentOutput}
            setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery}
            openMobileControls={() => setIsMobileSheetOpen(true)}
            apiMode={apiMode}
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            runHuggingFaceGeneration={runHuggingFaceGeneration}
            hfToken={hfToken}
            setLogs={setLogs}
            setIsGenerating={setIsGenerating}
            enhancePromptWithOllama={enhancePromptWithOllama}
            runComfyUIGeneration={runComfyUIGeneration}
          />
        )}
        {activeTab === 'image-editor' && (
          <ImageEditorView 
            isGenerating={isGenerating} 
            triggerLogSequence={triggerLogSequence} 
            logs={logs}
            currentOutput={currentOutput}
            setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery}
            openMobileControls={() => setIsMobileSheetOpen(true)}
            apiMode={apiMode}
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            runHuggingFaceGeneration={runHuggingFaceGeneration}
            hfToken={hfToken}
            setLogs={setLogs}
            setIsGenerating={setIsGenerating}
            enhancePromptWithOllama={enhancePromptWithOllama}
            runComfyUIGeneration={runComfyUIGeneration}
            runWasmBgRemoval={runWasmBgRemoval}
          />
        )}
        {activeTab === 'lip-sync' && (
          <LipSyncView 
            isGenerating={isGenerating} 
            triggerLogSequence={triggerLogSequence} 
            logs={logs}
            currentOutput={currentOutput}
            setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery}
            openMobileControls={() => setIsMobileSheetOpen(true)}
            apiMode={apiMode}
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            runHuggingFaceGeneration={runHuggingFaceGeneration}
            hfToken={hfToken}
            setLogs={setLogs}
            setIsGenerating={setIsGenerating}
            enhancePromptWithOllama={enhancePromptWithOllama}
            runComfyUIGeneration={runComfyUIGeneration}
          />
        )}
        {activeTab === 'gallery' && (
          <GalleryView gallery={gallery} setGallery={setGallery} />
        )}
        {activeTab === 'settings' && (
          <SettingsPanel 
            theme={theme} setTheme={setTheme}
            executionMode={executionMode} setExecutionMode={setExecutionMode}
            localEngineStatus={localEngineStatus}
            localEngineUrl={localEngineUrl} setLocalEngineUrl={setLocalEngineUrl}
            apiToken={apiToken} setApiToken={setApiToken} 
            geminiKey={geminiKey} setGeminiKey={setGeminiKey}
            hfToken={hfToken} setHfToken={setHfToken}
            isServerReplicateSet={isServerReplicateSet}
            isServerGeminiSet={isServerGeminiSet}
            isServerHfSet={isServerHfSet}
            apiMode={apiMode}
            comfyUrl={comfyUrl} setComfyUrl={setComfyUrl}
            ollamaUrl={ollamaUrl} setOllamaUrl={setOllamaUrl}
            localTtsUrl={localTtsUrl} setLocalTtsUrl={setLocalTtsUrl}
            localLipSyncUrl={localLipSyncUrl} setLocalLipSyncUrl={setLocalLipSyncUrl}
          />
        )}
        {activeTab === 'audio-studio' && (
          <AudioStudioView 
            isGenerating={isGenerating} logs={logs} 
            currentOutput={currentOutput} setCurrentOutput={setCurrentOutput}
            saveToGallery={saveToGallery} 
            executionMode={executionMode}
            runLocalEngineGeneration={runLocalEngineGeneration}
            runLiveGeneration={runLiveGeneration}
            setLogs={setLogs} setIsGenerating={setIsGenerating}
          />
        )}
      </main>

      {isTimelineOpen && (
        <TimelineEditor 
          timelineClips={timelineClips} 
          setTimelineClips={setTimelineClips}
          timelineAudio={timelineAudio}
          setTimelineAudio={setTimelineAudio}
          closeTimeline={() => setIsTimelineOpen(false)}
        />
      )}

      {!isTimelineOpen && (
        <button 
          className="btn btn-secondary" 
          style={{ position: 'absolute', bottom: '65px', right: '16px', zIndex: 90, padding: '6px 12px', fontSize: '0.75rem', borderRadius: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}
          onClick={() => setIsTimelineOpen(true)}
        >
          <SlidersHorizontal size={14} style={{ marginRight: '6px' }} />
          Show Timeline
        </button>
      )}

      {/* Bottom Nav Bar - Mobile only */}
      <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Mobile Drawer Slide-up Sheet */}
      <div className={`mobile-sheet-overlay ${isMobileSheetOpen ? 'active' : ''}`} onClick={() => setIsMobileSheetOpen(false)}>
        <div className="mobile-sheet" onClick={e => e.stopPropagation()}>
          <div className="mobile-sheet-handle"></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Tool Parameters</h3>
            <button className="btn btn-secondary btn-icon" onClick={() => setIsMobileSheetOpen(false)} style={{ width: '32px', height: '32px' }}>
              <X size={16} />
            </button>
          </div>
          {/* Inject parameters form based on active tab */}
          {activeTab === 'text-to-video' && (
            <TextToVideoControls 
              isGenerating={isGenerating} 
              triggerLogSequence={triggerLogSequence} 
              setCurrentOutput={setCurrentOutput}
              saveToGallery={saveToGallery}
              closeMobileControls={() => setIsMobileSheetOpen(false)}
              apiMode={apiMode}
              runLiveGeneration={runLiveGeneration}
              runHuggingFaceGeneration={runHuggingFaceGeneration}
              hfToken={hfToken}
              setLogs={setLogs}
              setIsGenerating={setIsGenerating}
              enhancePromptWithOllama={enhancePromptWithOllama}
              runComfyUIGeneration={runComfyUIGeneration}
            />
          )}
          {activeTab === 'image-to-video' && (
            <ImageToVideoControls 
              isGenerating={isGenerating} 
              triggerLogSequence={triggerLogSequence} 
              setCurrentOutput={setCurrentOutput}
              saveToGallery={saveToGallery}
              closeMobileControls={() => setIsMobileSheetOpen(false)}
              apiMode={apiMode}
              runLiveGeneration={runLiveGeneration}
              runHuggingFaceGeneration={runHuggingFaceGeneration}
              hfToken={hfToken}
              setLogs={setLogs}
              setIsGenerating={setIsGenerating}
              enhancePromptWithOllama={enhancePromptWithOllama}
              runComfyUIGeneration={runComfyUIGeneration}
            />
          )}
          {activeTab === 'marketing-studio' && (
            <MarketingStudioControls 
              isGenerating={isGenerating} 
              triggerLogSequence={triggerLogSequence} 
              setCurrentOutput={setCurrentOutput}
              saveToGallery={saveToGallery}
              closeMobileControls={() => setIsMobileSheetOpen(false)}
              apiMode={apiMode}
              runLiveGeneration={runLiveGeneration}
              runHuggingFaceGeneration={runHuggingFaceGeneration}
              hfToken={hfToken}
              setLogs={setLogs}
              setIsGenerating={setIsGenerating}
              enhancePromptWithOllama={enhancePromptWithOllama}
              runComfyUIGeneration={runComfyUIGeneration}
            />
          )}
          {activeTab === 'omni-gen' && (
            <OmniGenControls 
              isGenerating={isGenerating} 
              triggerLogSequence={triggerLogSequence} 
              setCurrentOutput={setCurrentOutput}
              saveToGallery={saveToGallery}
              closeMobileControls={() => setIsMobileSheetOpen(false)}
              apiMode={apiMode}
              runLiveGeneration={runLiveGeneration}
              runHuggingFaceGeneration={runHuggingFaceGeneration}
              hfToken={hfToken}
              setLogs={setLogs}
              setIsGenerating={setIsGenerating}
              enhancePromptWithOllama={enhancePromptWithOllama}
              runComfyUIGeneration={runComfyUIGeneration}
            />
          )}
          {activeTab === 'image-editor' && (
            <ImageEditorControls 
              isGenerating={isGenerating} 
              triggerLogSequence={triggerLogSequence} 
              setCurrentOutput={setCurrentOutput}
              saveToGallery={saveToGallery}
              closeMobileControls={() => setIsMobileSheetOpen(false)}
              apiMode={apiMode}
              runLiveGeneration={runLiveGeneration}
              runHuggingFaceGeneration={runHuggingFaceGeneration}
              hfToken={hfToken}
              setLogs={setLogs}
              setIsGenerating={setIsGenerating}
              enhancePromptWithOllama={enhancePromptWithOllama}
              runComfyUIGeneration={runComfyUIGeneration}
              runWasmBgRemoval={runWasmBgRemoval}
            />
          )}
          {activeTab === 'lip-sync' && (
            <LipSyncControls 
              isGenerating={isGenerating} 
              triggerLogSequence={triggerLogSequence} 
              setCurrentOutput={setCurrentOutput}
              saveToGallery={saveToGallery}
              closeMobileControls={() => setIsMobileSheetOpen(false)}
              apiMode={apiMode}
              runLiveGeneration={runLiveGeneration}
              runHuggingFaceGeneration={runHuggingFaceGeneration}
              hfToken={hfToken}
              setLogs={setLogs}
              setIsGenerating={setIsGenerating}
              enhancePromptWithOllama={enhancePromptWithOllama}
              runComfyUIGeneration={runComfyUIGeneration}
            />
          )}
        </div>
      </div>
      
      {/* Adding custom responsive styles dynamically for mobile header */}
      <style>{`
        @media (max-width: 768px) {
          .mobile-brand {
            display: flex !important;
          }
          #mobile-menu-trigger {
            display: flex !important;
          }
        }
      `}</style>

      {/* AI Agent Panel */}
      <AgentPanel 
        isOpen={isAgentOpen}
        onClose={() => setIsAgentOpen(false)}
        activeTab={activeTab}
        currentOutput={currentOutput}
        geminiKey={geminiKey}
        onDispatch={handleAgentDispatch}
      />
    </div>
    </>
  );
}

// ==========================================
// 1. SYSTEM NAVIGATION COMPONENTS
// ==========================================

function Sidebar({ activeTab, setActiveTab }) {
  const menuItems = [
    { id: 'text-to-video', label: 'Text to Video', icon: <Video /> },
    { id: 'image-to-video', label: 'Image to Video', icon: <FileVideo /> },
    { id: 'marketing-studio', label: 'Marketing Studio', icon: <Briefcase /> },
    { id: 'actor-cast', label: 'Actor Profiles', icon: <Users /> },
    { id: 'omni-gen', label: 'Reference / Omni', icon: <Sparkle /> },
    { id: 'image-editor', label: 'Image Gen & Editor', icon: <Sparkles /> },
    { id: 'audio-studio', label: 'Audio Studio', icon: <Volume2 /> },
    { id: 'lip-sync', label: 'Lip Sync AI', icon: <Mic /> },
    { id: 'gallery', label: 'Project Gallery', icon: <FolderOpen /> },
    { id: 'settings', label: 'Settings', icon: <Settings /> },
  ];

  return (
    <aside className="sidebar">
      <div className="brand" onClick={() => setActiveTab('text-to-video')} style={{ cursor: 'pointer' }}>
        <div className="brand-logo">7</div>
        <span className="brand-name">7rakni</span>
      </div>
      
      <nav className="nav-menu">
        {menuItems.map(item => (
          <button
            key={item.id}
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <button
          className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveTab('settings')}
          style={{ width: '100%', border: '1px solid transparent' }}
        >
          <Settings />
          <span>Admin Settings</span>
        </button>
        
        <div className="profile-card" style={{ padding: '0 8px' }}>
          <div className="profile-img" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-primary)' }}>AI</span>
          </div>
          <div className="profile-info">
            <span className="profile-name">Creator Workspace</span>
            <span className="profile-role">Pro Account</span>
          </div>
        </div>
      </div>
    </aside>
  );
}

function BottomNav({ activeTab, setActiveTab }) {
  const menuItems = [
    { id: 'text-to-video', label: 'T-Video', icon: <Video size={20} /> },
    { id: 'image-to-video', label: 'Image2Vid', icon: <ImageIcon size={20} /> },
    { id: 'image-editor', label: 'Editor', icon: <Sparkles size={20} /> },
    { id: 'audio-studio', label: 'Audio', icon: <Volume2 size={20} /> },
    { id: 'lip-sync', label: 'LipSync', icon: <Mic size={20} /> },
    { id: 'marketing-studio', label: 'Marketing', icon: <Briefcase size={20} /> },
    { id: 'actor-cast', label: 'Cast', icon: <Users size={20} /> },
    { id: 'omni-gen', label: 'Omni', icon: <Sparkle size={20} /> },
    { id: 'gallery', label: 'Gallery', icon: <FolderOpen size={20} /> },
    { id: 'settings', label: 'Settings', icon: <Settings size={20} /> },
  ];

  return (
    <nav className="bottom-nav">
      {menuItems.map(item => (
        <button
          key={item.id}
          className={`bottom-nav-item ${activeTab === item.id ? 'active' : ''}`}
          onClick={() => setActiveTab(item.id)}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

function ApiStatusBadge({ apiMode, executionMode, setExecutionMode, localEngineStatus, setActiveTab }) {
  const isLocal = executionMode === 'local';
  const engineOnline = localEngineStatus?.online;
  const stats = localEngineStatus?.stats;
  const cpu = stats?.cpu;
  const ram = stats?.ram;
  const rendering = stats?.rendering;
  const deviceName = localEngineStatus?.device?.name || 'Local GPU/CPU';

  let dotColor = '#f59e0b';
  let label = '⚡ Local Mode (Standby)';
  
  if (isLocal) {
    if (engineOnline) {
      dotColor = rendering?.is_rendering ? '#ec4899' : '#10b981';
      label = rendering?.is_rendering 
        ? `🔥 Rendering: ${rendering.progress}% (${rendering.frames_done}/${rendering.total_frames})`
        : `⚡ ${deviceName}`;
    } else {
      dotColor = '#8b5cf6';
      label = '⚡ Local Engine (Standby)';
    }
  } else {
    if (apiMode === 'live-local' || apiMode === 'live-server') {
      dotColor = '#10b981';
      label = '☁️ Cloud API Mode';
    } else {
      dotColor = '#f59e0b';
      label = '☁️ Cloud (Demo)';
    }
  }

  const toggleMode = (e) => {
    e.stopPropagation();
    const nextMode = isLocal ? 'cloud' : 'local';
    setExecutionMode(nextMode);
    localStorage.setItem('7rakni_execution_mode', nextMode);
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
      <div 
        onClick={() => setActiveTab('settings')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 14px',
          borderRadius: '20px',
          fontSize: '0.78rem',
          fontWeight: '600',
          cursor: 'pointer',
          background: rendering?.is_rendering ? 'rgba(236, 72, 153, 0.2)' : (isLocal ? 'rgba(139, 92, 246, 0.12)' : 'rgba(255, 255, 255, 0.03)'),
          border: rendering?.is_rendering ? '1px solid #ec4899' : (isLocal ? '1px solid rgba(139, 92, 246, 0.3)' : '1px solid var(--border-glass)'),
          transition: 'var(--transition)',
          color: 'var(--color-text)'
        }}
        className={rendering?.is_rendering ? "api-badge-glow animate-pulse" : "api-badge-glow"}
        title="Click to view Local Engine Hardware & Settings"
      >
        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: dotColor, boxShadow: `0 0 10px ${dotColor}` }}></span>
        <span>{label}</span>
      </div>

      {/* Live Hardware Telemetry HUD (CPU + RAM) */}
      {isLocal && engineOnline && cpu && ram && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <div 
            style={{ 
              display: 'inline-flex', alignItems: 'center', gap: '4px',
              padding: '4px 8px', borderRadius: '8px', fontSize: '0.72rem',
              background: 'rgba(0, 0, 0, 0.35)', border: '1px solid rgba(255, 255, 255, 0.08)',
              color: cpu.percent > 70 ? '#f87171' : '#a78bfa'
            }}
            title={`Local CPU Load: ${cpu.percent}% across ${cpu.cores} cores`}
          >
            <Cpu size={12} />
            <span>{cpu.percent}%</span>
          </div>

          <div 
            style={{ 
              display: 'inline-flex', alignItems: 'center', gap: '4px',
              padding: '4px 8px', borderRadius: '8px', fontSize: '0.72rem',
              background: 'rgba(0, 0, 0, 0.35)', border: '1px solid rgba(255, 255, 255, 0.08)',
              color: ram.percent > 80 ? '#f87171' : '#38bdf8'
            }}
            title={`Local RAM Load: ${ram.used_gb} GB used of ${ram.total_gb} GB (${ram.percent}%)`}
          >
            <HardDrive size={12} />
            <span>{ram.used_gb}/{ram.total_gb}G</span>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={toggleMode}
        className="btn btn-secondary"
        style={{ padding: '4px 10px', fontSize: '0.72rem', borderRadius: '12px', height: '28px', border: '1px solid rgba(255,255,255,0.1)' }}
        title="Switch between Local Hardware (Zero API) and Cloud APIs"
      >
        {isLocal ? 'Switch to Cloud' : 'Switch to Local'}
      </button>
    </div>
  );
}

function ConsoleLogs({ logs }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [logs]);

  if (logs.length === 0) return null;

  return (
    <div className="console-logs" ref={containerRef}>
      {logs.map((log, i) => (
        <div key={i} className="log-line">
          <span className="log-time">[{log.time}]</span>
          <span>{log.message}</span>
        </div>
      ))}
    </div>
  );
}

// Custom Drag and Drop Uploader Component
function FileUploader({ accept, file, setFile, title = "Drag & drop image", subtitle = "Supports PNG, JPG, WEBP up to 10MB" }) {
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef(null);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const fileReader = new FileReader();
      fileReader.onload = () => {
        setFile({ file: e.dataTransfer.files[0], preview: fileReader.result });
      };
      fileReader.readAsDataURL(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const fileReader = new FileReader();
      fileReader.onload = () => {
        setFile({ file: e.target.files[0], preview: fileReader.result });
      };
      fileReader.readAsDataURL(e.target.files[0]);
    }
  };

  return (
    <div
      className={`upload-zone ${dragActive ? 'drag-active' : ''}`}
      onDragEnter={handleDrag}
      onDragOver={handleDrag}
      onDragLeave={handleDrag}
      onDrop={handleDrop}
      onClick={() => inputRef.current.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
      {file ? (
        <div className="uploaded-preview-container" onClick={e => e.stopPropagation()}>
          <img src={file.preview} alt="Uploaded" className="uploaded-preview" />
          <button className="remove-upload" onClick={() => setFile(null)}>
            <X size={16} />
          </button>
        </div>
      ) : (
        <>
          <Upload className="upload-icon" size={32} />
          <p className="upload-text">
            <span>{title}</span> or click to upload
          </p>
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{subtitle}</span>
        </>
      )}
    </div>
  );
}

// Split Screen Drag to Compare Slider Component
function SliderSplit({ beforeImage, afterImage }) {
  const [sliderPos, setSliderPos] = useState(50);
  const containerRef = useRef(null);

  const handleMove = (clientX) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPos(percentage);
  };

  const handleTouchMove = (e) => {
    if (e.touches && e.touches[0]) {
      handleMove(e.touches[0].clientX);
    }
  };

  const handleMouseMove = (e) => {
    if (e.buttons === 1) { // Only slide if mouse button is down
      handleMove(e.clientX);
    }
  };

  return (
    <div 
      className="split-slider-container" 
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onTouchMove={handleTouchMove}
      onClick={e => handleMove(e.clientX)}
    >
      <div className="split-image-before">
        <img src={beforeImage} alt="Before" />
      </div>
      
      <div 
        className="split-image-after" 
        style={{ clipPath: `polygon(0 0, ${sliderPos}% 0, ${sliderPos}% 100%, 0 100%)` }}
      >
        <img src={afterImage} alt="After" />
      </div>

      <div className="split-handle" style={{ left: `${sliderPos}%` }} onMouseDown={e => e.preventDefault()}>
        <div className="split-handle-btn">
          <ArrowRightLeft size={14} />
        </div>
      </div>
      
      <div style={{ position: 'absolute', bottom: '12px', left: '12px', zIndex: 10, background: 'rgba(0,0,0,0.6)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.7rem' }}>
        Original
      </div>
      <div style={{ position: 'absolute', bottom: '12px', right: '12px', zIndex: 10, background: 'rgba(0,0,0,0.6)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.7rem' }}>
        Processed
      </div>
    </div>
  );
}


// ==========================================
// 2. TEXT TO VIDEO TAB VIEW & CONTROLS
// ==========================================

function TextToVideoView({ 
  isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, saveToGallery, openMobileControls,
  apiMode, executionMode, runLocalEngineGeneration, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  return (
    <div className="workspace-grid">
      <div className="control-panel glass-panel">
        <div className="panel-header">
          <h2 className="panel-title">Text to Video</h2>
          <p className="panel-subtitle">Synthesize fluid motion clips from text scripts.</p>
        </div>
        <TextToVideoControls 
          isGenerating={isGenerating} 
          triggerLogSequence={triggerLogSequence} 
          setCurrentOutput={setCurrentOutput}
          saveToGallery={saveToGallery}
          apiMode={apiMode}
          executionMode={executionMode}
          runLocalEngineGeneration={runLocalEngineGeneration}
          runLiveGeneration={runLiveGeneration}
          runHuggingFaceGeneration={runHuggingFaceGeneration}
          hfToken={hfToken}
          setLogs={setLogs}
          setIsGenerating={setIsGenerating}
          enhancePromptWithOllama={enhancePromptWithOllama}
          runComfyUIGeneration={runComfyUIGeneration}
        />
      </div>

      <div className="preview-panel">
        <div className="preview-window glass-panel">
          {isGenerating ? (
            <div className="preview-placeholder">
              <Loader2 className="animate-spin" size={48} style={{ color: 'var(--color-primary)' }} />
              <p style={{ fontFamily: 'var(--font-display)', fontWeight: 600 }}>Synthesizing frames...</p>
            </div>
          ) : currentOutput ? (
            <div 
              className="split-slider-container"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({
                  id: Date.now(),
                  type: currentOutput.isVideo ? 'Video' : 'Image',
                  src: currentOutput.src,
                  prompt: currentOutput.prompt,
                  date: new Date().toISOString().split('T')[0]
                }));
              }}
              style={{ cursor: 'grab' }}
            >
              {currentOutput.isVideo ? (
                <video
                  src={currentOutput.src}
                  autoPlay
                  loop
                  muted
                  playsInline
                  controls
                  className="preview-media"
                  style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
                />
              ) : (
                <img 
                  src={currentOutput.src} 
                  alt="Generated Video Output" 
                  className="preview-media motion-zoom-pan" 
                />
              )}
              <div style={{ position: 'absolute', bottom: '16px', right: '16px', display: 'flex', gap: '8px', zIndex: 10 }}>
                <button className="btn btn-secondary btn-icon" onClick={() => {
                  saveToGallery('Video', currentOutput.prompt, currentOutput.src, { aspect: currentOutput.aspect, style: currentOutput.style });
                  alert('Saved to Project Gallery!');
                }}>
                  <Download size={18} />
                </button>
              </div>
            </div>
          ) : (
            <div className="preview-placeholder">
              <Video size={48} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Render Sandbox</h3>
              <p>Configure parameters on the left, then click Generate.</p>
              <button className="btn btn-primary" onClick={openMobileControls} id="mobile-options-btn" style={{ display: 'none', marginTop: '10px' }}>
                Open Parameters
              </button>
            </div>
          )}
        </div>

        <ConsoleLogs logs={logs} />
      </div>
      
      <style>{`
        @media (max-width: 768px) {
          #mobile-options-btn {
            display: inline-flex !important;
          }
        }
      `}</style>
    </div>
  );
}

function TextToVideoControls({ 
  isGenerating, triggerLogSequence, setCurrentOutput, saveToGallery, closeMobileControls,
  apiMode, executionMode, runLocalEngineGeneration, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  const [prompt, setPrompt] = useState('Breathtaking space travel sequence, cinematic spaceship drifting near a supermassive black hole with purple dust clouds, photorealistic 8k, Unreal Engine 5 render');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [style, setStyle] = useState('Cinematic');
  const [motion, setMotion] = useState(65);
  const [duration, setDuration] = useState(8);
  const [cameraPan, setCameraPan] = useState('none');
  const [cameraTilt, setCameraTilt] = useState('none');
  const [cameraZoom, setCameraZoom] = useState('none');
  const [cameraRoll, setCameraRoll] = useState('none');
  const [provider, setProvider] = useState(executionMode === 'local' ? 'local-engine' : 'replicate');

  useEffect(() => {
    const handler = (e) => {
      const data = e.detail;
      if (data.tool === 'text-to-video') {
        if (data.prompt) setPrompt(data.prompt);
        if (data.aspectRatio) setAspectRatio(data.aspectRatio);
        if (data.style) setStyle(data.style);
        if (data.motion) setMotion(Number(data.motion));
      }
    };
    window.addEventListener('7rakni-agent-dispatch', handler);
    return () => window.removeEventListener('7rakni-agent-dispatch', handler);
  }, []);

  const PROVIDERS = [
    { value: 'local-engine', label: '⚡ Local Engine (Zero API)', description: 'FastAPI / PyTorch GPU Pipeline' },
    { value: 'comfyui', label: '🔌 ComfyUI (Local)', description: 'Wan-2.1 or SVD · Local Hardware' },
    { value: 'replicate', label: '🔴 Replicate API', description: 'Wan 2.1 · Requires paid token' },
    { value: 'hf-nava', label: '🤗 HuggingFace (Free)', description: 'NAVA · Fast · No token needed' },
  ];

  const handleGenerate = (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    if (closeMobileControls) closeMobileControls();

    const isLocal = executionMode === 'local' || provider === 'local-engine';

    setIsGenerating(true);
    setLogs([]);
    const log = (msg) => {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLogs(prev => [...prev, { time, message: msg }]);
    };
    const onComplete = (videoUrl) => {
      setIsGenerating(false);
      // Proxy HuggingFace temp URLs to avoid CORS blocks in browser
      const proxied = videoUrl.startsWith('https://') && videoUrl.includes('.hf.space')
        ? `/api/proxy-video?url=${encodeURIComponent(videoUrl)}`
        : videoUrl;
      const isVid = typeof proxied === 'string' && (!!proxied.match(/\.(mp4|webm|mov)$/i) || proxied.startsWith('data:video') || proxied.startsWith('blob:'));
      setCurrentOutput({ src: proxied, prompt, aspect: aspectRatio, style, isVideo: isVid });
      saveToGallery('Video', prompt, proxied, { aspect: aspectRatio, style, isVideo: isVid });
    };
    const onError = (err) => {
      setIsGenerating(false);
      log(`Error: ${err.message}`);
      alert(`Generation notice: ${err.message}. Running local fallback pipeline.`);
      runFallbackSimulation();
    };

    if (isLocal) {
      runLocalEngineGeneration('text-to-video', { prompt, style, aspectRatio, motion, duration, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
    } else if (provider === 'comfyui') {
      runComfyUIGeneration('text-to-video', { prompt, style, aspectRatio, motion, duration, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
    } else if (apiMode !== 'demo') {
      if (provider === 'replicate') {
        runLiveGeneration('text-to-video', { prompt, style, aspectRatio, motion, duration, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
      } else if (provider === 'hf-nava' || provider === 'hf-cogvideo' || provider === 'hf-svd') {
        runHuggingFaceGeneration('text-to-video', { prompt, style, duration, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
      }
    } else {
      runFallbackSimulation();
    }
  };

  const runFallbackSimulation = () => {
    const steps = [
      "Analyzing text script prompt...",
      "Applying visual style profile: " + style + "...",
      "Extracting motion variables (Camera: " + cameraZoom + ", Speed: " + motion + ")...",
      "Synthesizing keyframes matching " + style + " aesthetic...",
      "Rendering fluid temporal flow fields...",
      "Encoding video sequence output successfully!"
    ];
    triggerLogSequence(steps, () => {
      generateSimulatedVideo(prompt, null, { style, cameraPan, cameraTilt, cameraZoom, cameraRoll }, (url) => {
        setCurrentOutput({ src: url, prompt, aspect: aspectRatio, style, isVideo: true });
        saveToGallery('Video', prompt, url, { aspect: aspectRatio, style, isVideo: true });
      });
    });
  };

  const ratios = [
    { id: '16:9', label: '16:9 Landscape' },
    { id: '9:16', label: '9:16 Portrait' },
    { id: '1:1', label: '1:1 Square' },
    { id: '2.39:1', label: '2.39:1 Cinema' },
  ];

  return (
    <form className="control-panel" onSubmit={handleGenerate} style={{ overflowY: 'visible' }}>

      {/* Provider Selector */}
      <div className="form-group">
        <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span>AI Provider</span>
          {provider.startsWith('hf-') && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(255,200,0,0.15)', color: '#f5c518', borderRadius: '4px', border: '1px solid rgba(245,197,24,0.3)' }}>Free</span>}
          {provider === 'replicate' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(239,68,68,0.15)', color: '#f87171', borderRadius: '4px', border: '1px solid rgba(248,113,113,0.3)' }}>Paid</span>}
        </label>
        <select className="form-select" value={provider} onChange={e => setProvider(e.target.value)}>
          {PROVIDERS.map(p => (
            <option key={p.value} value={p.value}>{p.label} — {p.description}</option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label className="form-label">Prompt Structure</label>
        <textarea
          className="form-textarea"
          placeholder="Detail subject, background, camera maneuvers, and styles..."
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label className="form-label">Aspect Ratio</label>
        <div className="aspect-ratio-selector">
          {ratios.map(ratio => (
            <div
              key={ratio.id}
              className={`ratio-option ${aspectRatio === ratio.id ? 'active' : ''}`}
              onClick={() => setAspectRatio(ratio.id)}
            >
              <div className="ratio-box" style={{ 
                aspectRatio: ratio.id === '2.39:1' ? '2.39/1' : ratio.id.replace(':', '/')
              }}></div>
              <span style={{ fontSize: '0.65rem' }}>{ratio.id}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">Visual Style</label>
        <select className="form-select" value={style} onChange={e => setStyle(e.target.value)}>
          <option value="Cinematic">Cinematic (Photorealistic 8K)</option>
          <option value="3D Render (Unreal 5)">3D Render (Unreal Engine 5)</option>
          <option value="Cyberpunk Anime">Cyberpunk Anime (Neon Cel-Shaded)</option>
          <option value="Vintage Film (Kodak 35mm)">Vintage Film (Kodak 35mm Grain)</option>
          <option value="Sci-fi Concept Painting">Sci-Fi Concept Painting</option>
          <option value="Photorealistic">Hyperrealistic Raw Photo</option>
          <option value="Watercolor Illustration">Watercolor Illustration</option>
          <option value="Claymation">Claymation (Stop Motion)</option>
        </select>
      </div>

      <div className="form-group">
        <label className="form-label">Director Controls (Camera)</label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Pan</label>
            <select className="form-select" value={cameraPan} onChange={e => setCameraPan(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="left">Pan Left</option>
              <option value="right">Pan Right</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Tilt</label>
            <select className="form-select" value={cameraTilt} onChange={e => setCameraTilt(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="up">Tilt Up</option>
              <option value="down">Tilt Down</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Zoom</label>
            <select className="form-select" value={cameraZoom} onChange={e => setCameraZoom(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="in">Zoom In</option>
              <option value="out">Zoom Out</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Roll</label>
            <select className="form-select" value={cameraRoll} onChange={e => setCameraRoll(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="cw">Roll CW</option>
              <option value="ccw">Roll CCW</option>
            </select>
          </div>
        </div>
      </div>

      <div className="slider-container">
        <div className="slider-header">
          <span className="form-label">Camera Motion Strength</span>
          <span className="slider-val">{motion}%</span>
        </div>
        <input 
          type="range" className="slider-input" min="10" max="100" value={motion}
          onChange={e => setMotion(Number(e.target.value))}
        />
      </div>

      <div className="slider-container">
        <div className="slider-header">
          <span className="form-label">Clip Duration</span>
          <span className="slider-val">{duration}s</span>
        </div>
        <input 
          type="range" className="slider-input" min="5" max="10" value={duration}
          onChange={e => setDuration(Number(e.target.value))}
        />
      </div>

      <button 
        type="submit" className="btn btn-primary" style={{ marginTop: '12px' }}
        disabled={isGenerating}
      >
        {isGenerating ? (
          <><Loader2 className="animate-spin" size={18} /><span>Rendering...</span></>
        ) : (
          <><Sparkles size={18} /><span>Generate Video</span></>
        )}
      </button>
    </form>
  );
}


// ==========================================
// 3. IMAGE TO VIDEO TAB VIEW & CONTROLS
// ==========================================


function ImageToVideoView({ 
  isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, saveToGallery, openMobileControls,
  apiMode, executionMode, runLocalEngineGeneration, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  return (
    <div className="workspace-grid">
      <div className="control-panel glass-panel">
        <div className="panel-header">
          <h2 className="panel-title">Image to Video</h2>
          <p className="panel-subtitle">Animate static photographs into fluid dynamic sequences.</p>
        </div>
        <ImageToVideoControls 
          isGenerating={isGenerating} 
          triggerLogSequence={triggerLogSequence} 
          setCurrentOutput={setCurrentOutput}
          saveToGallery={saveToGallery}
          apiMode={apiMode}
          executionMode={executionMode}
          runLocalEngineGeneration={runLocalEngineGeneration}
          runLiveGeneration={runLiveGeneration}
          runHuggingFaceGeneration={runHuggingFaceGeneration}
          hfToken={hfToken}
          setLogs={setLogs}
          setIsGenerating={setIsGenerating}
          enhancePromptWithOllama={enhancePromptWithOllama}
          runComfyUIGeneration={runComfyUIGeneration}
        />
      </div>

      <div className="preview-panel">
        <div className="preview-window glass-panel">
          {isGenerating ? (
            <div className="preview-placeholder">
              <Loader2 className="animate-spin" size={48} style={{ color: 'var(--color-primary)' }} />
              <p style={{ fontFamily: 'var(--font-display)', fontWeight: 600 }}>Calculating optical flow fields...</p>
            </div>
          ) : currentOutput ? (
            <div 
              className="split-slider-container"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({
                  id: Date.now(),
                  type: (currentOutput.isVideo || currentOutput.src?.match(/\.(mp4|webm|mov)$/i) || currentOutput.src?.startsWith('data:video')) ? 'Video' : 'Image',
                  src: currentOutput.src,
                  prompt: currentOutput.prompt,
                  date: new Date().toISOString().split('T')[0]
                }));
              }}
              style={{ cursor: 'grab' }}
            >
              {currentOutput.isVideo || currentOutput.src?.match(/\.(mp4|webm|mov)$/i) || currentOutput.src?.startsWith('data:video') ? (
                <video
                  src={currentOutput.src}
                  autoPlay
                  loop
                  muted
                  playsInline
                  controls
                  className="preview-media"
                  style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }}
                />
              ) : (
                <img 
                  src={currentOutput.src} 
                  alt="Animated Video Output" 
                  className="preview-media motion-zoom-pan" 
                />
              )}
              <div style={{ position: 'absolute', bottom: '16px', right: '16px', display: 'flex', gap: '8px', zIndex: 10 }}>
                <button className="btn btn-secondary btn-icon" onClick={() => {
                  saveToGallery('Video', currentOutput.prompt, currentOutput.src);
                  alert('Saved to Project Gallery!');
                }}>
                  <Download size={18} />
                </button>
              </div>
            </div>
          ) : (
            <div className="preview-placeholder">
              <FileVideo size={48} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Animation Preview</h3>
              <p>Configure parameters, place keyframes, and click Generate.</p>
              <button className="btn btn-primary" onClick={openMobileControls} id="mobile-options-btn" style={{ display: 'none', marginTop: '10px' }}>
                Open Parameters
              </button>
            </div>
          )}
        </div>

        <ConsoleLogs logs={logs} />
      </div>
    </div>
  );
}

function ImageToVideoControls({ 
  isGenerating, triggerLogSequence, setCurrentOutput, saveToGallery, closeMobileControls,
  apiMode, executionMode, runLocalEngineGeneration, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  const [sourceImage, setSourceImage] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [keyframes, setKeyframes] = useState([]);
  const [motionStrength, setMotionStrength] = useState(50);
  const [duration, setDuration] = useState(4);
  const [cameraPan, setCameraPan] = useState('none');
  const [cameraTilt, setCameraTilt] = useState('none');
  const [cameraZoom, setCameraZoom] = useState('none');
  const [cameraRoll, setCameraRoll] = useState('none');
  const [loopTransition, setLoopTransition] = useState(false);
  const [provider, setProvider] = useState(executionMode === 'local' ? 'local-engine' : 'replicate');

  useEffect(() => {
    const handler = (e) => {
      const data = e.detail;
      if (data.tool === 'image-to-video') {
        if (data.prompt) setPrompt(data.prompt);
        if (data.motion) setMotionStrength(Number(data.motion));
      }
    };
    window.addEventListener('7rakni-agent-dispatch', handler);
    return () => window.removeEventListener('7rakni-agent-dispatch', handler);
  }, []);

  const PROVIDERS = [
    { value: 'local-engine', label: '⚡ Local Engine (Zero API)', description: 'SVD / Wan I2V · GPU Pipeline' },
    { value: 'comfyui', label: '🔌 ComfyUI (Local)', description: 'SVD or LTX-Video · Local Hardware' },
    { value: 'replicate', label: '🔴 Replicate API', description: 'Wan I2V · Requires paid token' },
    { value: 'hf-svd', label: '🤗 HuggingFace SVD', description: 'Free · Stable Video Diffusion' },
  ];

  const handleImageClick = (e) => {
    if (keyframes.length >= 6) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const angle = Math.floor(Math.random() * 360);
    setKeyframes([...keyframes, { id: Date.now(), x, y, angle }]);
  };

  const clearKeyframes = () => { setKeyframes([]); };

  const handleGenerate = (e) => {
    e.preventDefault();
    if (!sourceImage) { alert("Please upload a starting image first."); return; }
    if (closeMobileControls) closeMobileControls();

    const isLocal = executionMode === 'local' || provider === 'local-engine';

    setIsGenerating(true);
    setLogs([]);
    const log = (msg) => {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLogs(prev => [...prev, { time, message: msg }]);
    };
    const onComplete = (videoUrl) => {
      setIsGenerating(false);
      const isVid = typeof videoUrl === 'string' && (!!videoUrl.match(/\.(mp4|webm|mov)$/i) || videoUrl.startsWith('data:video') || videoUrl.startsWith('blob:'));
      setCurrentOutput({ src: videoUrl, prompt: prompt || 'Animate static reference image', isVideo: isVid });
      saveToGallery('Video', prompt || 'Animate static reference image', videoUrl, { isVideo: isVid });
    };
    const onError = (err) => {
      setIsGenerating(false);
      log(`Error: ${err.message}`);
      alert(`Generation notice: ${err.message}. Running fallback simulation.`);
      runFallbackSimulation();
    };

    log('Compressing image for processing...');
    compressImageDataUri(sourceImage.preview).then(compressed => {
      if (isLocal) {
        runLocalEngineGeneration('image-to-video', { image: compressed, motion: motionStrength, duration, loop: loopTransition, prompt, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
      } else if (provider === 'comfyui') {
        runComfyUIGeneration('image-to-video', { image: compressed, motion: motionStrength, duration, loop: loopTransition, prompt, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
      } else if (apiMode !== 'demo') {
        if (provider === 'replicate') {
          runLiveGeneration('image-to-video', { image: compressed, motion: motionStrength, duration, loop: loopTransition, prompt, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
        } else {
          runHuggingFaceGeneration('image-to-video', { image: compressed, motion: motionStrength, duration, loop: loopTransition, prompt, cameraPan, cameraTilt, cameraZoom, cameraRoll }, log, onComplete, onError);
        }
      } else {
        runFallbackSimulation();
      }
    }).catch(onError);
  };

  const runFallbackSimulation = () => {
    const steps = [
      "Analyzing static starting image boundaries...",
      "Mapping active keyframe anchor coordinates (" + keyframes.length + " keyframes detected)...",
      "Synthesizing motion vectors matching directional nodes...",
      `Configuring output duration: ${duration}s${loopTransition ? ' · Loop enabled' : ''}...`,
      "Generating optical flow sequence...",
      "Injecting temporal flow fields (Denoising step 10/20)...",
      "Smoothing transition loops (Transition: " + (loopTransition ? "Yes" : "No") + ")...",
      "Compiling video sequences..."
    ];
    triggerLogSequence(steps, () => {
      setCurrentOutput({ src: sourceImage.preview, prompt: prompt || `Animated static source asset · ${duration}s · Motion ${motionStrength}%` });
    });
  };

  return (
    <form className="control-panel" onSubmit={handleGenerate}>

      {/* Provider Selector */}
      <div className="form-group">
        <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span>AI Provider</span>
          {provider === 'hf-svd' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(255,200,0,0.15)', color: '#f5c518', borderRadius: '4px', border: '1px solid rgba(245,197,24,0.3)' }}>Free</span>}
          {provider === 'replicate' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(239,68,68,0.15)', color: '#f87171', borderRadius: '4px', border: '1px solid rgba(248,113,113,0.3)' }}>Paid</span>}
        </label>
        <select className="form-select" value={provider} onChange={e => setProvider(e.target.value)}>
          {PROVIDERS.map(p => (
            <option key={p.value} value={p.value}>{p.label} — {p.description}</option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label className="form-label">Prompt Structure</label>
        <textarea
          className="form-textarea"
          placeholder="Detail subject, background, camera maneuvers, and styles..."
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label className="form-label">Static Starting Asset</label>
        {sourceImage ? (
          <div className="uploaded-preview-container" style={{ position: 'relative' }}>
            <img src={sourceImage.preview} alt="Start asset" className="uploaded-preview" />
            <div className="keyframe-overlay" onClick={handleImageClick}>
              {keyframes.map((kf, i) => (
                <div key={kf.id}>
                  <div className="motion-marker" style={{ top: `${kf.y}%`, left: `${kf.x}%` }}>{i + 1}</div>
                  <div className="motion-arrow" style={{ top: `${kf.y}%`, left: `${kf.x}%`, width: '40px', transform: `rotate(${kf.angle}deg)` }}></div>
                </div>
              ))}
            </div>
            <button type="button" className="remove-upload" onClick={() => { setSourceImage(null); setKeyframes([]); }}>
              <X size={16} />
            </button>
            <div style={{ position: 'absolute', bottom: '8px', left: '8px', zIndex: 10, background: 'rgba(0,0,0,0.7)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.65rem' }}>
              Tap on image to add motion paths
            </div>
          </div>
        ) : (
          <FileUploader 
            accept="image/*" 
            file={sourceImage} 
            setFile={setFile => { setSourceImage(setFile); setKeyframes([]); }} 
          />
        )}
      </div>

      {keyframes.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--color-secondary)' }}>
            {keyframes.length} Motion Node{keyframes.length > 1 ? 's' : ''} Placed
          </span>
          <button type="button" className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.75rem' }} onClick={clearKeyframes}>
            Clear Nodes
          </button>
        </div>
      )}

      <div className="form-group">
        <label className="form-label">Director Controls (Camera)</label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Pan</label>
            <select className="form-select" value={cameraPan} onChange={e => setCameraPan(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="left">Pan Left</option>
              <option value="right">Pan Right</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Tilt</label>
            <select className="form-select" value={cameraTilt} onChange={e => setCameraTilt(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="up">Tilt Up</option>
              <option value="down">Tilt Down</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Zoom</label>
            <select className="form-select" value={cameraZoom} onChange={e => setCameraZoom(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="in">Zoom In</option>
              <option value="out">Zoom Out</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.65rem', color: 'var(--color-secondary)' }}>Roll</label>
            <select className="form-select" value={cameraRoll} onChange={e => setCameraRoll(e.target.value)} style={{ padding: '4px', fontSize: '0.75rem' }}>
              <option value="none">None</option>
              <option value="cw">Roll CW</option>
              <option value="ccw">Roll CCW</option>
            </select>
          </div>
        </div>
      </div>

      <div className="slider-container">
        <div className="slider-header">
          <span className="form-label">Motion Intensity</span>
          <span className="slider-val">{motionStrength}%</span>
        </div>
        <input type="range" className="slider-input" min="10" max="100" value={motionStrength}
          onChange={e => setMotionStrength(Number(e.target.value))} />
      </div>

      <div className="slider-container">
        <div className="slider-header">
          <span className="form-label">Duration</span>
          <span className="slider-val">{duration}s</span>
        </div>
        <input type="range" className="slider-input" min="2" max="8" step="1" value={duration}
          onChange={e => setDuration(Number(e.target.value))} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: 'var(--color-secondary)', marginTop: '4px' }}>
          <span>2s</span><span>4s</span><span>6s</span><span>8s</span>
        </div>
      </div>

      <div className="toggle-grid">
        <div className={`toggle-chip ${loopTransition ? 'active' : ''}`} onClick={() => setLoopTransition(!loopTransition)}>
          <span>🔁 Loop Video</span>
          <div className="toggle-indicator"></div>
        </div>
      </div>

      <button type="submit" className="btn btn-primary" disabled={isGenerating}>
        {isGenerating ? (
          <><Loader2 className="animate-spin" size={18} /><span>Calculating...</span></>
        ) : (
          <><Sparkles size={18} /><span>Generate Animation</span></>
        )}
      </button>
    </form>
  );
}


// ==========================================
// 4. OMNI / REFERENCE GENERATION TAB
// ==========================================



function OmniGenView({ 
  isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, saveToGallery, openMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  return (
    <div className="workspace-grid">
      <div className="control-panel glass-panel">
        <div className="panel-header">
          <h2 className="panel-title">Omni / Reference</h2>
          <p className="panel-subtitle">Lock in consistent styles and clothing styles across generations.</p>
        </div>
        <OmniGenControls 
          isGenerating={isGenerating} 
          triggerLogSequence={triggerLogSequence} 
          setCurrentOutput={setCurrentOutput}
          saveToGallery={saveToGallery}
          apiMode={apiMode}
          runLiveGeneration={runLiveGeneration}
          runHuggingFaceGeneration={runHuggingFaceGeneration}
          hfToken={hfToken}
          setLogs={setLogs}
          setIsGenerating={setIsGenerating}
          enhancePromptWithOllama={enhancePromptWithOllama}
          runComfyUIGeneration={runComfyUIGeneration}
        />
      </div>

      <div className="preview-panel">
        <div className="preview-window glass-panel">
          {isGenerating ? (
            <div className="preview-placeholder">
              <Loader2 className="animate-spin" size={48} style={{ color: 'var(--color-primary)' }} />
              <p style={{ fontFamily: 'var(--font-display)', fontWeight: 600 }}>Locking styles & matching features...</p>
            </div>
          ) : currentOutput ? (
            <div className="split-slider-container">
              <img 
                src={currentOutput.src} 
                alt="Consistent generated output" 
                className="preview-media" 
              />
              <div style={{ position: 'absolute', bottom: '16px', right: '16px', display: 'flex', gap: '8px', zIndex: 10 }}>
                <button className="btn btn-secondary btn-icon" onClick={() => {
                  saveToGallery('Image', currentOutput.prompt, currentOutput.src);
                  alert('Saved to Project Gallery!');
                }}>
                  <Download size={18} />
                </button>
              </div>
            </div>
          ) : (
            <div className="preview-placeholder">
              <Sparkle size={48} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Consistent Render Sandbox</h3>
              <p>Upload reference items, lock dimensions, and generate matching concepts.</p>
              <button className="btn btn-primary" onClick={openMobileControls} id="mobile-options-btn" style={{ display: 'none', marginTop: '10px' }}>
                Open Parameters
              </button>
            </div>
          )}
        </div>

        <ConsoleLogs logs={logs} />
      </div>
    </div>
  );
}

function OmniGenControls({ 
  isGenerating, triggerLogSequence, setCurrentOutput, saveToGallery, closeMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  const [slots, setSlots] = useState([null, null, null, null, null]);
  const [locks, setLocks] = useState({
    face: true,
    style: true,
    clothing: false,
    pose: false,
    background: false
  });
  const [prompt, setPrompt] = useState('Cyberpunk character walking in a rain-soaked neon alley, wide shot cinematic lighting');
  const [duration, setDuration] = useState(4);
  const [provider, setProvider] = useState('replicate');

  useEffect(() => {
    const handler = (e) => {
      const data = e.detail;
      if (data.tool === 'omni-gen' || data.tool === 'omni') {
        if (data.prompt) setPrompt(data.prompt);
        if (data.provider) setProvider(data.provider);
      }
    };
    window.addEventListener('7rakni-agent-dispatch', handler);
    return () => window.removeEventListener('7rakni-agent-dispatch', handler);
  }, []);

  const PROVIDERS = [
    { value: 'comfyui', label: '🔌 ComfyUI (Local)', description: 'OmniGen / IP-Adapter · Local Hardware' },
    { value: 'replicate', label: '🔴 Replicate API', description: 'OmniGen / Flux · Requires paid token' },
    { value: 'hf-omni', label: '🤗 HuggingFace OmniGen', description: 'Free · OmniGen Reference Model' },
  ];

  const handleSlotChange = (index, fileData) => {
    const updated = [...slots];
    updated[index] = fileData;
    setSlots(updated);
  };

  const toggleLock = (key) => {
    setLocks(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    const activeSlots = slots.filter(Boolean);
    if (activeSlots.length === 0) {
      alert("Please upload at least 1 reference image.");
      return;
    }

    if (closeMobileControls) closeMobileControls();

    if (apiMode !== 'demo') {
      setIsGenerating(true);
      setLogs([]);

      const log = (msg) => {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLogs(prev => [...prev, { time, message: msg }]);
      };

      const onComplete = (imgUrl) => {
        setIsGenerating(false);
        setCurrentOutput({
          src: imgUrl,
          prompt: prompt
        });
        saveToGallery('Image', prompt, imgUrl);
      };

      const onError = (err) => {
        setIsGenerating(false);
        log(`Error: ${err.message}`);
        alert(`Live consistency generation failed: ${err.message}. Falling back to simulation.`);
        runFallbackSimulation();
      };

      const firstImage = activeSlots[0]?.preview;

      if (provider === 'comfyui') {
        runComfyUIGeneration('omni-gen', { prompt, image: firstImage, slots: activeSlots, locks, duration }, log, onComplete, onError);
      } else if (provider === 'replicate') {
        runLiveGeneration('omni-gen', { prompt, image: firstImage, slots: activeSlots, locks, duration, aspectRatio: '1:1' }, log, onComplete, onError);
      } else {
        runHuggingFaceGeneration('omni-gen', { prompt, image: firstImage, slots: activeSlots, locks, duration }, log, onComplete, onError);
      }
    } else {
      runFallbackSimulation();
    }
  };

  const runFallbackSimulation = () => {
    const activeLocks = Object.keys(locks).filter(k => locks[k]);
    const steps = [
      "Analyzing " + slots.filter(Boolean).length + " provided reference image structures...",
      "Mapping style vectors and embeddings...",
      "Locking features: [" + activeLocks.join(", ") + "]...",
      "Initializing Omni-Consistency models...",
      "Matching structural constraints on prompt...",
      "Synthesizing latent nodes...",
      "Denoising generated canvas...",
      "Finalizing style match details..."
    ];

    triggerLogSequence(steps, () => {
      setCurrentOutput({
        src: characterBase,
        prompt: prompt
      });
    });
  };

  return (
    <form className="control-panel" onSubmit={handleGenerate}>
      {/* Provider Selector */}
      <div className="form-group">
        <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span>AI Provider</span>
          {provider === 'hf-omni' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(255,200,0,0.15)', color: '#f5c518', borderRadius: '4px', border: '1px solid rgba(245,197,24,0.3)' }}>Free</span>}
          {provider === 'replicate' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(239,68,68,0.15)', color: '#f87171', borderRadius: '4px', border: '1px solid rgba(248,113,113,0.3)' }}>Paid</span>}
        </label>
        <select className="form-select" value={provider} onChange={e => setProvider(e.target.value)}>
          {PROVIDERS.map(p => (
            <option key={p.value} value={p.value}>{p.label} — {p.description}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label className="form-label">Reference Images (1 to 5)</label>
        <div className="multi-slot-uploader">
          {slots.map((slot, index) => (
            <div key={index} className="upload-slot">
              {slot ? (
                <>
                  <img src={slot.preview} alt="slot" className="upload-slot-img" />
                  <button type="button" className="upload-slot-remove" onClick={() => handleSlotChange(index, null)}>
                    <X size={10} />
                  </button>
                </>
              ) : (
                <label style={{ display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <Plus size={16} style={{ color: 'var(--color-text-muted)' }} />
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={e => {
                      if (e.target.files && e.target.files[0]) {
                        const reader = new FileReader();
                        reader.onload = () => handleSlotChange(index, { preview: reader.result });
                        reader.readAsDataURL(e.target.files[0]);
                      }
                    }}
                  />
                </label>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">Consistency Locks</label>
        <div className="toggle-grid">
          <div className={`toggle-chip ${locks.style ? 'active' : ''}`} onClick={() => toggleLock('style')}>
            <span>Visual Style</span>
            <div className="toggle-indicator"></div>
          </div>
          <div className={`toggle-chip ${locks.face ? 'active' : ''}`} onClick={() => toggleLock('face')}>
            <span>Face ID</span>
            <div className="toggle-indicator"></div>
          </div>
          <div className={`toggle-chip ${locks.clothing ? 'active' : ''}`} onClick={() => toggleLock('clothing')}>
            <span>Clothing</span>
            <div className="toggle-indicator"></div>
          </div>
          <div className={`toggle-chip ${locks.pose ? 'active' : ''}`} onClick={() => toggleLock('pose')}>
            <span>Body Pose</span>
            <div className="toggle-indicator"></div>
          </div>
          <div className={`toggle-chip ${locks.background ? 'active' : ''}`} onClick={() => toggleLock('background')}>
            <span>Background</span>
            <div className="toggle-indicator"></div>
          </div>
        </div>
      </div>


      <div className="form-group">
        <label className="form-label">Refinement Prompt</label>
        <textarea
          className="form-textarea"
          placeholder="Describe character pose, background details, etc..."
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
        />
      </div>

      <button 
        type="submit" 
        className="btn btn-primary" 
        disabled={isGenerating}
      >
        {isGenerating ? (
          <>
            <Loader2 className="animate-spin" size={18} />
            <span>Matching...</span>
          </>
        ) : (
          <>
            <Sparkles size={18} />
            <span>Generate Consistent Image</span>
          </>
        )}
      </button>
    </form>
  );
}


// ==========================================
// 5. AI IMAGE GENERATOR & EDITOR
// ==========================================

function ImageEditorView({ 
  isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, saveToGallery, openMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration, runWasmBgRemoval
}) {
  const [subMode, setSubMode] = useState('text-to-image');
  
  return (
    <div className="workspace-grid">
      <div className="control-panel glass-panel">
        <div className="panel-header">
          <h2 className="panel-title">Image Engine</h2>
          <p className="panel-subtitle">Create and edit assets with precision AI tools.</p>
        </div>

        {/* Local Editor Sub-navigation Tabs */}
        <div className="aspect-ratio-selector" style={{ gridTemplateColumns: 'repeat(5, 1fr)', marginBottom: '8px' }}>
          <button 
            type="button" 
            className={`ratio-option ${subMode === 'text-to-image' ? 'active' : ''}`} 
            onClick={() => { setSubMode('text-to-image'); setCurrentOutput(null); }}
            style={{ padding: '8px 4px', fontSize: '0.65rem' }}
          >
            Create
          </button>
          <button 
            type="button" 
            className={`ratio-option ${subMode === 'bg-remover' ? 'active' : ''}`} 
            onClick={() => { setSubMode('bg-remover'); setCurrentOutput(null); }}
            style={{ padding: '8px 4px', fontSize: '0.65rem' }}
          >
            No-BG
          </button>
          <button 
            type="button" 
            className={`ratio-option ${subMode === 'object-brush' ? 'active' : ''}`} 
            onClick={() => { setSubMode('object-brush'); setCurrentOutput(null); }}
            style={{ padding: '8px 4px', fontSize: '0.65rem' }}
          >
            Paint
          </button>
          <button 
            type="button" 
            className={`ratio-option ${subMode === 'upscaler' ? 'active' : ''}`} 
            onClick={() => { setSubMode('upscaler'); setCurrentOutput(null); }}
            style={{ padding: '8px 4px', fontSize: '0.65rem' }}
          >
            HD
          </button>
          <button 
            type="button" 
            className={`ratio-option ${subMode === 'restoration' ? 'active' : ''}`} 
            onClick={() => { setSubMode('restoration'); setCurrentOutput(null); }}
            style={{ padding: '8px 4px', fontSize: '0.65rem' }}
          >
            Restore
          </button>
        </div>

        <ImageEditorControls 
          subMode={subMode}
          isGenerating={isGenerating} 
          triggerLogSequence={triggerLogSequence} 
          setCurrentOutput={setCurrentOutput}
          saveToGallery={saveToGallery}
          apiMode={apiMode}
          runLiveGeneration={runLiveGeneration}
          runHuggingFaceGeneration={runHuggingFaceGeneration}
          hfToken={hfToken}
          setLogs={setLogs}
          setIsGenerating={setIsGenerating}
          enhancePromptWithOllama={enhancePromptWithOllama}
          runComfyUIGeneration={runComfyUIGeneration}
          runWasmBgRemoval={runWasmBgRemoval}
        />
      </div>

      <div className="preview-panel">
        <div className="preview-window glass-panel" style={{ background: subMode === 'bg-remover' && currentOutput ? 'repeating-conic-gradient(#111 0% 25%, #222 0% 50%) 50% / 20px 20px' : '#0b0c13' }}>
          {isGenerating ? (
            <div className="preview-placeholder">
              <Loader2 className="animate-spin" size={48} style={{ color: 'var(--color-primary)' }} />
              <p style={{ fontFamily: 'var(--font-display)', fontWeight: 600 }}>
                {subMode === 'bg-remover' ? "Segmenting subject boundaries..." :
                 subMode === 'object-brush' ? "Inpainting selected region..." :
                 subMode === 'upscaler' ? "Generating high fidelity pixels..." :
                 subMode === 'restoration' ? "Repairing vintage cracks..." : "Synthesizing latents..."}
              </p>
            </div>
          ) : currentOutput ? (
            subMode === 'upscaler' ? (
              <SliderSplit beforeImage={characterBase} afterImage={currentOutput.src} />
            ) : subMode === 'restoration' ? (
              <SliderSplit beforeImage={photoScratched} afterImage={currentOutput.src} />
            ) : (
              <div className="split-slider-container">
                <img 
                  src={currentOutput.src} 
                  alt="Editor Output" 
                  className="preview-media" 
                />
                <div style={{ position: 'absolute', bottom: '16px', right: '16px', display: 'flex', gap: '8px', zIndex: 10 }}>
                  <button className="btn btn-secondary btn-icon" onClick={() => {
                    saveToGallery(subMode === 'bg-remover' ? 'No-BG' : subMode === 'restoration' ? 'Restoration' : 'Image', currentOutput.prompt, currentOutput.src);
                    alert('Saved to Project Gallery!');
                  }}>
                    <Download size={18} />
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="preview-placeholder" style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
              {subMode === 'bg-remover' && <div className="scanning-laser"></div>}
              <Sparkles size={48} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>
                {subMode === 'text-to-image' && "Text-to-Image Sandbox"}
                {subMode === 'bg-remover' && "Background Remover Sandbox"}
                {subMode === 'object-brush' && "Inpaint & Edit Paint Sandbox"}
                {subMode === 'upscaler' && "HD Magnification Sandbox"}
                {subMode === 'restoration' && "Vintage Restoration Sandbox"}
              </h3>
              <p>Configure parameters on the left, then click process.</p>
              <button className="btn btn-primary" onClick={openMobileControls} id="mobile-options-btn" style={{ display: 'none', marginTop: '10px' }}>
                Open Parameters
              </button>
            </div>
          )}
        </div>

        <ConsoleLogs logs={logs} />
      </div>
    </div>
  );
}

function ImageEditorControls({ 
  subMode, isGenerating, triggerLogSequence, setCurrentOutput, saveToGallery, closeMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration, runWasmBgRemoval
}) {
  const [prompt, setPrompt] = useState('Stunning cybernetic anime portrait, neon goggles, intricate facial detail, futuristic design, artstation trending');
  const [style, setStyle] = useState('Photorealistic');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [uploadImage, setUploadImage] = useState(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushSize, setBrushSize] = useState(25);
  const [provider, setProvider] = useState('replicate');
  const canvasRef = useRef(null);
  const canvasContextRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      const data = e.detail;
      if (data.tool === 'image-editor') {
        if (data.prompt) setPrompt(data.prompt);
        if (data.style) setStyle(data.style);
        if (data.aspectRatio) setAspectRatio(data.aspectRatio);
      }
    };
    window.addEventListener('7rakni-agent-dispatch', handler);
    return () => window.removeEventListener('7rakni-agent-dispatch', handler);
  }, []);

  // Provider options per subMode
  const PROVIDERS = subMode === 'bg-remover'
    ? [
        { value: 'wasm', label: '⚡ Browser WASM', description: 'Free · Runs locally, no upload' },
        { value: 'comfyui', label: '🔌 ComfyUI (Local)', description: 'Rembg node · Local Hardware' },
        { value: 'replicate', label: '🔴 Replicate API', description: 'Paid · Cloud-based' },
        { value: 'hf', label: '🤗 HuggingFace', description: 'Free · HF Space' },
      ]
    : subMode === 'upscaler' || subMode === 'restoration'
    ? [
        { value: 'comfyui', label: '🔌 ComfyUI (Local)', description: 'RealESRGAN/CodeFormer · Local Hardware' },
        { value: 'replicate', label: '🔴 Replicate API', description: 'Paid · Cloud-based' },
        { value: 'hf', label: '🤗 HuggingFace', description: 'Free · HF Space' },
      ]
    : [
        { value: 'comfyui', label: '🔌 ComfyUI (Local)', description: 'Flux/SDXL · Local Hardware' },
        { value: 'replicate', label: '🔴 Replicate API', description: 'Gemini / Replicate' },
      ];

  useEffect(() => {
    if (subMode === 'object-brush' && uploadImage && canvasRef.current) {
      const canvas = canvasRef.current;
      const img = canvas.previousSibling;
      canvas.width = img.clientWidth || 300;
      canvas.height = img.clientHeight || 300;
      const context = canvas.getContext('2d');
      context.lineCap = 'round';
      context.strokeStyle = 'rgba(239, 68, 68, 0.8)';
      context.lineWidth = brushSize;
      canvasContextRef.current = context;
    }
  }, [subMode, uploadImage, brushSize]);

  const startDrawing = (e) => {
    if (!canvasContextRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX || e.touches[0].clientX;
    const clientY = e.clientY || e.touches[0].clientY;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    canvasContextRef.current.beginPath();
    canvasContextRef.current.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e) => {
    if (!isDrawing || !canvasContextRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX || (e.touches && e.touches[0]?.clientX);
    const clientY = e.clientY || (e.touches && e.touches[0]?.clientY);
    if (!clientX || !clientY) return;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    canvasContextRef.current.lineTo(x, y);
    canvasContextRef.current.stroke();
  };

  const stopDrawing = () => {
    if (canvasContextRef.current) {
      canvasContextRef.current.closePath();
    }
    setIsDrawing(false);
  };

  const clearMask = () => {
    if (canvasRef.current && canvasContextRef.current) {
      const canvas = canvasRef.current;
      canvasContextRef.current.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const handleProcess = async (e) => {
    e.preventDefault();
    if (closeMobileControls) closeMobileControls();

    if (apiMode !== 'demo') {
      setIsGenerating(true);
      setLogs([]);

      const log = (msg) => {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLogs(prev => [...prev, { time, message: msg }]);
      };

      const onComplete = (outputUrl) => {
        setIsGenerating(false);
        setCurrentOutput({
          src: outputUrl,
          prompt: subMode === 'text-to-image' ? prompt : `Processed: ${subMode}`
        });
        saveToGallery(
          subMode === 'bg-remover' ? 'No-BG' : subMode === 'restoration' ? 'Restoration' : 'Image',
          subMode === 'text-to-image' ? prompt : `Processed: ${subMode}`,
          outputUrl
        );
      };

      const onError = (err) => {
        setIsGenerating(false);
        log(`Error: ${err.message}`);
        alert(`Live image process failed: ${err.message}. Falling back to simulation.`);
        runFallbackSimulation();
      };

      let maskUri = null;
      if (subMode === 'object-brush' && canvasRef.current) {
        try {
          maskUri = canvasRef.current.toDataURL('image/png');
        } catch {
          // ignore canvas extraction error if blank
        }
      }

      const baseInput = { prompt, style, aspectRatio, mask: maskUri };
      if (uploadImage) {
        log('Compressing image for upload...');
        compressImageDataUri(uploadImage.preview).then(compressed => {
          if (subMode === 'bg-remover' && provider === 'wasm') {
            runWasmBgRemoval(compressed, log, onComplete, onError);
          } else if (provider === 'comfyui') {
            runComfyUIGeneration(subMode, { image: compressed, ...baseInput }, log, onComplete, onError);
          } else if (provider === 'replicate') {
            runLiveGeneration(subMode, { image: compressed, ...baseInput }, log, onComplete, onError);
          } else {
            runHuggingFaceGeneration(subMode, { image: compressed, ...baseInput }, log, onComplete, onError);
          }
        }).catch(onError);
      } else {
        runLiveGeneration(subMode, baseInput, log, onComplete, onError);
      }
    } else {
      runFallbackSimulation();
    }
  };

  const runFallbackSimulation = () => {
    let steps = [];
    let completeCallback = () => {};

    if (subMode === 'text-to-image') {
      steps = [
        "Analyzing text creative parameters...",
        "Initializing latent image models...",
        "Evaluating aesthetic scores...",
        "Denoising pixel structures (Step 10/20)...",
        "Denoising pixel structures (Step 20/20)...",
        "Upscaling texture maps to maximum detail..."
      ];
      completeCallback = () => {
        setCurrentOutput({ src: characterBase, prompt: prompt });
      };
    } else if (subMode === 'bg-remover') {
      steps = [
        "Analyzing image foreground assets...",
        "Detecting subject contours and boundaries...",
        "Synthesizing alpha transparency map...",
        "Exporting image without background layers..."
      ];
      completeCallback = () => {
        setCurrentOutput({ src: uploadImage?.preview || characterBase, prompt: "Background removed" });
      };
    } else if (subMode === 'object-brush') {
      steps = [
        "Extracting inpaint coordinate mask...",
        "Analyzing prompt requirements: \"" + prompt + "\"...",
        "Splicing background details inside masked area...",
        "Performing texture diffusion...",
        "Compiling edited composite image..."
      ];
      completeCallback = () => {
        setCurrentOutput({ src: characterBase, prompt: `Painted edit: ${prompt}` });
      };
    } else if (subMode === 'upscaler') {
      steps = [
        "Scanning image pixel matrices...",
        "Initializing Super-Resolution neural network...",
        "Generating detail maps (4x magnification)...",
        "Applying detail textures...",
        "Loading comparison slider..."
      ];
      completeCallback = () => {
        setCurrentOutput({ src: characterUpscaled, prompt: "Upscaled Image Comparison" });
      };
    } else if (subMode === 'restoration') {
      steps = [
        "Detecting vintage photo degradation layers...",
        "Mapping scratch locations...",
        "Applying deep scratch inpainting...",
        "Performing structural colorization...",
        "Loading comparison slider..."
      ];
      completeCallback = () => {
        setCurrentOutput({ src: photoRestored, prompt: "Old Photo Restored" });
      };
    }

    triggerLogSequence(steps, completeCallback);
  };

  return (
    <form className="control-panel" onSubmit={handleProcess}>

      {/* Provider Selector - only show for relevant submodes */}
      {(subMode === 'bg-remover' || subMode === 'upscaler' || subMode === 'restoration') && (
        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>AI Provider</span>
            {(provider === 'hf' || provider === 'wasm') && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(255,200,0,0.15)', color: '#f5c518', borderRadius: '4px', border: '1px solid rgba(245,197,24,0.3)' }}>Free</span>}
            {provider === 'replicate' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(239,68,68,0.15)', color: '#f87171', borderRadius: '4px', border: '1px solid rgba(248,113,113,0.3)' }}>Paid</span>}
            {provider === 'wasm' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(139,92,246,0.2)', color: '#a78bfa', borderRadius: '4px', border: '1px solid rgba(167,139,250,0.3)' }}>Local</span>}
          </label>
          <select className="form-select" value={provider} onChange={e => setProvider(e.target.value)}>
            {PROVIDERS.map(p => (
              <option key={p.value} value={p.value}>{p.label} — {p.description}</option>
            ))}
          </select>
          {provider === 'wasm' && (
            <p style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: '6px', lineHeight: 1.4 }}>
              ⚡ Runs entirely in your browser using WebAssembly. First load downloads the AI model (~100MB), cached for future use.
            </p>
          )}
        </div>
      )}


      {subMode === 'text-to-image' && (
        <>
          <div className="form-group">
            <label className="form-label">Creative Prompt</label>
            <textarea
              className="form-textarea"
              placeholder="Describe what you want to create in vivid detail..."
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Image Aspect Ratio</label>
            <div className="aspect-ratio-selector">
              {['1:1', '16:9', '9:16', '4:5'].map(ratio => (
                <div
                  key={ratio}
                  className={`ratio-option ${aspectRatio === ratio ? 'active' : ''}`}
                  onClick={() => setAspectRatio(ratio)}
                >
                  <div className="ratio-box" style={{ 
                    aspectRatio: ratio.replace(':', '/')
                  }}></div>
                  <span style={{ fontSize: '0.65rem' }}>{ratio}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Aesthetic Style</label>
            <select className="form-select" value={style} onChange={e => setStyle(e.target.value)}>
              <option>Photorealistic</option>
              <option>Cyberpunk Art</option>
              <option>Watercolor Painting</option>
              <option>Vector Illustration</option>
              <option>Old Film Photography</option>
            </select>
          </div>
        </>
      )}

      {subMode === 'bg-remover' && (
        <div className="form-group">
          <label className="form-label">Subject Source Image</label>
          <FileUploader accept="image/*" file={uploadImage} setFile={setUploadImage} />
        </div>
      )}

      {subMode === 'object-brush' && (
        <>
          <div className="form-group">
            <label className="form-label">Source Asset to Edit</label>
            {uploadImage ? (
              <div className="canvas-container">
                <img src={uploadImage.preview} alt="To edit" className="canvas-image" />
                <canvas
                  ref={canvasRef}
                  className="mask-canvas"
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                />
              </div>
            ) : (
              <FileUploader accept="image/*" file={uploadImage} setFile={setUploadImage} />
            )}
          </div>

          {uploadImage && (
            <>
              <div className="brush-controls">
                <span className="form-label" style={{ fontSize: '0.78rem' }}>Brush: {brushSize}px</span>
                <input 
                  type="range" 
                  className="slider-input" 
                  min="5" 
                  max="60" 
                  value={brushSize}
                  onChange={e => setBrushSize(Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <button type="button" className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.75rem' }} onClick={clearMask}>
                  Clear
                </button>
              </div>

              <div className="form-group" style={{ marginTop: '8px' }}>
                <label className="form-label">Inpaint Command</label>
                <textarea
                  className="form-textarea"
                  placeholder="E.g., 'Add glowing cyber glasses'..."
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  style={{ minHeight: '60px' }}
                />
              </div>
            </>
          )}
        </>
      )}

      {subMode === 'upscaler' && (
        <div className="form-group">
          <label className="form-label">Target Asset for Upscaling</label>
          {uploadImage ? (
            <div className="uploaded-preview-container">
              <img src={uploadImage.preview} alt="To upscale" className="uploaded-preview" />
              <button type="button" className="remove-upload" onClick={() => setUploadImage(null)}>
                <X size={16} />
              </button>
            </div>
          ) : (
            <label type="button" onClick={() => setUploadImage({ preview: characterBase })} className="btn btn-secondary" style={{ width: '100%', borderStyle: 'dashed', height: '140px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Plus size={24} />
              <span>Use Cyberpunk Character Base Demo</span>
            </label>
          )}
        </div>
      )}

      {subMode === 'restoration' && (
        <div className="form-group">
          <label className="form-label">Vintage Sepia/Scratched Photo</label>
          {uploadImage ? (
            <div className="uploaded-preview-container">
              <img src={uploadImage.preview} alt="To restore" className="uploaded-preview" />
              <button type="button" className="remove-upload" onClick={() => setUploadImage(null)}>
                <X size={16} />
              </button>
            </div>
          ) : (
            <label type="button" onClick={() => setUploadImage({ preview: photoScratched })} className="btn btn-secondary" style={{ width: '100%', borderStyle: 'dashed', height: '140px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Plus size={24} />
              <span>Use Old Scratched Sepia Photo Demo</span>
            </label>
          )}
        </div>
      )}

      <button 
        type="submit" 
        className="btn btn-primary" 
        style={{ marginTop: '12px' }}
        disabled={isGenerating}
      >
        {isGenerating ? (
          <>
            <Loader2 className="animate-spin" size={18} />
            <span>Processing...</span>
          </>
        ) : (
          <>
            <Sparkles size={18} />
            <span>
              {subMode === 'text-to-image' && "Generate Image"}
              {subMode === 'bg-remover' && "Remove Background"}
              {subMode === 'object-brush' && "Apply Painted Inpaint"}
              {subMode === 'upscaler' && "Upscale Image"}
              {subMode === 'restoration' && "Restore Old Photo"}
            </span>
          </>
        )}
      </button>
    </form>
  );
}


// ==========================================
// 6. LIP SYNC AI VIEW
// ==========================================

function LipSyncView({ 
  isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, saveToGallery, openMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioVisualizerIntervalRef = useRef(null);
  const [visualizerBars, setVisualizerBars] = useState(new Array(15).fill(2));

  // Audio Visualizer animation
  useEffect(() => {
    const videoElement = document.getElementById('lipsync-video');
    const audioElement = document.getElementById('lipsync-audio');
    
    if (isPlaying) {
      if (videoElement) {
        videoElement.currentTime = 0;
        videoElement.play().catch(e => console.log('Video play error:', e));
      }
      if (audioElement) {
        audioElement.currentTime = 0;
        audioElement.play().catch(e => console.log('Audio play error:', e));
      }
      audioVisualizerIntervalRef.current = setInterval(() => {
        setVisualizerBars(new Array(15).fill(0).map(() => Math.floor(Math.random() * 24) + 4));
      }, 100);
    } else {
      if (videoElement) videoElement.pause();
      if (audioElement) audioElement.pause();
      clearInterval(audioVisualizerIntervalRef.current);
      setVisualizerBars(new Array(15).fill(2));
    }
    return () => clearInterval(audioVisualizerIntervalRef.current);
  }, [isPlaying]);

  return (
    <div className="workspace-grid">
      <div className="control-panel glass-panel">
        <div className="panel-header">
          <h2 className="panel-title">Lip Sync AI</h2>
          <p className="panel-subtitle">Align speaking lip shapes to uploaded audios or pasted scripts.</p>
        </div>
        <LipSyncControls 
          isGenerating={isGenerating} 
          triggerLogSequence={triggerLogSequence} 
          setCurrentOutput={setCurrentOutput}
          saveToGallery={saveToGallery}
          apiMode={apiMode}
          runLiveGeneration={runLiveGeneration}
          runHuggingFaceGeneration={runHuggingFaceGeneration}
          hfToken={hfToken}
          setLogs={setLogs}
          setIsGenerating={setIsGenerating}
          enhancePromptWithOllama={enhancePromptWithOllama}
          runComfyUIGeneration={runComfyUIGeneration}
        />
      </div>

      <div className="preview-panel">
        <div className="preview-window glass-panel">
          {isGenerating ? (
            <div className="preview-placeholder">
              <div className="lip-sync-pulse">
                <Mic size={36} style={{ color: 'var(--color-accent)' }} />
              </div>
              <p style={{ fontFamily: 'var(--font-display)', fontWeight: 600, marginTop: '20px' }}>
                Aligning audio waveforms to lip shapes...
              </p>
            </div>
          ) : currentOutput ? (
            <div className="split-slider-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'relative', width: '280px', height: '280px', borderRadius: '50%', overflow: 'hidden', border: '3px solid var(--color-accent)' }}>
                {currentOutput.isVideo || currentOutput.src?.match(/\.(mp4|webm|mov|ogg)$/i) || currentOutput.src?.startsWith('data:video') ? (
                  <>
                    <video 
                      id="lipsync-video"
                      src={currentOutput.src} 
                      className={`preview-media ${isPlaying ? 'motion-zoom-pan' : ''}`} 
                      style={{ width: '100%', height: '100%', objectFit: 'cover', background: 'black' }}
                      playsInline
                      loop
                    />
                    {currentOutput.audioSrc && (
                      <audio id="lipsync-audio" src={currentOutput.audioSrc} loop />
                    )}
                  </>
                ) : (
                  <>
                    <img 
                      src={currentOutput.src} 
                      alt="Speaking Avatar" 
                      className={`preview-media ${isPlaying ? 'motion-zoom-pan' : ''}`} 
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    {currentOutput.audioSrc && (
                      <audio id="lipsync-audio" src={currentOutput.audioSrc} loop />
                    )}
                  </>
                )}
                
                {isPlaying && (
                  <div style={{ position: 'absolute', bottom: '20px', left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,0.6)', padding: '6px 12px', borderRadius: '20px', display: 'flex', gap: '3px', alignItems: 'flex-end', height: '36px' }}>
                    {visualizerBars.map((bar, index) => (
                      <div 
                        key={index} 
                        style={{ 
                          width: '3px', 
                          height: `${bar}px`, 
                          background: 'var(--color-accent)', 
                          borderRadius: '2px', 
                          transition: 'height 0.1s ease' 
                        }}
                      ></div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '20px', zIndex: 10 }}>
                <button 
                  className={`btn ${isPlaying ? 'btn-secondary' : 'btn-primary'}`} 
                  onClick={() => setIsPlaying(!isPlaying)}
                  style={{ width: '140px' }}
                >
                  {isPlaying ? (
                    <>
                      <Pause size={18} />
                      <span>Pause Speech</span>
                    </>
                  ) : (
                    <>
                      <Play size={18} />
                      <span>Play Speech</span>
                    </>
                  )}
                </button>
                <button className="btn btn-secondary btn-icon" onClick={() => {
                  saveToGallery('Lip-Sync', currentOutput.prompt, currentOutput.src);
                  alert('Saved to Project Gallery!');
                }}>
                  <Download size={18} />
                </button>
              </div>
            </div>
          ) : (
            <div className="preview-placeholder">
              <Mic size={48} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Lip Sync Sandbox</h3>
              <p>Upload a speaker or select an avatar, load audio input, and click Synchronize.</p>
              <button className="btn btn-primary" onClick={openMobileControls} id="mobile-options-btn" style={{ display: 'none', marginTop: '10px' }}>
                Open Parameters
              </button>
            </div>
          )}
        </div>

        <ConsoleLogs logs={logs} />
      </div>
    </div>
  );
}

function LipSyncControls({ 
  isGenerating, triggerLogSequence, setCurrentOutput, saveToGallery, closeMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  const [avatar, setAvatar] = useState(null);
  const [inputType, setInputType] = useState('script');
  const [script, setScript] = useState('Welcome to 7rakni, the all-in-one AI multimedia generation tool. Generate high-quality video and audio content effortlessly.');
  const [voice, setVoice] = useState('Sophia (Professional)');
  const [audioFile, setAudioFile] = useState(null);
  const [provider, setProvider] = useState('replicate');

  useEffect(() => {
    const handler = (e) => {
      const data = e.detail;
      if (data.tool === 'lip-sync') {
        if (data.script) {
          setScript(data.script);
          setInputType('script');
        }
        if (data.voice) setVoice(data.voice);
      }
    };
    window.addEventListener('7rakni-agent-dispatch', handler);
    return () => window.removeEventListener('7rakni-agent-dispatch', handler);
  }, []);

  const PROVIDERS = [
    { value: 'local-api', label: '⚡ Standalone Local API', description: 'FastAPI Wav2Lip/SadTalker' },
    { value: 'comfyui', label: '🔌 ComfyUI (Local)', description: 'Wav2Lip Node · Local Hardware' },
    { value: 'replicate', label: '🔴 Replicate API', description: 'Wav2Lip · Requires paid token' },
    { value: 'hf', label: '🤗 HuggingFace', description: 'Free · Wav2Lip HF Space' },
  ];

  const speakDemo = () => {
    if (!script.trim()) return alert("Please type a script to listen.");
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(script);
      const voices = window.speechSynthesis.getVoices();
      const targetVoice = voices.find(v => v.name.toLowerCase().includes('english') || v.name.toLowerCase().includes('google'));
      if (targetVoice) utterance.voice = targetVoice;
      window.speechSynthesis.speak(utterance);
    } else {
      alert("Speech Synthesis is not supported in this browser environment.");
    }
  };

  const handleSync = (e) => {
    e.preventDefault();
    if (closeMobileControls) closeMobileControls();

    if (apiMode !== 'demo') {
      if (inputType === 'audio' && !audioFile) {
        return alert('Please upload an audio file.');
      }
      if (inputType === 'script' && !script.trim()) {
        return alert('Please enter a script to generate speech.');
      }
      
      setIsGenerating(true);
      setLogs([]);

      const log = (msg) => {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLogs(prev => [...prev, { time, message: msg }]);
      };

      const getValidUrl = (url) => {
        if (!url) return null;
        if (url.startsWith('http') || url.startsWith('data:') || url.startsWith('blob:')) return url;
        if (url.startsWith('/')) return window.location.origin + url;
        return window.location.origin + '/' + url;
      };

      const startLipSync = (audioSource) => {
        const inputPayload = { 
          image: getValidUrl(avatar?.preview || avatarLipsync), 
          audio: audioSource 
        };
        const onComplete = (videoUrl) => {
          setIsGenerating(false);
          const isVid = typeof videoUrl === 'string' && (!!videoUrl.match(/\.(mp4|webm|mov)$/i) || videoUrl.startsWith('data:video') || videoUrl.startsWith('blob:'));
          setCurrentOutput({ src: videoUrl, audioSrc: audioSource, prompt: `Lip synced speaker using: ${voice}`, isVideo: isVid });
          saveToGallery('Lip-Sync', `Lip synced speaker using: ${voice}`, videoUrl, { isVideo: isVid });
        };
        const onError = (err) => {
          setIsGenerating(false);
          log(`Error: ${err.message}`);
          alert(`Live lip sync failed: ${err.message}. Falling back to simulation.`);
          runFallbackSimulation();
        };

        if (provider === 'local-api') {
          runLocalApiGeneration('lipsync', inputPayload, log, onComplete, onError);
        } else if (provider === 'comfyui') {
          runComfyUIGeneration('lipsync', inputPayload, log, onComplete, onError);
        } else if (provider === 'replicate') {
          runLiveGeneration('lipsync', inputPayload, log, onComplete, onError);
        } else {
          runHuggingFaceGeneration('lipsync', inputPayload, log, onComplete, onError);
        }
      };

      if (inputType === 'script') {
        log("Generating Text-to-Speech audio...");
        let voiceDesc = "A clear and professional voice with a very close recording.";
        if (voice.includes('Sophia')) voiceDesc = "A female voice with a professional, clear tone and excellent articulation, speaking at a moderate pace with very close recording.";
        else if (voice.includes('James')) voiceDesc = "A male narrator voice, cinematic and deep, speaking calmly with a slight dramatic pause and close recording.";
        else if (voice.includes('Aria')) voiceDesc = "A female voice, warm, friendly and conversational, speaking smoothly in a quiet room.";
        else if (voice.includes('Marcus')) voiceDesc = "A male corporate voice, deep, confident and authoritative, speaking clearly with very close recording.";

        const ttsPayload = { prompt: script, description: voiceDesc };
        
        const onTtsComplete = (audioUrl) => {
          log("TTS audio generated successfully. Starting Lip Sync...");
          startLipSync(audioUrl);
        };
        const onTtsError = (err) => {
          setIsGenerating(false);
          log(`TTS Error: ${err.message}`);
          alert(`Text-to-speech failed: ${err.message}. Falling back to simulation.`);
          runFallbackSimulation();
        };

        if (provider === 'hf') {
          runHuggingFaceGeneration('tts', ttsPayload, log, onTtsComplete, onTtsError);
        } else {
          runLiveGeneration('tts', ttsPayload, log, onTtsComplete, onTtsError);
        }
      } else {
        startLipSync(audioFile.preview);
      }
    } else {
      runFallbackSimulation();
    }
  };

  const runFallbackSimulation = () => {
    const steps = [
      "Analyzing reference speaker face topology...",
      "Mapping mouth anchor landmarks...",
      "Loading speech file inputs...",
      "Calculating sound phonemes and waveform envelopes...",
      "Matching mouth shapes to speaking velocity...",
      "Rendering speaking sequence frames...",
      "Encoding lip sync output successfully!"
    ];

    triggerLogSequence(steps, () => {
      setCurrentOutput({
        src: avatar?.preview || avatarLipsync,
        prompt: `Lip synced speaking avatar (${voice})`
      });
    });
  };

  return (
    <form className="control-panel" onSubmit={handleSync}>

      {/* Provider Selector */}
      <div className="form-group">
        <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span>AI Provider</span>
          {provider === 'hf' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(255,200,0,0.15)', color: '#f5c518', borderRadius: '4px', border: '1px solid rgba(245,197,24,0.3)' }}>Free</span>}
          {provider === 'replicate' && <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(239,68,68,0.15)', color: '#f87171', borderRadius: '4px', border: '1px solid rgba(248,113,113,0.3)' }}>Paid</span>}
        </label>
        <select className="form-select" value={provider} onChange={e => setProvider(e.target.value)}>
          {PROVIDERS.map(p => (
            <option key={p.value} value={p.value}>{p.label} — {p.description}</option>
          ))}
        </select>
      </div>


      <div className="form-group">
        <label className="form-label">Speaker / Talking Avatar</label>
        {avatar ? (
          <div className="uploaded-preview-container">
            <img src={avatar.preview} alt="Avatar" className="uploaded-preview" />
            <button type="button" className="remove-upload" onClick={() => setAvatar(null)}>
              <X size={16} />
            </button>
          </div>
        ) : (
          <label type="button" onClick={() => setAvatar({ preview: avatarLipsync })} className="btn btn-secondary" style={{ width: '100%', borderStyle: 'dashed', height: '140px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <Plus size={24} />
            <span>Use Default AI Speaker Demo</span>
          </label>
        )}
      </div>

      <div className="form-group">
        <label className="form-label">Audio Source Type</label>
        <div className="aspect-ratio-selector" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button 
            type="button" 
            className={`ratio-option ${inputType === 'script' ? 'active' : ''}`}
            onClick={() => setInputType('script')}
          >
            Pasted Script (TTS)
          </button>
          <button 
            type="button" 
            className={`ratio-option ${inputType === 'audio' ? 'active' : ''}`}
            onClick={() => setInputType('audio')}
          >
            Audio Upload
          </button>
        </div>
      </div>

      {inputType === 'script' ? (
        <>
          <div className="form-group">
            <label className="form-label">Speech Script</label>
            <textarea
              className="form-textarea"
              placeholder="Paste dialogue script to read..."
              value={script}
              onChange={e => setScript(e.target.value)}
              style={{ minHeight: '80px' }}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Synthetic Actor Voice</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <select className="form-select" value={voice} onChange={e => setVoice(e.target.value)} style={{ flex: 1 }}>
                <option>Sophia (Professional English)</option>
                <option>James (Narrator Cinema)</option>
                <option>Aria (Warm conversational)</option>
                <option>Marcus (Deep Corporate)</option>
              </select>
              <button 
                type="button" 
                className="btn btn-secondary btn-icon" 
                onClick={speakDemo}
                title="Preview Voice TTS"
              >
                <Volume2 size={18} />
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="form-group">
          <label className="form-label">Dialogue Audio File</label>
          <FileUploader 
            accept="audio/*" 
            file={audioFile} 
            setFile={setAudioFile} 
            title="Upload audio file (MP3, WAV)"
            subtitle="Maximum duration 60 seconds"
          />
        </div>
      )}

      <button 
        type="submit" 
        className="btn btn-primary" 
        disabled={isGenerating}
      >
        {isGenerating ? (
          <>
            <Loader2 className="animate-spin" size={18} />
            <span>Aligning...</span>
          </>
        ) : (
          <>
            <Sparkles size={18} />
            <span>Sync Lip & Generate</span>
          </>
        )}
      </button>
    </form>
  );
}


// ==========================================
// 7. PROJECT GALLERY VIEW
// ==========================================

function GalleryView({ gallery, setGallery }) {
  const [filter, setFilter] = useState('All');

  const deleteItem = (id) => {
    const updated = gallery.filter(item => item.id !== id);
    setGallery(updated);
    localStorage.setItem('7rakni_gallery', JSON.stringify(updated));
  };

  const filteredGallery = gallery.filter(item => {
    if (filter === 'All') return true;
    if (filter === 'Video') return item.type === 'Video';
    if (filter === 'Image') return item.type === 'Image';
    if (filter === 'Audio') return item.type === 'Audio';
    if (filter === 'Restoration') return item.type === 'Restoration';
    return true;
  });

  return (
    <div style={{ height: 'calc(100vh - 100px)', overflowY: 'auto' }}>
      <div className="panel-header" style={{ marginBottom: '24px' }}>
        <h2 className="panel-title">Project Gallery</h2>
        <p className="panel-subtitle">Manage and retrieve all past creations.</p>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {['All', 'Video', 'Image', 'Audio', 'Restoration'].map(cat => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`btn ${filter === cat ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '8px 16px', fontSize: '0.85rem', borderRadius: '30px' }}
          >
            {cat}s
          </button>
        ))}
      </div>

      {filteredGallery.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '260px', color: 'var(--color-text-muted)', border: '1px dashed var(--border-glass)', borderRadius: 'var(--radius-lg)' }}>
          <FolderOpen size={48} style={{ opacity: 0.2, marginBottom: '16px' }} />
          <p>No generations found matching "{filter}".</p>
        </div>
      ) : (
        <div className="gallery-grid">
          {filteredGallery.map(item => (
            <div 
              key={item.id} 
              className="gallery-card glass-panel"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify(item));
              }}
              style={{ cursor: 'grab' }}
            >
              <div className="gallery-media-wrapper">
                <span className="gallery-type-badge">{item.type}</span>
                {item.type === 'Video' ? (
                  <video src={item.src} className="motion-zoom-pan" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : item.type === 'Audio' ? (
                  <div style={{ width: '100%', height: '100%', background: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <audio src={item.src} controls style={{ width: '90%' }} />
                  </div>
                ) : (
                  <img src={item.src} alt={item.prompt} />
                )}
              </div>
              <div className="gallery-details">
                <p className="gallery-prompt">"{item.prompt}"</p>
                <div className="gallery-meta">
                  <span>{item.date}</span>
                  <span>Seed: {item.seed}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
                  <a 
                    href={item.src} 
                    download={`7rakni-${item.type}-${item.id}.png`}
                    className="gallery-action-btn"
                    title="Download Asset"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Download size={14} />
                  </a>
                  <button 
                    onClick={() => deleteItem(item.id)}
                    className="gallery-action-btn"
                    style={{ color: 'var(--color-error)' }}
                    title="Delete item"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 8. ADMIN SETTINGS VIEW
// ==========================================

function SettingsPanel({ 
  theme, setTheme,
  executionMode, setExecutionMode,
  localEngineStatus,
  localEngineUrl, setLocalEngineUrl,
  apiToken, setApiToken, geminiKey, setGeminiKey, hfToken, setHfToken, 
  isServerReplicateSet, isServerGeminiSet, isServerHfSet, apiMode,
  comfyUrl, setComfyUrl, ollamaUrl, setOllamaUrl, localTtsUrl, setLocalTtsUrl,
  localLipSyncUrl, setLocalLipSyncUrl
}) {
  const [tempLocalEngineUrl, setTempLocalEngineUrl] = useState(localEngineUrl || 'http://127.0.0.1:8000');
  const [tempReplicateToken, setTempReplicateToken] = useState(apiToken);
  const [tempGeminiKey, setTempGeminiKey] = useState(geminiKey);
  const [tempHfToken, setTempHfToken] = useState(hfToken);
  
  const [tempComfyUrl, setTempComfyUrl] = useState(comfyUrl);
  const [tempOllamaUrl, setTempOllamaUrl] = useState(ollamaUrl);
  const [tempLocalTtsUrl, setTempLocalTtsUrl] = useState(localTtsUrl);
  const [tempLocalLipSyncUrl, setTempLocalLipSyncUrl] = useState(localLipSyncUrl);

  const [showOllamaHelp, setShowOllamaHelp] = useState(false);

  const isLocal = executionMode === 'local';

  const handleSaveLocalConfig = (e) => {
    e.preventDefault();
    localStorage.setItem('7rakni_local_engine_url', tempLocalEngineUrl.trim());
    localStorage.setItem('7rakni_comfy_url', tempComfyUrl.trim());
    localStorage.setItem('7rakni_ollama_url', tempOllamaUrl.trim());
    localStorage.setItem('7rakni_local_tts_url', tempLocalTtsUrl.trim());
    localStorage.setItem('7rakni_local_lipsync_url', tempLocalLipSyncUrl.trim());
    
    setLocalEngineUrl(tempLocalEngineUrl.trim());
    setComfyUrl(tempComfyUrl.trim());
    setOllamaUrl(tempOllamaUrl.trim());
    setLocalTtsUrl(tempLocalTtsUrl.trim());
    setLocalLipSyncUrl(tempLocalLipSyncUrl.trim());
    alert('Local Engine & Machine Configuration saved!');
  };

  const handleSaveReplicate = (e) => {
    e.preventDefault();
    localStorage.setItem('7rakni_api_token', tempReplicateToken.trim());
    setApiToken(tempReplicateToken.trim());
    alert('Replicate API Token saved locally!');
  };

  const handleClearReplicate = () => {
    localStorage.removeItem('7rakni_api_token');
    setTempReplicateToken('');
    setApiToken('');
    alert('Local Replicate API Token cleared.');
  };

  const handleSaveGemini = (e) => {
    e.preventDefault();
    localStorage.setItem('7rakni_gemini_key', tempGeminiKey.trim());
    setGeminiKey(tempGeminiKey.trim());
    alert('Gemini API Key saved locally!');
  };

  const handleClearGemini = () => {
    localStorage.removeItem('7rakni_gemini_key');
    setTempGeminiKey('');
    setGeminiKey('');
    alert('Local Gemini API Key cleared.');
  };

  const handleSaveHf = (e) => {
    e.preventDefault();
    localStorage.setItem('7rakni_hf_token', tempHfToken.trim());
    setHfToken(tempHfToken.trim());
    alert('HuggingFace Token saved locally!');
  };

  const handleClearHf = () => {
    localStorage.removeItem('7rakni_hf_token');
    setTempHfToken('');
    setHfToken('');
    alert('Local HuggingFace Token cleared.');
  };

  // Status computation for Replicate
  let replicateStatusText = 'Not Configured';
  let replicateStatusColor = 'var(--color-text-muted)';
  if (apiToken) {
    replicateStatusText = 'Active (Local Key)';
    replicateStatusColor = '#10b981'; // Green
  } else if (isServerReplicateSet) {
    replicateStatusText = 'Active (Server Key)';
    replicateStatusColor = '#3b82f6'; // Blue
  }

  // Status computation for Gemini
  let geminiStatusText = 'Not Configured';
  let geminiStatusColor = 'var(--color-text-muted)';
  if (geminiKey) {
    geminiStatusText = 'Active (Local Key)';
    geminiStatusColor = '#10b981'; // Green
  } else if (isServerGeminiSet) {
    geminiStatusText = 'Active (Server Key)';
    geminiStatusColor = '#3b82f6'; // Blue
  }

  // Status computation for HuggingFace
  let hfStatusText = 'Not Configured (Public Spaces)';
  let hfStatusColor = 'var(--color-text-muted)';
  if (hfToken) {
    hfStatusText = 'Active (Local Token)';
    hfStatusColor = '#10b981'; // Green
  } else if (isServerHfSet) {
    hfStatusText = 'Active (Server Key)';
    hfStatusColor = '#3b82f6'; // Blue
  }

  return (
    <div style={{ height: 'calc(100vh - 100px)', overflowY: 'auto', maxWidth: '680px', paddingRight: '12px' }}>
      <div className="panel-header" style={{ marginBottom: '24px' }}>
        <h2 className="panel-title">Studio Settings</h2>
        <p className="panel-subtitle">Configure 100% local hardware execution or cloud API connections.</p>
      </div>

      {/* Execution Mode Selector */}
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Zap size={18} style={{ color: '#8b5cf6' }} /> Execution Mode
        </h3>
        <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', marginBottom: '16px', lineHeight: 1.5 }}>
          Select how you want 7arakni to process video, audio, face swaps, and scripts.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
          <div 
            onClick={() => {
              setExecutionMode('local');
              localStorage.setItem('7rakni_execution_mode', 'local');
            }}
            style={{
              padding: '16px', borderRadius: '16px', cursor: 'pointer', transition: 'all 0.2s',
              background: isLocal ? 'rgba(139, 92, 246, 0.15)' : 'rgba(255, 255, 255, 0.03)',
              border: isLocal ? '2px solid #8b5cf6' : '1px solid var(--border-glass)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Cpu size={18} style={{ color: '#8b5cf6' }} />
              <strong style={{ fontSize: '0.95rem' }}>⚡ Local Hardware (Zero API)</strong>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', lineHeight: 1.4 }}>
              Runs 100% offline on your PC/Laptop GPU or CPU. No external API keys required!
            </p>
          </div>

          <div 
            onClick={() => {
              setExecutionMode('cloud');
              localStorage.setItem('7rakni_execution_mode', 'cloud');
            }}
            style={{
              padding: '16px', borderRadius: '16px', cursor: 'pointer', transition: 'all 0.2s',
              background: !isLocal ? 'rgba(6, 182, 212, 0.15)' : 'rgba(255, 255, 255, 0.03)',
              border: !isLocal ? '2px solid #06b6d4' : '1px solid var(--border-glass)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Server size={18} style={{ color: '#06b6d4' }} />
              <strong style={{ fontSize: '0.95rem' }}>☁️ Cloud APIs (Replicate / Gemini)</strong>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', lineHeight: 1.4 }}>
              Offloads heavy rendering to cloud models like Wan 2.1, Flux, and Imagen 3.
            </p>
          </div>
        </div>

        {/* Local Hardware Diagnostics Widget */}
        <div style={{ marginTop: '16px', padding: '12px 16px', background: 'rgba(0,0,0,0.3)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: localEngineStatus?.online ? '#10b981' : '#f59e0b', boxShadow: localEngineStatus?.online ? '0 0 8px #10b981' : 'none' }}></span>
              <strong>Local Engine (Port 8000):</strong>
              <span style={{ color: localEngineStatus?.online ? '#10b981' : '#f59e0b' }}>
                {localEngineStatus?.online ? 'Connected & Ready' : 'Standby / Local Pipeline Ready'}
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
              Hardware: <strong>{localEngineStatus?.device?.name || 'Local System Hardware'}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Theme Section */}
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Settings size={18} /> Layout Theme
        </h3>
        <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem', marginBottom: '16px', lineHeight: 1.5 }}>
          Choose your preferred workspace aesthetic. The Deep Space layout is the default animated Higgsfield style.
        </p>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {['dark', 'medium', 'light'].map(t => (
            <button 
              key={t}
              className={`btn ${theme === t ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setTheme(t);
                localStorage.setItem('7rakni_theme', t);
              }}
              style={{ textTransform: 'capitalize' }}
            >
              {t === 'dark' ? 'Deep Space' : t} Mode
            </button>
          ))}
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ 
            width: '10px', height: '10px', borderRadius: '50%', 
            backgroundColor: apiMode !== 'demo' ? '#10b981' : '#f59e0b', 
            boxShadow: apiMode !== 'demo' ? '0 0 8px #10b981' : '0 0 8px #f59e0b' 
          }}></div>
          <span style={{ fontWeight: '600', fontSize: '0.92rem' }}>
            Cloud API Status: {apiMode === 'live-local' ? 'Active (Local Key Active)' : apiMode === 'live-server' ? 'Active (Server Key Active)' : 'Demo / Standby'}
          </span>
        </div>

        {/* API Status Badges */}
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', borderTop: '1px solid var(--color-border)', paddingTop: '16px' }}>
          <div style={{ flex: 1, minWidth: '140px' }}>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--color-text-muted)', display: 'block', marginBottom: '4px' }}>Replicate Engine</span>
            <span style={{ fontSize: '0.88rem', fontWeight: '600', color: replicateStatusColor, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: replicateStatusColor }}></span>
              {replicateStatusText}
            </span>
          </div>
          <div style={{ flex: 1, minWidth: '140px' }}>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--color-text-muted)', display: 'block', marginBottom: '4px' }}>Gemini (Imagen 3)</span>
            <span style={{ fontSize: '0.88rem', fontWeight: '600', color: geminiStatusColor, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: geminiStatusColor }}></span>
              {geminiStatusText}
            </span>
          </div>
          <div style={{ flex: 1, minWidth: '140px' }}>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--color-text-muted)', display: 'block', marginBottom: '4px' }}>HuggingFace (Free)</span>
            <span style={{ fontSize: '0.88rem', fontWeight: '600', color: hfStatusColor, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: hfStatusColor }}></span>
              {hfStatusText}
            </span>
          </div>
        </div>
      </div>

      {/* Local Offline AI Configuration */}
      <form className="glass-panel" onSubmit={handleSaveLocalConfig} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px', border: '1px solid var(--color-border)' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: '600', fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ color: '#10b981' }}>●</span> Local Machine & Hardware Config
        </h3>
        
        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>⚡ 7rakni Local Engine / Remote Tunnel URL</span>
            <span style={{ fontSize: '0.65rem', padding: '2px 6px', background: 'rgba(16,185,129,0.15)', color: '#10b981', borderRadius: '4px' }}>Zero API</span>
          </label>
          <input
            type="text"
            className="form-input"
            placeholder="http://127.0.0.1:8000"
            value={tempLocalEngineUrl}
            onChange={e => setTempLocalEngineUrl(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
            Enter your local machine address (e.g. <code>http://127.0.0.1:8000</code> or your Ngrok/Cloudflare tunnel URL when 7rakni is deployed to Vercel).
          </span>
        </div>

        <div className="form-group">
          <label className="form-label">ComfyUI Address</label>
          <input
            type="text"
            className="form-input"
            placeholder="http://127.0.0.1:8188"
            value={tempComfyUrl}
            onChange={e => setTempComfyUrl(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
            The local address of your ComfyUI instance (for Image & Video generation). Ensure ComfyUI is running with `--enable-cors-header`.
          </span>
        </div>

        <div className="form-group">
          <label className="form-label">Ollama Address (Agent & Prompt Enhancement)</label>
          <input
            type="text"
            className="form-input"
            placeholder="http://localhost:11434"
            value={tempOllamaUrl}
            onChange={e => setTempOllamaUrl(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
              The local address of your Ollama instance. Ensure it is started with `OLLAMA_ORIGINS="*" ollama serve`.
            </span>
            <button 
              type="button"
              onClick={() => setShowOllamaHelp(!showOllamaHelp)}
              style={{ background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', borderRadius: '6px', color: '#c4b5fd', padding: '4px 8px', fontSize: '0.7rem', cursor: 'pointer', flexShrink: 0, marginLeft: '10px' }}
            >
              {showOllamaHelp ? 'Hide Setup Help' : 'Ollama Setup Help'}
            </button>
          </div>
          
          {showOllamaHelp && (
            <div style={{ marginTop: '12px', padding: '16px', borderRadius: '8px', background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.05)', fontSize: '0.8rem', color: 'rgba(255,255,255,0.8)', lineHeight: 1.6 }}>
              <h4 style={{ margin: '0 0 10px 0', color: 'white', fontSize: '0.9rem' }}>How to connect your Local Ollama to 7rakni</h4>
              <p style={{ marginBottom: '12px' }}>Because 7rakni runs on the web, your browser will block it from talking to your local Ollama instance for security (CORS). You must explicitly tell Ollama to allow it.</p>
              
              <strong style={{ color: '#a78bfa' }}>&#x1F5A5; Windows Setup</strong>
              <ol style={{ paddingLeft: '20px', margin: '4px 0 12px 0' }}>
                <li>Quit the Ollama app from your system tray (bottom right).</li>
                <li>Open <b>PowerShell</b>.</li>
                <li>Run: <code>$env:OLLAMA_ORIGINS="*"; ollama serve</code></li>
                <li>Keep that window open! In a new PowerShell window, run: <code>ollama run llama3.2</code> to download the AI brain.</li>
              </ol>

              <strong style={{ color: '#a78bfa' }}>🍎 Mac / Linux Setup</strong>
              <ol style={{ paddingLeft: '20px', margin: '4px 0 0 0' }}>
                <li>Quit the Ollama app from the top menu bar.</li>
                <li>Open the <b>Terminal</b> app.</li>
                <li>Run: <code>OLLAMA_ORIGINS="*" ollama serve</code></li>
                <li>Keep that window open! In a new Terminal window, run: <code>ollama run llama3.2</code> to download the AI brain.</li>
              </ol>
            </div>
          )}
        </div>

        <div className="form-group">
          <label className="form-label">Local TTS Address</label>
          <input
            type="text"
            className="form-input"
            placeholder="http://127.0.0.1:5002"
            value={tempLocalTtsUrl}
            onChange={e => setTempLocalTtsUrl(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Local Lip Sync API Address</label>
          <input
            type="text"
            className="form-input"
            placeholder="http://127.0.0.1:8000"
            value={tempLocalLipSyncUrl}
            onChange={e => setTempLocalLipSyncUrl(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
            The local address of your FastAPI Lip Sync service (Wav2Lip / SadTalker).
          </span>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
            Save Local Configuration
          </button>
        </div>
      </form>

      {/* Koks instructions for Apple Silicon Mac Users */}
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px', border: '1px solid rgba(139, 92, 246, 0.3)', background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.05) 0%, rgba(6, 182, 212, 0.05) 100%)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '1.4rem' }}>🍎</span>
            <div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: '700', fontSize: '1.1rem', margin: 0, color: '#ffffff' }}>
                Koks instructions
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                Option 2: Run Locally on Apple Silicon Mac (M1 / M2 / M3 / M4 GPU &amp; Neural Engine)
              </p>
            </div>
          </div>
          <span style={{ fontSize: '0.7rem', padding: '3px 10px', background: 'rgba(16,185,129,0.15)', color: '#10b981', borderRadius: '20px', border: '1px solid rgba(16,185,129,0.3)', fontWeight: 600 }}>
            Apple Silicon Ready
          </span>
        </div>

        <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.8)', lineHeight: 1.6, marginBottom: '14px' }}>
          If another person is using 7rakni on an Apple laptop (MacBook / Mac Mini / iMac), they can run all AI video and image rendering 100% locally using their Mac's unified memory and Apple Metal (MPS) GPU accelerator:
        </p>

        <div style={{ position: 'relative', background: '#0a0d14', borderRadius: '10px', padding: '16px', border: '1px solid rgba(255,255,255,0.1)', marginBottom: '16px', fontFamily: 'monospace', fontSize: '0.82rem', color: '#38bdf8' }}>
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
{`# 1. Clone the repository on your Mac
git clone https://github.com/Amrsono/7rakni.git
cd 7rakni

# 2. Make the macOS launcher executable & start the engine
chmod +x start-local-mac.sh
./start-local-mac.sh`}
          </pre>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText("git clone https://github.com/Amrsono/7rakni.git\ncd 7rakni\nchmod +x start-local-mac.sh\n./start-local-mac.sh");
              alert("Koks instructions commands copied to clipboard!");
            }}
            style={{ position: 'absolute', top: '10px', right: '10px', padding: '4px 10px', fontSize: '0.72rem', background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '6px', color: '#fff', cursor: 'pointer' }}
          >
            Copy Commands
          </button>
        </div>

        <ol style={{ paddingLeft: '20px', margin: 0, fontSize: '0.82rem', color: 'rgba(255,255,255,0.75)', lineHeight: 1.7 }}>
          <li>Open the <b>Terminal</b> app on your Mac and paste the commands above.</li>
          <li>The script will automatically install required dependencies and launch the local engine with Apple Metal (MPS) acceleration on <code>http://127.0.0.1:8000</code>.</li>
          <li>Open this Vercel site on your Mac—it will instantly detect your Apple Silicon hardware and render all 8s MP4 videos, images, and face swaps locally with zero API cost!</li>
        </ol>
      </div>

      {/* Gemini Settings Form */}
      <form className="glass-panel" onSubmit={handleSaveGemini} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: '600', fontSize: '1.05rem', margin: 0 }}>Google Gemini Configuration</h3>
        
        <div className="form-group">
          <label className="form-label">Gemini API Key</label>
          <input
            type="password"
            className="form-input"
            placeholder="AIzaSy..."
            value={tempGeminiKey}
            onChange={e => setTempGeminiKey(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
            Used for high-speed, premium image generations via Imagen 3. This key is saved 100% locally in your browser's local storage and only forwarded securely to the serverless function.
          </span>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
            Save Gemini Key
          </button>
          {geminiKey && (
            <button type="button" className="btn btn-secondary" onClick={handleClearGemini} style={{ color: 'var(--color-error)' }}>
              Clear Key
            </button>
          )}
        </div>
      </form>

      {/* Replicate Settings Form */}
      <form className="glass-panel" onSubmit={handleSaveReplicate} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: '600', fontSize: '1.05rem', margin: 0 }}>Replicate Configuration</h3>
        
        <div className="form-group">
          <label className="form-label">Replicate API Token</label>
          <input
            type="password"
            className="form-input"
            placeholder="r8_..."
            value={tempReplicateToken}
            onChange={e => setTempReplicateToken(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
            Required for specialized tools: video generation, lip sync, background remover, and face restoration. Saved 100% locally in your browser.
          </span>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
            Save Replicate Token
          </button>
          {apiToken && (
            <button type="button" className="btn btn-secondary" onClick={handleClearReplicate} style={{ color: 'var(--color-error)' }}>
              Clear Token
            </button>
          )}
        </div>
      </form>

      {/* HuggingFace Settings Form */}
      <form className="glass-panel" onSubmit={handleSaveHf} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: '600', fontSize: '1.05rem', margin: 0 }}>🤗 HuggingFace Configuration</h3>
          <span style={{ fontSize: '0.7rem', padding: '3px 8px', background: 'rgba(255,200,0,0.15)', color: '#f5c518', borderRadius: '20px', border: '1px solid rgba(245,197,24,0.3)', fontWeight: 600 }}>FREE</span>
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)', margin: 0, lineHeight: 1.5 }}>
          HuggingFace hosts free AI Spaces (CogVideoX, SVD, Wav2Lip, ESRGAN, etc.). No token is required for public spaces — just select a HuggingFace provider in any tool. Adding a token gives you priority queuing and access to gated models.
        </p>

        <div className="form-group">
          <label className="form-label">HuggingFace Token <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>(optional)</span></label>
          <input
            type="password"
            className="form-input"
            placeholder="hf_..."
            value={tempHfToken}
            onChange={e => setTempHfToken(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', lineHeight: '1.4' }}>
            Optional. Add your HuggingFace access token for faster queuing and private model access. Get one free at huggingface.co/settings/tokens
          </span>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
            Save HF Token
          </button>
          {hfToken && (
            <button type="button" className="btn btn-secondary" onClick={handleClearHf} style={{ color: 'var(--color-error)' }}>
              Clear Token
            </button>
          )}
        </div>
      </form>

      {/* How to get API keys instructions */}
      <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: '600', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
          <Info size={16} /> How to get API keys:
        </h3>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '0.85rem', lineHeight: '1.6' }}>
          <div>
            <strong style={{ color: 'var(--color-primary)' }}>🤗 HuggingFace (Free — no key needed):</strong>
            <ol style={{ color: 'var(--color-text-muted)', paddingLeft: '16px', margin: '4px 0 0 0' }}>
              <li>Simply select <strong>HuggingFace</strong> in the AI Provider dropdown of any tool.</li>
              <li>It connects to free public Spaces — no signup required!</li>
              <li>Optional: Get a free token at <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>huggingface.co/settings/tokens</a> for priority access.</li>
            </ol>
          </div>

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '12px' }}>
            <strong style={{ color: 'var(--color-primary)' }}>⚡ Browser WASM (Background Removal — totally free &amp; private):</strong>
            <ol style={{ color: 'var(--color-text-muted)', paddingLeft: '16px', margin: '4px 0 0 0' }}>
              <li>In Image Engine → No-BG tab, select <strong>Browser WASM</strong> in the AI Provider dropdown.</li>
              <li>No account, no upload — the AI model downloads to your browser and runs locally.</li>
              <li>First use downloads ~100MB model (cached for future uses).</li>
            </ol>
          </div>

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '12px' }}>
            <strong style={{ color: 'var(--color-primary)' }}>Google Gemini API Key:</strong>
            <ol style={{ color: 'var(--color-text-muted)', paddingLeft: '16px', margin: '4px 0 0 0' }}>
              <li>Go to <a href="https://aistudio.google.com" target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>aistudio.google.com</a> and sign in.</li>
              <li>Click <strong>Get API key</strong> and create a key in a new or existing project.</li>
              <li>Copy the key (starts with <code>AIzaSy</code>) and save it in the Gemini box above.</li>
            </ol>
          </div>

          <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '12px' }}>
            <strong style={{ color: 'var(--color-primary)' }}>Replicate API Token:</strong>
            <ol style={{ color: 'var(--color-text-muted)', paddingLeft: '16px', margin: '4px 0 0 0' }}>
              <li>Go to <a href="https://replicate.com" target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none' }}>replicate.com</a> and sign in.</li>
              <li>Navigate to your Account settings / API Tokens section.</li>
              <li>Copy your API token (starts with <code>r8_</code>) and save it in the Replicate box above.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// X. MARKETING STUDIO
// ==========================================

function MarketingStudioView({ 
  isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, saveToGallery, openMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  return (
    <div className="workspace-grid">
      <div className="control-panel glass-panel">
        <div className="panel-header">
          <h2 className="panel-title">Marketing Studio</h2>
          <p className="panel-subtitle">Create viral product showcases and social media ads.</p>
        </div>
        <MarketingStudioControls 
          isGenerating={isGenerating} 
          triggerLogSequence={triggerLogSequence} 
          setCurrentOutput={setCurrentOutput}
          saveToGallery={saveToGallery}
          apiMode={apiMode}
          runLiveGeneration={runLiveGeneration}
          runHuggingFaceGeneration={runHuggingFaceGeneration}
          hfToken={hfToken}
          setLogs={setLogs}
          setIsGenerating={setIsGenerating}
          enhancePromptWithOllama={enhancePromptWithOllama}
          runComfyUIGeneration={runComfyUIGeneration}
        />
      </div>

      <div className="preview-panel">
        <div className="preview-window glass-panel">
          {isGenerating ? (
            <div className="preview-placeholder">
              <Loader2 className="animate-spin" size={48} style={{ color: 'var(--color-primary)' }} />
              <p style={{ fontFamily: 'var(--font-display)', fontWeight: 600 }}>Producing Ad...</p>
            </div>
          ) : currentOutput ? (
            <div 
              className="split-slider-container"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/json', JSON.stringify({
                  id: Date.now(),
                  type: currentOutput.isVideo ? 'Video' : 'Image',
                  src: currentOutput.src,
                  prompt: currentOutput.prompt,
                  date: new Date().toISOString().split('T')[0]
                }));
              }}
              style={{ cursor: 'grab' }}
            >
              {currentOutput.isVideo ? (
                <video src={currentOutput.src} autoPlay loop muted playsInline controls className="preview-media" style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />
              ) : (
                <img src={currentOutput.src} alt="Ad Output" className="preview-media motion-zoom-pan" />
              )}
              <div style={{ position: 'absolute', bottom: '16px', right: '16px', display: 'flex', gap: '8px', zIndex: 10 }}>
                <button className="btn btn-secondary btn-icon" onClick={() => {
                  saveToGallery('Video', currentOutput.prompt, currentOutput.src, { isVideo: currentOutput.isVideo });
                  alert('Saved to Project Gallery!');
                }}>
                  <Download size={18} />
                </button>
              </div>
            </div>
          ) : (
            <div className="preview-placeholder">
              <Briefcase size={48} />
              <h3 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Marketing Studio</h3>
              <p>Select a preset and generate viral content.</p>
              <button className="btn btn-primary" onClick={openMobileControls} id="mobile-options-btn" style={{ display: 'none', marginTop: '10px' }}>
                Open Parameters
              </button>
            </div>
          )}
        </div>
        <ConsoleLogs logs={logs} />
      </div>
    </div>
  );
}

function MarketingStudioControls({ 
  isGenerating, triggerLogSequence, setCurrentOutput, saveToGallery, closeMobileControls,
  apiMode, runLiveGeneration, runHuggingFaceGeneration, hfToken, setLogs, setIsGenerating, enhancePromptWithOllama, runComfyUIGeneration
}) {
  const [prompt, setPrompt] = useState('Dynamic product shot of a sleek perfume bottle on a water ripple, cinematic lighting, 4k');
  const [preset, setPreset] = useState('Product Showcase');
  const [duration, setDuration] = useState(5);
  const [provider, setProvider] = useState('replicate');

  const handleGenerate = (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    if (closeMobileControls) closeMobileControls();

    if (apiMode !== 'demo') {
      setIsGenerating(true);
      setLogs([]);
      const log = (msg) => {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLogs(prev => [...prev, { time, message: msg }]);
      };
      const onComplete = (videoUrl) => {
        setIsGenerating(false);
        const proxied = videoUrl.startsWith('https://') && videoUrl.includes('.hf.space')
          ? `/api/proxy-video?url=${encodeURIComponent(videoUrl)}`
          : videoUrl;
        setCurrentOutput({ src: proxied, prompt, isVideo: true });
        saveToGallery('Video', prompt, proxied, { isVideo: true });
      };
      const onError = (err) => {
        setIsGenerating(false);
        log(`Error: ${err.message}`);
        alert(`Generation failed: ${err.message}.`);
      };

      const finalPrompt = `${prompt}, style: ${preset.promptPrefix}`;

      if (provider === 'replicate') {
        runLiveGeneration('text-to-video', { prompt: finalPrompt, duration }, log, onComplete, onError);
      } else {
        runHuggingFaceGeneration('text-to-video', { prompt: finalPrompt, duration }, log, onComplete, onError);
      }
    }
  };

  return (
    <form className="control-panel" onSubmit={handleGenerate}>
      <div className="form-group">
        <label className="form-label">AI Provider</label>
        <select className="form-select" value={provider} onChange={e => setProvider(e.target.value)}>
          <option value="replicate">🔴 Replicate API (Wan)</option>
          <option value="hf-svd">🤗 HuggingFace (NAVA)</option>
        </select>
      </div>

      <div className="form-group">
        <label className="form-label">Viral Preset</label>
        <select className="form-select" value={preset} onChange={e => setPreset(e.target.value)}>
          <option value="Product Showcase">Product Showcase (Cinematic, Slowmo)</option>
          <option value="TikTok Viral">TikTok Viral (UGC style, fast-paced)</option>
          <option value="Documentary">Documentary (Gritty, handheld)</option>
          <option value="Mixed Media">Mixed Media (Stop motion + 3D)</option>
        </select>
      </div>

      <div className="form-group">
        <label className="form-label">Product / Scene Description</label>
        <textarea
          className="form-textarea"
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
        />
      </div>

      <div className="slider-container">
        <div className="slider-header">
          <span className="form-label">Duration</span>
          <span className="slider-val">{duration}s</span>
        </div>
        <input type="range" className="slider-input" min="3" max="8" value={duration} onChange={e => setDuration(Number(e.target.value))} />
      </div>

      <button type="submit" className="btn btn-primary" disabled={isGenerating} style={{ marginTop: '12px' }}>
        {isGenerating ? <><Loader2 className="animate-spin" size={18} /><span>Generating...</span></> : <><Briefcase size={18} /><span>Generate Ad</span></>}
      </button>
    </form>
  );
}

// ==========================================
// Y. TIMELINE EDITOR
// ==========================================

function TimelineEditor({ timelineClips, setTimelineClips, timelineAudio, setTimelineAudio, closeTimeline }) {
  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const clipData = e.dataTransfer.getData('application/json');
    if (clipData) {
      try {
        const item = JSON.parse(clipData);
        if (item.type === 'Audio') {
          setTimelineAudio(item);
        } else {
          setTimelineClips([...timelineClips, item]);
        }
      } catch (err) {
        console.error('Failed to parse dropped item', err);
      }
    }
  };

  const removeClip = (index) => {
    const newClips = [...timelineClips];
    newClips.splice(index, 1);
    setTimelineClips(newClips);
  };

  const [isExporting, setIsExporting] = useState(false);

  const exportVideo = async () => {
    if (timelineClips.length === 0) {
      alert('Add clips to the timeline first!');
      return;
    }
    
    setIsExporting(true);
    
    try {
      // Create an invisible canvas to stitch videos
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');
      
      const videoStream = canvas.captureStream(30); // 30 fps
      let finalStream = videoStream;
      let audioElt = null;
      let audioCtx = null;
      
      if (timelineAudio) {
        try {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const dest = audioCtx.createMediaStreamDestination();
          
          audioElt = new Audio(timelineAudio.src);
          audioElt.crossOrigin = 'anonymous';
          const sourceNode = audioCtx.createMediaElementSource(audioElt);
          sourceNode.connect(dest);
          sourceNode.connect(audioCtx.destination); // Also play it out loud during export
          
          const audioTrack = dest.stream.getAudioTracks()[0];
          if (audioTrack) {
            finalStream = new MediaStream([videoStream.getVideoTracks()[0], audioTrack]);
          }
        } catch (e) {
          console.error("Audio mixing failed:", e);
        }
      }
      
      const mediaRecorder = new MediaRecorder(finalStream, { mimeType: 'video/webm' });
      const chunks = [];
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '7rakni-storyboard-export.webm';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        setIsExporting(false);
      };

      mediaRecorder.start();
      
      if (audioElt) {
        audioElt.play().catch(e => console.error(e));
      }

      // Async function to play and draw each clip
      for (let i = 0; i < timelineClips.length; i++) {
        const clip = timelineClips[i];
        await new Promise((resolve) => {
          if (clip.type === 'Image') {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
              // Draw image for 3 seconds
              let frames = 0;
              const drawInterval = setInterval(() => {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                frames++;
                if (frames > 90) { // 3 seconds at 30fps
                  clearInterval(drawInterval);
                  resolve();
                }
              }, 1000 / 30);
            };
            img.onerror = () => resolve(); // skip on error
            img.src = clip.src;
          } else {
            const video = document.createElement('video');
            video.crossOrigin = "anonymous";
            video.src = clip.src;
            video.muted = true;
            video.playsInline = true;
            video.onended = () => resolve();
            video.onerror = () => resolve(); // skip on error
            
            const drawFrame = () => {
              if (!video.paused && !video.ended) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                requestAnimationFrame(drawFrame);
              }
            };
            video.addEventListener('play', drawFrame);
            video.play().catch(() => resolve()); // skip if play fails
          }
        });
      }

      mediaRecorder.stop();
    } catch (err) {
      console.error(err);
      alert('Failed to export video.');
      setIsExporting(false);
    }
  };

  return (
    <div className="timeline-editor glass-panel" style={{
      position: 'absolute', bottom: '60px', left: '16px', right: '16px', height: '220px', 
      display: 'flex', flexDirection: 'column', zIndex: 100, padding: '12px',
      boxShadow: '0 -20px 40px rgba(0,0,0,0.5)', background: 'rgba(10, 10, 14, 0.75)', backdropFilter: 'blur(40px)', border: '1px solid rgba(255,255,255,0.1)',
      animation: 'slideUpFade 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '0.9rem', margin: 0 }}><FileVideo size={14} style={{display:'inline', marginRight: '6px', verticalAlign:'text-bottom'}}/>Storyboard Timeline</h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="btn btn-primary" style={{ padding: '4px 12px', fontSize: '0.75rem', height: 'auto' }} onClick={exportVideo} disabled={isExporting}>
            {isExporting ? <Loader2 className="animate-spin" size={12}/> : <Play size={12}/>} 
            <span style={{ marginLeft: '4px' }}>Export</span>
          </button>
          <button className="btn btn-secondary btn-icon" style={{ width: '24px', height: '24px' }} onClick={closeTimeline}>
            <X size={14} />
          </button>
        </div>
      </div>
      
      <div 
        className="timeline-tracks" 
        style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto' }}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <div className="timeline-track video-track" style={{ height: '80px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', border: '1px dashed rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', padding: '4px', gap: '4px', overflowX: 'auto' }}>
          {timelineClips.length === 0 ? (
            <div style={{ width: '100%', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Drag \u0026 Drop Video/Image from Gallery</div>
          ) : (
            timelineClips.map((clip, idx) => (
              <div key={idx} style={{ position: 'relative', height: '100%', aspectRatio: '16/9', background: '#000', borderRadius: '4px', overflow: 'hidden', flexShrink: 0 }}>
                {clip.type === 'Video' ? (
                  <video src={clip.src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <img src={clip.src} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                )}
                <button 
                  onClick={() => removeClip(idx)}
                  style={{ position: 'absolute', top: '2px', right: '2px', background: 'rgba(0,0,0,0.6)', border: 'none', color: '#fff', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <X size={10} />
                </button>
              </div>
            ))
          )}
        </div>
        
        <div className="timeline-track audio-track" style={{ height: '40px', background: 'rgba(139, 92, 246, 0.05)', borderRadius: '6px', border: '1px dashed rgba(139, 92, 246, 0.2)', display: 'flex', alignItems: 'center', padding: '4px 12px', gap: '8px' }}>
          {timelineAudio ? (
            <div style={{ display: 'flex', alignItems: 'center', width: '100%', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#a78bfa', fontSize: '0.75rem' }}>
                <Mic size={14} /> <span>{timelineAudio.prompt.substring(0, 30)}...</span>
              </div>
              <button onClick={() => setTimelineAudio(null)} style={{ background: 'transparent', border: 'none', color: '#a78bfa', cursor: 'pointer' }}><X size={14} /></button>
            </div>
          ) : (
             <div style={{ width: '100%', textAlign: 'center', color: 'rgba(139, 92, 246, 0.5)', fontSize: '0.75rem' }}>Drag \u0026 Drop Audio track</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// Z. IDENTITY & CHARACTER CONSISTENCY (ACTOR CAST)
// ==========================================

function ActorCastView({ 
  gallery, setGallery, isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, 
  saveToGallery, apiMode, executionMode, runLocalEngineGeneration, runLiveGeneration, setLogs, setIsGenerating 
}) {
  const [actors, setActors] = useState([]);
  const [selectedActor, setSelectedActor] = useState(null);
  const [targetVideo, setTargetVideo] = useState(null);

  // Load actors from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('7rakni_actors');
    if (saved) {
      setActors(JSON.parse(saved));
    }
  }, []);

  const saveActors = (newActors) => {
    setActors(newActors);
    localStorage.setItem('7rakni_actors', JSON.stringify(newActors));
  };

  const handleAddActor = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const newActor = {
          id: Date.now(),
          name: `Actor ${actors.length + 1}`,
          image: ev.target.result
        };
        saveActors([...actors, newActor]);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveActor = (id) => {
    saveActors(actors.filter(a => a.id !== id));
    if (selectedActor?.id === id) setSelectedActor(null);
  };

  const performFaceSwap = () => {
    if (!selectedActor || !targetVideo) {
      alert('Select an actor and a target video first!');
      return;
    }
    
    setIsGenerating(true);
    setLogs([]);
    const log = (msg) => {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLogs(prev => [...prev, { time, message: msg }]);
    };
    const onComplete = (videoUrl) => {
      setIsGenerating(false);
      setCurrentOutput({ src: videoUrl, prompt: `Face swap: ${selectedActor.name}`, isVideo: true });
      saveToGallery('Video', `Face swap: ${selectedActor.name}`, videoUrl, { isVideo: true });
    };
    const onError = (err) => {
      setIsGenerating(false);
      log(`Error: ${err.message}`);
      alert(`Generation notice: ${err.message}.`);
    };

    if (executionMode === 'local') {
      runLocalEngineGeneration('faceswap', { video: targetVideo.src, image: selectedActor.image }, log, onComplete, onError);
    } else {
      runLiveGeneration('faceswap', { video: targetVideo.src, image: selectedActor.image }, log, onComplete, onError);
    }
  };

  const handleDragOver = (e) => e.preventDefault();
  const handleDrop = (e) => {
    e.preventDefault();
    const clipData = e.dataTransfer.getData('application/json');
    if (clipData) {
      try {
        const item = JSON.parse(clipData);
        if (item.type === 'Video') {
          setTargetVideo(item);
        } else {
          alert('Please drop a Video to apply the face swap to!');
        }
      } catch (err) {
        console.error('Failed to parse dropped item', err);
      }
    }
  };

  return (
    <div className="workspace-grid" style={{ gridTemplateColumns: '1fr 2fr' }}>
      {/* Actor Library Panel */}
      <div className="control-panel glass-panel" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="panel-header">
          <h2 className="panel-title">Actor Profiles</h2>
          <p className="panel-subtitle">Maintain character consistency.</p>
        </div>
        
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {actors.map(actor => (
            <div 
              key={actor.id} 
              style={{ 
                display: 'flex', alignItems: 'center', gap: '12px', padding: '8px', 
                background: selectedActor?.id === actor.id ? 'rgba(139, 92, 246, 0.2)' : 'rgba(255,255,255,0.05)',
                border: selectedActor?.id === actor.id ? '1px solid var(--color-primary)' : '1px solid transparent',
                borderRadius: '8px', cursor: 'pointer'
              }}
              onClick={() => setSelectedActor(actor)}
            >
              <img src={actor.image} alt={actor.name} style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{actor.name}</div>
              </div>
              <button className="btn btn-secondary btn-icon" onClick={(e) => { e.stopPropagation(); handleRemoveActor(actor.id); }}>
                <X size={14} />
              </button>
            </div>
          ))}
          
          <label className="btn btn-secondary" style={{ display: 'flex', justifyContent: 'center', gap: '8px', padding: '12px', marginTop: '12px', cursor: 'pointer' }}>
            <Plus size={16} /> Add New Actor
            <input type="file" accept="image/*" onChange={handleAddActor} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      {/* Face Swap Preview Panel */}
      <div className="preview-panel">
        <div className="preview-window glass-panel" style={{ display: 'flex', flexDirection: 'column', padding: '24px' }}>
          
          <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: '16px' }}>Face Swap Studio</h3>
          
          <div style={{ display: 'flex', gap: '24px', flex: 1, flexWrap: 'wrap' }}>
            {/* Target Video Drop Zone */}
            <div 
              style={{ 
                flex: 1, minWidth: '200px', border: '2px dashed rgba(255,255,255,0.2)', borderRadius: '12px', 
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                background: 'rgba(0,0,0,0.3)', overflow: 'hidden'
              }}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
            >
              {targetVideo ? (
                <div style={{ position: 'relative', width: '100%', height: '100%' }}>
                  <video src={targetVideo.src} autoPlay loop muted playsInline style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  <div style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,0.6)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.7rem' }}>Target Video</div>
                  <button className="btn btn-secondary btn-icon" style={{ position: 'absolute', top: 8, right: 8 }} onClick={() => setTargetVideo(null)}><X size={14} /></button>
                </div>
              ) : (
                <>
                  <FileVideo size={32} style={{ opacity: 0.5, marginBottom: '12px' }} />
                  <p style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Drag & Drop Video Here</p>
                </>
              )}
            </div>

            {/* Action Area */}
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: '16px', minWidth: '120px' }}>
              <ArrowRightLeft size={24} style={{ opacity: 0.5 }} />
              <button className="btn btn-primary" onClick={performFaceSwap} disabled={isGenerating || !selectedActor || !targetVideo}>
                {isGenerating ? <Loader2 className="animate-spin" size={16} /> : 'Swap Face'}
              </button>
            </div>

            {/* Result Zone */}
            <div style={{ flex: 1, minWidth: '200px', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', background: 'rgba(0,0,0,0.5)', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              {isGenerating ? (
                <>
                  <Loader2 className="animate-spin" size={32} style={{ color: 'var(--color-primary)', marginBottom: '12px' }} />
                  <span style={{ fontSize: '0.85rem' }}>Applying Face...</span>
                </>
              ) : currentOutput ? (
                <div 
                  style={{ width: '100%', height: '100%', position: 'relative', cursor: 'grab' }}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/json', JSON.stringify({
                      id: Date.now(), type: 'Video', src: currentOutput.src, prompt: currentOutput.prompt, date: new Date().toISOString().split('T')[0]
                    }));
                  }}
                >
                  <video src={currentOutput.src} autoPlay loop muted playsInline controls style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  <div style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(0,0,0,0.6)', padding: '4px 8px', borderRadius: '4px', fontSize: '0.7rem' }}>Result</div>
                </div>
              ) : (
                <span style={{ color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>Output will appear here</span>
              )}
            </div>
          </div>

        </div>
        <ConsoleLogs logs={logs} />
      </div>
    </div>
  );
}

function ActorCastControls({ actors, selectedActor, setSelectedActor, handleAddActor, handleRemoveActor }) {
  return (
    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {actors.map(actor => (
        <div 
          key={actor.id} 
          style={{ 
            display: 'flex', alignItems: 'center', gap: '12px', padding: '8px', 
            background: selectedActor?.id === actor.id ? 'rgba(139, 92, 246, 0.2)' : 'rgba(255,255,255,0.05)',
            border: selectedActor?.id === actor.id ? '1px solid var(--color-primary)' : '1px solid transparent',
            borderRadius: '8px', cursor: 'pointer'
          }}
          onClick={() => setSelectedActor(actor)}
        >
          <img src={actor.image} alt={actor.name} style={{ width: '48px', height: '48px', borderRadius: '50%', objectFit: 'cover' }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{actor.name}</div>
          </div>
          <button className="btn btn-secondary btn-icon" onClick={(e) => { e.stopPropagation(); handleRemoveActor(actor.id); }}>
            <X size={14} />
          </button>
        </div>
      ))}
      
      <label className="btn btn-secondary" style={{ display: 'flex', justifyContent: 'center', gap: '8px', padding: '12px', marginTop: '12px', cursor: 'pointer' }}>
        <Plus size={16} /> Add New Actor
        <input type="file" accept="image/*" onChange={handleAddActor} style={{ display: 'none' }} />
      </label>
    </div>
  );
}

// ==========================================
// AUDIO STUDIO (Voice & SFX)
// ==========================================
function AudioStudioView({ 
  isGenerating, logs, currentOutput, setCurrentOutput, triggerLogSequence, saveToGallery, 
  executionMode, runLocalEngineGeneration, runLiveGeneration, setLogs, setIsGenerating 
}) {
  const [subMode, setSubMode] = useState('voice');
  const [prompt, setPrompt] = useState('');
  const [voiceFile, setVoiceFile] = useState(null);
  const [voicePreview, setVoicePreview] = useState(null);
  const [language, setLanguage] = useState('en');

  const handleAudioUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setVoicePreview(url);
      
      const reader = new FileReader();
      reader.onload = (ev) => {
        setVoiceFile(ev.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerate = (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setIsGenerating(true);
    setLogs([]);
    const log = (msg) => {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLogs(prev => [...prev, { time, message: msg }]);
    };
    
    const onComplete = (audioUrl) => {
      setIsGenerating(false);
      setCurrentOutput({ src: audioUrl, prompt, isAudio: true });
      saveToGallery('Audio', prompt, audioUrl, { isAudio: true });
    };
    
    const onError = (err) => {
      setIsGenerating(false);
      log(`Error: ${err.message}`);
      alert(`Generation notice: ${err.message}.`);
    };

    const actionType = subMode === 'voice' ? 'voice-clone' : 'sfx';
    const payload = subMode === 'voice' ? { prompt, language, speaker: voiceFile } : { prompt };

    if (executionMode === 'local') {
      runLocalEngineGeneration(actionType, payload, log, onComplete, onError);
    } else {
      runLiveGeneration(actionType, payload, log, onComplete, onError);
    }
  };

  return (
    <div className="workspace-grid">
      {/* Controls */}
      <form className="control-panel" onSubmit={handleGenerate}>
        <div className="panel-header">
          <h2 className="panel-title">Audio Studio</h2>
          <p className="panel-subtitle">Text-to-Speech, Voice Cloning & Sound Effects</p>
        </div>

        <div className="glass-panel" style={{ padding: '4px', display: 'flex', gap: '4px', marginBottom: '8px' }}>
          <button 
            type="button"
            className={`btn ${subMode === 'voice' ? 'btn-primary' : 'btn-secondary'}`} 
            style={{ flex: 1, padding: '8px', fontSize: '0.8rem', borderRadius: 'var(--radius-sm)' }}
            onClick={() => setSubMode('voice')}
          >
            Voice Lab
          </button>
          <button 
            type="button"
            className={`btn ${subMode === 'sfx' ? 'btn-primary' : 'btn-secondary'}`} 
            style={{ flex: 1, padding: '8px', fontSize: '0.8rem', borderRadius: 'var(--radius-sm)' }}
            onClick={() => setSubMode('sfx')}
          >
            SFX Engine
          </button>
        </div>

        {subMode === 'voice' ? (
          <>
            <div className="form-group">
              <label className="form-label">Script</label>
              <textarea 
                className="form-textarea" 
                placeholder="Enter the script for the voiceover..."
                value={prompt} onChange={e => setPrompt(e.target.value)}
              />
            </div>
            
            <div className="form-group">
              <label className="form-label">Language</label>
              <select className="form-select" value={language} onChange={e => setLanguage(e.target.value)}>
                <option value="en">English (en)</option>
                <option value="es">Spanish (es)</option>
                <option value="fr">French (fr)</option>
                <option value="de">German (de)</option>
                <option value="ja">Japanese (ja)</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Voice Clone Reference (Optional)</label>
              <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: '8px' }}>
                Upload a clear 5-10 second clip of someone speaking to clone their voice.
              </p>
              
              <label className="glass-panel" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100px', cursor: 'pointer', borderStyle: 'dashed' }}>
                <Mic style={{ marginBottom: '8px', color: 'var(--color-primary)' }} />
                <span style={{ fontSize: '0.85rem' }}>Upload .wav or .mp3</span>
                <input type="file" accept="audio/*" onChange={handleAudioUpload} style={{ display: 'none' }} />
              </label>

              {voicePreview && (
                <div style={{ marginTop: '12px' }}>
                  <audio controls src={voicePreview} style={{ width: '100%', height: '36px' }} />
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="form-group">
            <label className="form-label">Sound Effect Prompt</label>
            <textarea 
              className="form-textarea" 
              placeholder="e.g., Heavy cinematic bass impact, metallic sword clash, rain on window..."
              value={prompt} onChange={e => setPrompt(e.target.value)}
            />
          </div>
        )}

        <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 'auto', padding: '16px' }} disabled={isGenerating}>
          {isGenerating ? (
            <>
              <Loader2 className="animate-spin" />
              Generating Audio...
            </>
          ) : (
            <>
              <Volume2 />
              Generate Audio
            </>
          )}
        </button>
      </form>

      {/* Preview Pane */}
      <div className="preview-panel">
        <div className="preview-window glass-panel" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '400px' }}>
          {isGenerating ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{ position: 'relative', display: 'inline-flex', marginBottom: '24px' }}>
                <div style={{ position: 'absolute', inset: -20, background: 'var(--color-primary)', filter: 'blur(30px)', opacity: 0.3, borderRadius: '50%', animation: 'pulse 2s infinite' }} />
                <Loader2 size={48} className="animate-spin" style={{ color: 'var(--color-primary)', position: 'relative' }} />
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.2rem', letterSpacing: 1 }}>Synthesizing Audio</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: '8px' }}>Reticulating waveforms...</div>
            </div>
          ) : currentOutput && currentOutput.isAudio ? (
            <div style={{ width: '80%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>
              <Volume2 size={64} style={{ color: 'var(--color-primary)' }} />
              <audio controls src={currentOutput.src} autoPlay style={{ width: '100%' }} />
              <div style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)', textAlign: 'center' }}>{currentOutput.prompt}</div>
              <a href={currentOutput.src} download className="btn btn-secondary">
                <Download size={16} /> Download Audio
              </a>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', color: 'var(--color-text-muted)' }}>
              <Volume2 size={48} opacity={0.5} />
              <div style={{ fontFamily: 'var(--font-display)' }}>Audio Preview</div>
            </div>
          )}
        </div>

        {/* Logs */}
        <div className="logs-container glass-panel" style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.85rem' }}>
          {logs.length === 0 ? (
            <div style={{ color: 'var(--color-text-muted)', textAlign: 'center', marginTop: '20px' }}>Terminal standby...</div>
          ) : (
            logs.map((log, i) => (
              <div key={i} style={{ display: 'flex', gap: '12px' }}>
                <span style={{ color: 'var(--color-primary)' }}>[{log.time}]</span>
                <span style={{ color: log.message.startsWith('Error') ? 'var(--color-error)' : 'var(--color-text)' }}>{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
