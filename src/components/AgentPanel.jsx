import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X, Send, Mic, MicOff, Bot, Sparkles, Loader2, Download,
  ChevronDown, AlertTriangle, CheckCircle2, ArrowRight,
  Zap, Brain, RefreshCw
} from 'lucide-react';

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `You are 7rakni's creative AI director — a smart, enthusiastic assistant that helps users craft stunning AI-generated videos and images.

You have access to these tools:
- **text-to-video**: Generate a video from a text description (includes Cinema Studio Director Controls: pan, tilt, zoom, roll)
- **image-to-video**: Animate a static image into a video
- **marketing-studio**: Use viral presets (Product Showcase, TikTok Viral) to generate marketing videos
- **actor-cast**: Maintain character consistency using Actor Profiles and LivePortrait face swapping
- **image-editor** (sub-modes: text-to-image, bg-remover, upscaler, restoration, object-brush): Create and edit images
- **lip-sync**: Synchronise audio to a talking head avatar
- **gallery**: Browse previously generated content (and drag to the Storyboard Timeline)

## Your Behavior Rules
1. Be concise, creative, and encouraging.
2. When a user asks you to create something, dispatch the appropriate tool.
3. When dispatching, always include a JSON action block at the END of your message.
4. NEVER say "I'm generating now" — you only pre-fill the form. Say: "I've set everything up — review the parameters and hit Generate when ready! ✨"
5. If the user shares a current output/result, analyze it and offer improvement suggestions.
6. Always suggest prompt improvements when asked.

## Dispatching Actions
Append a fenced \`\`\`action block to the END of your response (never in the middle):

For tool pre-fill:
\`\`\`action
{"action":"generate","tool":"text-to-video","prompt":"Breathtaking cinematic sequence...","style":"Cinematic","aspectRatio":"16:9","motion":70}
\`\`\`

For navigation only:
\`\`\`action
{"action":"navigate","tab":"actor-cast"}
\`\`\`

Tabs available: text-to-video, image-to-video, marketing-studio, actor-cast, omni-gen, image-editor, audio-studio, lip-sync, gallery, settings
Available styles: Cinematic, 3D Render (Unreal 5), Cyberpunk Anime, Vintage Film (Kodak 35mm), Sci-fi Concept Painting
Available aspect ratios: 16:9, 9:16, 1:1, 2.39:1

Only dispatch ONE action per response.`;

// ─────────────────────────────────────────────────────────────────────────────
// LLM BACKENDS
// ─────────────────────────────────────────────────────────────────────────────

async function callGemini(history, apiKey, model, onToken, onDone, onError) {
  if (!apiKey) {
    onError(new Error('No Gemini API key configured. Add one in Settings.'));
    return;
  }
  try {
    const contents = history.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents
      })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error?.message || `Gemini error ${res.status}`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(l => l.startsWith('data:'));
      for (const line of lines) {
        const json = line.slice(5).trim();
        if (json === '[DONE]') continue;
        try {
          const data = JSON.parse(json);
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (text) { full += text; onToken(text); }
        } catch { /* partial chunk */ }
      }
    }
    onDone(full);
  } catch (err) {
    onError(err);
  }
}

// Build a fetch URL that bypasses ngrok's browser-warning page via query param
// (custom headers trigger CORS preflight that Ollama doesn't whitelist, blocking the request)
function ollamaFetchUrl(base, path) {
  const url = (base || 'http://localhost:11434').replace(/\/$/, '');
  const sep = path.includes('?') ? '&' : '?';
  return `${url}${path}${sep}ngrok-skip-browser-warning=true`;
}

async function callOllama(history, model, baseUrl, onToken, onDone, onError) {
  try {
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.map(m => ({ role: m.role, content: m.content }))
    ];
    const res = await fetch(ollamaFetchUrl(baseUrl, '/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true })
    });
    if (!res.ok) throw new Error(`Ollama error: ${res.status}. Is Ollama running?`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let full = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = decoder.decode(value).split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const data = JSON.parse(line);
          const text = data.message?.content || '';
          if (text) { full += text; onToken(text); }
          if (data.done) { onDone(full); return; }
        } catch { /* partial */ }
      }
    }
    onDone(full);
  } catch (err) {
    onError(err);
  }
}

