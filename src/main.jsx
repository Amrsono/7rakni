import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// Global error handling for Electron debugging
window.addEventListener('error', (event) => {
  console.error('CRITICAL UI ERROR:', event.error);
  // Only alert if we're not in dev
  if (typeof window !== 'undefined' && !window.location.host.includes('localhost')) {
    // Hidden div for error reporting if screen is black
    const errDiv = document.createElement('div');
    errDiv.style.position = 'fixed';
    errDiv.style.top = '0';
    errDiv.style.left = '0';
    errDiv.style.zIndex = '100000';
    errDiv.style.background = 'rgba(255,0,0,0.8)';
    errDiv.style.color = 'white';
    errDiv.style.padding = '20px';
    errDiv.style.fontFamily = 'monospace';
    errDiv.innerText = 'UI Crash: ' + event.error?.message + '\n' + event.error?.stack;
    document.body.appendChild(errDiv);
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