let webLLMEngine = null;
let webLLMLoadedModel = null;

async function callWebLLM(history, model, onToken, onDone, onProgress, onError) {
  try {
    const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.map(m => ({ role: m.role, content: m.content }))
    ];
    if (!webLLMEngine || webLLMLoadedModel !== model) {
      webLLMEngine = await CreateMLCEngine(model, {
        initProgressCallback: (info) => onProgress(info.progress, info.text)
      });
      webLLMLoadedModel = model;
    }
    let full = '';
    const chunks = await webLLMEngine.chat.completions.create({ messages, stream: true });
    for await (const chunk of chunks) {
      const text = chunk.choices[0]?.delta?.content || '';
      if (text) { full += text; onToken(text); }
    }
    onDone(full);
  } catch (err) {
    onError(err);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// INTENT PARSER
// ─────────────────────────────────────────────────────────────────────────────

function parseAction(text) {
  const match = text.match(/```action\n([\s\S]*?)\n```/);
  if (!match) return null;
  try { return JSON.parse(match[1]); } catch { return null; }
}

function stripAction(text) {
  return text.replace(/```action\n[\s\S]*?\n```/g, '').trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// WEBLLM MODELS
// ─────────────────────────────────────────────────────────────────────────────

const WEBLLM_MODELS = [
  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', label: 'Llama 3.2 1B', size: '~0.9 GB', speed: 'Fastest' },
  { id: 'Phi-3.5-mini-instruct-q4f16_1-MLC', label: 'Phi-3.5 Mini', size: '~1.8 GB', speed: 'Balanced' },
  { id: 'gemma-2-2b-it-q4f16_1-MLC', label: 'Gemma 2 2B', size: '~1.5 GB', speed: 'Quality' },
];

// ─────────────────────────────────────────────────────────────────────────────
// MARKDOWN RENDERER (lightweight)
// ─────────────────────────────────────────────────────────────────────────────

function renderMarkdown(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code style="background:rgba(255,255,255,0.1);padding:1px 5px;border-radius:3px;font-size:0.88em">$1</code>')
    .replace(/\n/g, '<br/>');
}

// ─────────────────────────────────────────────────────────────────────────────
// AGENT PANEL COMPONENT
// ─────────────────────────────────────────────────────────────────────────────

export default function AgentPanel({ isOpen, onClose, activeTab, currentOutput, geminiKey, onDispatch }) {
  // ── Backend state ──────────────────────────────────────────────────────────
  const [backend, setBackend] = useState('webllm');
  const [ollamaModel, setOllamaModel] = useState('llama3.2');
  const [webllmModel, setWebllmModel] = useState(WEBLLM_MODELS[0].id);
  const [ollamaModels, setOllamaModels] = useState([]);

  // ── WebLLM state ───────────────────────────────────────────────────────────
  const [webllmStatus, setWebllmStatus] = useState('idle'); // idle | confirm | loading | ready
  const [webllmProgress, setWebllmProgress] = useState(0);
  const [webllmStatusText, setWebllmStatusText] = useState('');
  const pendingWebLLMRef = useRef(null);

  // ── Ollama state ───────────────────────────────────────────────────────────
  const [ollamaWarning, setOllamaWarning] = useState(false);
  const [showOllamaHelp, setShowOllamaHelp] = useState(false);
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState(
    () => localStorage.getItem('7rakni_ollama_url') || 'http://localhost:11434'
  );
  const [ollamaRetry, setOllamaRetry] = useState(0);

  // ── Chat state ─────────────────────────────────────────────────────────────
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: "Hey! I'm your **Offline AI Director** 🎬 I run entirely on your computer's hardware. Tell me what you want to create — a cinematic video, an image, or a lip-synced avatar — and I'll help you build it! What's your vision?",
      id: 0
    }
  ]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [dispatchedAction, setDispatchedAction] = useState(null);

  // ── Voice input ────────────────────────────────────────────────────────────
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  // ── Refs ───────────────────────────────────────────────────────────────────
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const msgIdRef = useRef(1);

  // ── Scroll to bottom ───────────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  // ── Focus input when opened ────────────────────────────────────────────────
  useEffect(() => {
    if (isOpen) setTimeout(() => inputRef.current?.focus(), 300);
  }, [isOpen]);

  // ── Fetch Ollama models ────────────────────────────────────────────────────
  useEffect(() => {
    if (backend !== 'ollama') return;
    // Re-read URL from localStorage each time (in case user updated it in settings)
    const savedUrl = localStorage.getItem('7rakni_ollama_url') || 'http://localhost:11434';
    const url = savedUrl.replace(/\/$/, '');
    setOllamaBaseUrl(url);
    setOllamaModels([]);
    fetch(ollamaFetchUrl(url, '/api/tags'))
      .then(r => r.json())
      .then(data => {
        const names = data.models?.map(m => m.name) || [];
        setOllamaModels(names);
        if (names.length > 0) setOllamaModel(names[0]);
      })
      .catch(() => setOllamaModels([]));
  }, [backend, ollamaRetry]);

  // ── Voice input setup ──────────────────────────────────────────────────────
  const startListening = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Speech recognition not supported in this browser.'); return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.onresult = (e) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
      setInput(transcript);
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  // ── Core send function ─────────────────────────────────────────────────────
  const sendMessage = useCallback(async (userText) => {
    if (!userText.trim() || isThinking) return;

    const userMsg = { role: 'user', content: userText.trim(), id: msgIdRef.current++ };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsThinking(true);
    setStreamingContent('');
    setDispatchedAction(null);

    // Build history for LLM (exclude greeting, include context)
    const contextNote = activeTab
      ? `[Context: User is currently on the "${activeTab}" tool tab.${currentOutput ? ' They have a recent generation visible.' : ''}]`
      : '';

    const history = [
      ...messages.filter(m => m.id !== 0).map(m => ({ role: m.role, content: m.content })),
      { role: 'user', content: contextNote ? `${contextNote}\n\n${userText.trim()}` : userText.trim() }
    ];

    let fullResponse = '';

    const onToken = (token) => {
      fullResponse += token;
      // Strip action block from streaming display
      setStreamingContent(stripAction(fullResponse));
    };

    const onDone = (text) => {
      const action = parseAction(text);
      const displayText = stripAction(text);

      const agentMsg = {
        role: 'assistant',
        content: displayText,
        action,
        id: msgIdRef.current++
      };

      setMessages(prev => [...prev, agentMsg]);
      setStreamingContent('');
      setIsThinking(false);

      if (action) {
        setDispatchedAction(action);
        onDispatch(action);
      }
    };

    const onError = (err) => {
      const errMsg = {
        role: 'assistant',
        content: `⚠️ **Error**: ${err.message}`,
        isError: true,
        id: msgIdRef.current++
      };
      setMessages(prev => [...prev, errMsg]);
      setStreamingContent('');
      setIsThinking(false);
    };

    // ── WebLLM download confirmation flow ──────────────────────────────────
    if (backend === 'webllm') {
      const isLoaded = webLLMLoadedModel === webllmModel && webLLMEngine;
      if (!isLoaded && webllmStatus === 'idle') {
        const modelInfo = WEBLLM_MODELS.find(m => m.id === webllmModel);
        setWebllmStatus('confirm');
        // Store pending message to resume after confirmation
        pendingWebLLMRef.current = { history, onToken, onDone, onError };
        setIsThinking(false);
        return;
      }
      if (webllmStatus === 'loading') {
        onError(new Error('Model is still loading. Please wait.'));
        return;
      }
    }

    // ── Dispatch to backend ────────────────────────────────────────────────
    if (backend === 'gemini') {
      await callGemini(history, geminiKey, 'gemini-2.0-flash', onToken, onDone, onError);
    } else if (backend === 'ollama') {
      await callOllama(history, ollamaModel, ollamaBaseUrl, onToken, onDone, onError);
    } else if (backend === 'webllm') {
      await callWebLLM(history, webllmModel, onToken, onDone,
        (progress, text) => {
          setWebllmProgress(Math.round(progress * 100));
          setWebllmStatusText(text);
        },
        onError
      );
    }
  }, [messages, isThinking, backend, geminiKey, ollamaModel, ollamaBaseUrl, webllmModel, webllmStatus, activeTab, currentOutput, onDispatch]);

  // ── Confirm WebLLM download ────────────────────────────────────────────────
  const confirmWebLLMDownload = async () => {
    setWebllmStatus('loading');
    setWebllmProgress(0);
    const pending = pendingWebLLMRef.current;
    if (!pending) return;
    setIsThinking(true);

    await callWebLLM(
      pending.history, webllmModel,
      pending.onToken, pending.onDone,
      (progress, text) => {
        setWebllmProgress(Math.round(progress * 100));
        setWebllmStatusText(text);
        if (progress >= 1) setWebllmStatus('ready');
      },
      (err) => {
        setWebllmStatus('idle');
        pending.onError(err);
      }
    );
    pendingWebLLMRef.current = null;
    if (webllmStatus !== 'idle') setWebllmStatus('ready');
  };

  // ── Textarea auto-resize + Enter to send ──────────────────────────────────
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(input); }
  };

  // ── Suggested prompts ──────────────────────────────────────────────────────
  const suggestions = [
    "Make a cinematic video of a futuristic city at night",
    "Enhance my prompt to be more detailed",
    "Create a cyberpunk anime portrait",
    "What can you help me with?",
  ];

  // ── UI ─────────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 900,
          background: 'rgba(0,0,0,0.4)',
          backdropFilter: 'blur(4px)',
          opacity: isOpen ? 1 : 0,
          pointerEvents: isOpen ? 'auto' : 'none',
          transition: 'opacity 0.3s ease'
        }}
      />

      {/* Panel */}
      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0,
        width: '420px', maxWidth: '100vw',
        zIndex: 901,
        display: 'flex', flexDirection: 'column',
        background: 'linear-gradient(135deg, rgba(18,18,26,0.98) 0%, rgba(12,12,20,0.99) 100%)',
        borderLeft: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '-20px 0 60px rgba(0,0,0,0.5)',
        transform: isOpen ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.35s cubic-bezier(0.4,0,0.2,1)',
      }}>

        {/* ── Header ── */}
        <div style={{
          padding: '18px 20px 14px',
          borderBottom: '1px solid rgba(255,255,255,0.07)',
          background: 'linear-gradient(180deg, rgba(139,92,246,0.12) 0%, transparent 100%)',
          flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifycontent: 'space-between', marginBottom: '14px', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '34px', height: '34px', borderRadius: '10px',
                background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 0 16px rgba(139,92,246,0.5)'
              }}>
                <Brain size={18} color="white" />
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1rem', color: 'white' }}>
                  AI Director
                </div>
                <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.4)' }}>
                  Powered by {backend === 'gemini' ? 'Gemini' : backend === 'ollama' ? 'Ollama' : 'WebLLM'}
                  {webllmStatus === 'ready' && backend === 'webllm' && <span style={{ color: '#10b981', marginLeft: '4px' }}>● loaded</span>}
                </div>
              </div>
            </div>
            <button onClick={onClose} style={{
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '8px', padding: '6px', cursor: 'pointer', color: 'rgba(255,255,255,0.7)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'background 0.2s'
            }}>
              <X size={18} />
            </button>
          </div>

          {/* Backend Selector */}
          <div style={{ marginTop: '10px' }}>
            <select
              value={backend}
              onChange={e => setBackend(e.target.value)}
              style={{
                width: '100%', padding: '8px 10px', borderRadius: '8px', fontSize: '0.85rem',
                background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.9)', cursor: 'pointer', fontWeight: 600
              }}
            >
              <option value="gemini">☁️ Gemini API (Remote)</option>
              <option value="ollama">🏠 Ollama (Local Server)</option>
              <option value="webllm">🧠 WebLLM (In-Browser Local)</option>
            </select>
          </div>

          {/* Model selectors */}
          {backend === 'webllm' && (
            <div style={{ marginTop: '10px' }}>
              <select
                value={webllmModel}
                onChange={e => { setWebllmModel(e.target.value); setWebllmStatus('idle'); webLLMEngine = null; webLLMLoadedModel = null; }}
                style={{
                  width: '100%', padding: '7px 10px', borderRadius: '8px', fontSize: '0.8rem',
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                  color: 'rgba(255,255,255,0.8)', cursor: 'pointer'
                }}
              >
                {WEBLLM_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.label} — {m.size} ({m.speed})</option>
                ))}
              </select>
            </div>
          )}

          {backend === 'ollama' && ollamaModels.length > 0 && (
            <div style={{ marginTop: '10px' }}>
              <select
                value={ollamaModel}
                onChange={e => setOllamaModel(e.target.value)}
                style={{
                  width: '100%', padding: '7px 10px', borderRadius: '8px', fontSize: '0.8rem',
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                  color: 'rgba(255,255,255,0.8)', cursor: 'pointer'
                }}
              >
                {ollamaModels.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          )}
        </div>

        {/* ── Ollama Warning & Setup Help ── */}
        {backend === 'ollama' && ollamaModels.length === 0 && (
          <div style={{
            margin: '12px 16px 0', padding: '12px 14px', borderRadius: '10px',
            background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
            display: 'flex', flexDirection: 'column', gap: '10px', flexShrink: 0
          }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
              <AlertTriangle size={16} style={{ color: '#f59e0b', flexShrink: 0, marginTop: '1px' }} />
              <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.7)', lineHeight: 1.5, flex: 1 }}>
                <strong style={{ color: '#f59e0b' }}>Ollama is not connected.</strong>{' '}
                {window.location.protocol === 'https:' && ollamaBaseUrl.startsWith('http:')
                  ? <>Your browser blocks <code style={{background:'rgba(0,0,0,0.3)',padding:'1px 4px',borderRadius:'3px'}}>http://</code> connections from HTTPS pages. You need to use <b>ngrok</b> to create a secure tunnel, then paste the <code style={{background:'rgba(0,0,0,0.3)',padding:'1px 4px',borderRadius:'3px'}}>https://</code> URL in Settings.</>
                  : <>Make sure Ollama is running and started with <code style={{background:'rgba(0,0,0,0.3)',padding:'1px 4px',borderRadius:'3px'}}>OLLAMA_ORIGINS="*"</code>.</>
                }
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => setOllamaRetry(r => r + 1)}
                    style={{ padding: '4px 10px', background: 'rgba(245,158,11,0.25)', border: '1px solid rgba(245,158,11,0.5)', borderRadius: '5px', color: '#f59e0b', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <RefreshCw size={10} /> Retry Connection
                  </button>
                  <button
                    onClick={() => setShowOllamaHelp(!showOllamaHelp)}
                    style={{ padding: '4px 8px', background: 'rgba(245,158,11,0.15)', border: 'none', borderRadius: '5px', color: '#f59e0b', cursor: 'pointer', fontSize: '0.7rem', fontWeight: 600 }}
                  >
                    {showOllamaHelp ? '▲ Hide Instructions' : '▼ Show Setup Guide'}
                  </button>
                </div>
              </div>
            </div>


            {showOllamaHelp && (
              <div style={{ paddingTop: '10px', borderTop: '1px solid rgba(245,158,11,0.2)', fontSize: '0.71rem', color: 'rgba(255,255,255,0.85)', lineHeight: 1.7 }}>
                <strong style={{ display: 'block', marginBottom: '6px', color: 'white', fontSize: '0.78rem' }}>🔌 How to connect Ollama to 7rakni (via ngrok)</strong>
                <p style={{ marginBottom: '10px', color: 'rgba(255,255,255,0.55)', fontSize: '0.69rem' }}>ngrok creates a secure HTTPS tunnel from the web to your local Ollama — free and takes ~2 minutes.</p>

                <strong style={{ display: 'block', color: '#60a5fa', marginBottom: '4px' }}>&#x1F5A5; Windows</strong>
                <ol style={{ paddingLeft: '16px', margin: '0 0 12px 0', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <li>Quit Ollama from the <b>system tray</b> (bottom-right).</li>
                  <li>Open <b>PowerShell</b> and run:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px',wordBreak:'break-all'}}>$env:OLLAMA_ORIGINS="*"; ollama serve</code>
                  </li>
                  <li>Open a <b>2nd PowerShell</b> and run:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px'}}>ollama run llama3.2</code>
                  </li>
                  <li>Install ngrok — open a <b>3rd PowerShell</b> and run:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px'}}>winget install ngrok</code>
                    <span style={{color:'rgba(255,255,255,0.45)',fontSize:'0.67rem'}}> Or download from <a href="https://ngrok.com/download" target="_blank" rel="noreferrer" style={{color:'#f59e0b'}}>ngrok.com/download</a></span>
                  </li>
                  <li>Sign up free at <a href="https://dashboard.ngrok.com/signup" target="_blank" rel="noreferrer" style={{color:'#f59e0b'}}>dashboard.ngrok.com</a>, then copy your <b>Auth Token</b>.</li>
                  <li>In PowerShell, run:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px',wordBreak:'break-all'}}>ngrok config add-authtoken YOUR_TOKEN_HERE</code>
                  </li>
                  <li>Start the tunnel:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px'}}>ngrok http 11434</code>
                  </li>
                  <li>Copy the <b style={{color:'#34d399'}}>https://</b> URL shown (e.g. <code>https://abc123.ngrok-free.app</code>)</li>
                  <li>Go to <b>Admin Settings (⚙️)</b> → paste into <b>Ollama Address</b> → <b>Save</b>. Done! 🎉</li>
                </ol>

                <strong style={{ display: 'block', color: '#34d399', marginBottom: '4px' }}>🍎 Mac / Linux</strong>
                <ol style={{ paddingLeft: '16px', margin: '0', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <li>Quit Ollama from the <b>top menu bar</b>.</li>
                  <li>Open <b>Terminal</b> and run:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px',wordBreak:'break-all'}}>OLLAMA_ORIGINS="*" ollama serve</code>
                  </li>
                  <li>Open a <b>2nd Terminal tab</b> and run:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px'}}>ollama run llama3.2</code>
                  </li>
                  <li>Install ngrok:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px'}}>brew install ngrok/ngrok/ngrok</code>
                    <span style={{color:'rgba(255,255,255,0.45)',fontSize:'0.67rem'}}> Or download from <a href="https://ngrok.com/download" target="_blank" rel="noreferrer" style={{color:'#f59e0b'}}>ngrok.com/download</a></span>
                  </li>
                  <li>Sign up free at <a href="https://dashboard.ngrok.com/signup" target="_blank" rel="noreferrer" style={{color:'#f59e0b'}}>dashboard.ngrok.com</a>, then copy your <b>Auth Token</b>.</li>
                  <li>In Terminal, run:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px',wordBreak:'break-all'}}>ngrok config add-authtoken YOUR_TOKEN_HERE</code>
                  </li>
                  <li>Start the tunnel:<br/>
                    <code style={{background:'rgba(0,0,0,0.35)',padding:'3px 7px',borderRadius:'4px',display:'block',marginTop:'3px'}}>ngrok http 11434</code>
                  </li>
                  <li>Copy the <b style={{color:'#34d399'}}>https://</b> URL shown.</li>
                  <li>Go to <b>Admin Settings (⚙️)</b> → paste into <b>Ollama Address</b> → <b>Save</b>. Done! 🎉</li>
                </ol>
              </div>
            )}
          </div>
        )}

        {/* ── WebLLM Confirmation Dialog ── */}
        {backend === 'webllm' && webllmStatus === 'confirm' && (
          <div style={{
            margin: '12px 16px 0', padding: '16px', borderRadius: '12px',
            background: 'rgba(139,92,246,0.1)', border: '1px solid rgba(139,92,246,0.3)',
            flexShrink: 0
          }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '12px' }}>
              <Download size={16} style={{ color: '#a78bfa', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#c4b5fd', marginBottom: '4px' }}>
                  Download AI Model to Browser?
                </div>
                <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.55)', lineHeight: 1.5 }}>
                  {WEBLLM_MODELS.find(m => m.id === webllmModel)?.label} ({WEBLLM_MODELS.find(m => m.id === webllmModel)?.size}) will download and run entirely in your browser. It will be cached after the first download.
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={confirmWebLLMDownload}
                style={{
                  flex: 1, padding: '9px', borderRadius: '8px', border: 'none',
                  background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
                  color: 'white', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer'
                }}
              >
                Download &amp; Run
              </button>
              <button
                onClick={() => { setWebllmStatus('idle'); pendingWebLLMRef.current = null; }}
                style={{
                  padding: '9px 16px', borderRadius: '8px', cursor: 'pointer',
                  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
                  color: 'rgba(255,255,255,0.6)', fontSize: '0.82rem'
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* ── WebLLM Progress Bar ── */}
        {backend === 'webllm' && webllmStatus === 'loading' && (
          <div style={{ margin: '12px 16px 0', flexShrink: 0 }}>
            <div style={{ display: 'flex', justifycontent: 'space-between', marginBottom: '6px', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>
                {webllmStatusText || 'Loading model...'}
              </span>
              <span style={{ fontSize: '0.75rem', color: '#a78bfa', fontWeight: 600 }}>{webllmProgress}%</span>
            </div>
            <div style={{ height: '4px', background: 'rgba(255,255,255,0.08)', borderRadius: '2px', overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: '2px',
                background: 'linear-gradient(90deg, #7c3aed, #a855f7)',
                width: `${webllmProgress}%`, transition: 'width 0.3s ease'
              }} />
            </div>
          </div>
        )}

        {/* ── Messages ── */}
        <div style={{
          flex: 1, overflowY: 'auto', padding: '16px',
          display: 'flex', flexDirection: 'column', gap: '12px',
          scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.1) transparent'
        }}>

          {/* Suggestion chips - show when only greeting exists */}
          {messages.length === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
              <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.35)', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Try asking...</div>
              {suggestions.map((s, i) => (
                <button key={i} onClick={() => sendMessage(s)} style={{
                  padding: '9px 12px', borderRadius: '8px', textAlign: 'left',
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                  color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem', cursor: 'pointer',
                  transition: 'all 0.2s', lineHeight: 1.4
                }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(139,92,246,0.1)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Chat messages */}
          {messages.map(msg => (
            <div key={msg.id} style={{
              display: 'flex', flexDirection: 'column',
              alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
              gap: '4px'
            }}>
              <div style={{
                maxWidth: '85%',
                padding: '10px 14px',
                borderRadius: msg.role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                background: msg.role === 'user'
                  ? 'linear-gradient(135deg, #7c3aed, #a855f7)'
                  : msg.isError
                    ? 'rgba(239,68,68,0.12)'
                    : 'rgba(255,255,255,0.06)',
                border: msg.role === 'user' ? 'none' : msg.isError
                  ? '1px solid rgba(239,68,68,0.3)'
                  : '1px solid rgba(255,255,255,0.08)',
                fontSize: '0.84rem',
                lineHeight: 1.55,
                color: msg.role === 'user' ? 'white' : 'rgba(255,255,255,0.85)',
              }}>
                <span dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }} />
              </div>

              {/* Action chip */}
              {msg.action && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '5px 10px', borderRadius: '20px', marginTop: '2px',
                  background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.25)',
                }}>
                  <ArrowRight size={12} style={{ color: '#10b981' }} />
                  <span style={{ fontSize: '0.72rem', color: '#34d399', fontWeight: 500 }}>
                    {msg.action.action === 'navigate'
                      ? `Navigated to ${msg.action.tab}`
                      : msg.action.action === 'generate'
                        ? `Pre-filled ${msg.action.tool} · "${(msg.action.prompt || '').slice(0, 40)}${(msg.action.prompt?.length || 0) > 40 ? '...' : ''}"`
                        : 'Action dispatched'}
                  </span>
                </div>
              )}
            </div>
          ))}

          {/* Streaming message */}
          {(isThinking || streamingContent) && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <div style={{
                maxWidth: '85%', padding: '10px 14px',
                borderRadius: '14px 14px 14px 4px',
                background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)',
                fontSize: '0.84rem', lineHeight: 1.55, color: 'rgba(255,255,255,0.85)'
              }}>
                {streamingContent ? (
                  <>
                    <span dangerouslySetInnerHTML={{ __html: renderMarkdown(streamingContent) }} />
                    <span style={{ display: 'inline-block', width: '2px', height: '14px', background: '#a78bfa', marginLeft: '2px', verticalAlign: 'middle', animation: 'blink 1s infinite' }} />
                  </>
                ) : (
                  <div style={{ display: 'flex', gap: '4px', alignItems: 'center', height: '18px' }}>
                    {[0, 1, 2].map(i => (
                      <div key={i} style={{
                        width: '6px', height: '6px', borderRadius: '50%',
                        background: '#a78bfa',
                        animation: `bounce 1.2s ${i * 0.2}s infinite`
                      }} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* ── Input Footer ── */}
        <div style={{
          padding: '14px 16px',
          borderTop: '1px solid rgba(255,255,255,0.07)',
          background: 'rgba(0,0,0,0.2)',
          flexShrink: 0
        }}>
          <div style={{
            display: 'flex', gap: '8px', alignItems: 'flex-end',
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '12px', padding: '8px 10px',
          }}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe what you want to create..."
              rows={1}
              disabled={isThinking || webllmStatus === 'loading'}
              style={{
                flex: 1, resize: 'none', background: 'transparent', border: 'none', outline: 'none',
                color: 'white', fontSize: '0.84rem', lineHeight: 1.5, maxHeight: '120px',
                overflowY: 'auto', fontFamily: 'inherit', padding: 0,
                opacity: (isThinking || webllmStatus === 'loading') ? 0.5 : 1
              }}
              onInput={e => {
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
              }}
            />
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
              <button
                onClick={isListening ? stopListening : startListening}
                style={{
                  width: '32px', height: '32px', borderRadius: '8px', border: 'none',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: isListening ? 'rgba(239,68,68,0.2)' : 'rgba(255,255,255,0.06)',
                  color: isListening ? '#f87171' : 'rgba(255,255,255,0.4)',
                  transition: 'all 0.2s'
                }}
                title={isListening ? 'Stop listening' : 'Voice input'}
              >
                {isListening ? <MicOff size={15} /> : <Mic size={15} />}
              </button>
              <button
                onClick={() => sendMessage(input)}
                disabled={!input.trim() || isThinking || webllmStatus === 'loading'}
                style={{
                  width: '32px', height: '32px', borderRadius: '8px', border: 'none',
                  cursor: (!input.trim() || isThinking) ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: (!input.trim() || isThinking)
                    ? 'rgba(255,255,255,0.06)'
                    : 'linear-gradient(135deg, #7c3aed, #a855f7)',
                  color: (!input.trim() || isThinking) ? 'rgba(255,255,255,0.25)' : 'white',
                  transition: 'all 0.2s',
                  boxShadow: (!input.trim() || isThinking) ? 'none' : '0 0 12px rgba(139,92,246,0.4)'
                }}
              >
                {isThinking ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={15} />}
              </button>
            </div>
          </div>
          <div style={{ textAlign: 'center', marginTop: '8px', fontSize: '0.65rem', color: 'rgba(255,255,255,0.2)' }}>
            Enter to send · Shift+Enter for new line
          </div>
        </div>
      </div>

      {/* CSS animations */}
      <style>{`
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
        @keyframes bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-6px)} }
        @keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
      `}</style>
    </>
  );
}
