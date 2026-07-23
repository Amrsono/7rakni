import React, { useState, useEffect } from 'react';

interface SJSplashScreenProps {
  onFinished?: () => void;
  duration?: number;
}

export default function SJSplashScreen({ onFinished, duration = 2800 }: SJSplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('Initializing 7rakni Studio...');
  const [isFading, setIsFading] = useState(false);

  useEffect(() => {
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.floor((elapsed / duration) * 100));
      setProgress(pct);

      if (pct < 30) {
        setStatusText('Initializing Neural Engine...');
      } else if (pct < 60) {
        setStatusText('Loading AI Motion Models...');
      } else if (pct < 90) {
        setStatusText('Preparing Creative Canvas...');
      } else {
        setStatusText('Ready! Welcome to 7rakni');
      }

      if (pct >= 100) {
        clearInterval(interval);
        setIsFading(true);
        setTimeout(() => {
          if (onFinished) onFinished();
        }, 500);
      }
    }, 40);

    return () => clearInterval(interval);
  }, [duration, onFinished]);

  const handleSkip = () => {
    setIsFading(true);
    setTimeout(() => {
      if (onFinished) onFinished();
    }, 300);
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: '#090a0f',
        backgroundImage: 'radial-gradient(circle at 50% 40%, rgba(139, 92, 246, 0.15) 0%, rgba(6, 182, 212, 0.08) 40%, rgba(9, 10, 15, 0.98) 80%)',
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#ffffff',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
        opacity: isFading ? 0 : 1,
        transform: isFading ? 'scale(1.04)' : 'scale(1)',
        transition: 'opacity 0.5s ease-out, transform 0.5s ease-out',
        pointerEvents: isFading ? 'none' : 'auto',
        overflow: 'hidden'
      }}
    >
      {/* Background Glow Effects */}
      <div
        style={{
          position: 'absolute',
          width: '500px',
          height: '500px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(139, 92, 246, 0.25) 0%, rgba(0, 0, 0, 0) 70%)',
          filter: 'blur(60px)',
          animation: 'sjPulse 4s infinite alternate ease-in-out'
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: '400px',
          height: '400px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(6, 182, 212, 0.2) 0%, rgba(0, 0, 0, 0) 70%)',
          filter: 'blur(50px)',
          animation: 'sjPulse 3s infinite alternate-reverse ease-in-out'
        }}
      />

      {/* Main Glass Card */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '28px',
          padding: '40px',
          borderRadius: '24px',
          background: 'rgba(15, 23, 42, 0.45)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5), inset 0 1px 1px rgba(255, 255, 255, 0.15)',
          maxWidth: '440px',
          width: '90%'
        }}
      >
        {/* Animated Brand Logo */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div
            style={{
              width: '84px',
              height: '84px',
              borderRadius: '22px',
              background: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '2.8rem',
              fontWeight: 900,
              color: '#ffffff',
              boxShadow: '0 0 35px rgba(139, 92, 246, 0.6), inset 0 2px 4px rgba(255, 255, 255, 0.4)',
              textShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
              transform: 'rotate(-3deg)'
            }}
          >
            7
          </div>
          {/* Spinner Ring */}
          <div
            style={{
              position: 'absolute',
              width: '104px',
              height: '104px',
              borderRadius: '28px',
              border: '2px dashed rgba(6, 182, 212, 0.6)',
              animation: 'sjSpin 10s linear infinite'
            }}
          />
        </div>

        {/* Brand Header */}
        <div style={{ textAlign: 'center' }}>
          <h1
            style={{
              fontSize: '2.2rem',
              fontWeight: 800,
              margin: 0,
              letterSpacing: '-0.02em',
              background: 'linear-gradient(135deg, #ffffff 0%, #cbd5e1 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent'
            }}
          >
            7rakni<span style={{ color: '#06b6d4' }}>.ai</span>
          </h1>
          <p
            style={{
              fontSize: '0.88rem',
              color: 'rgba(255, 255, 255, 0.6)',
              margin: '6px 0 0 0',
              fontWeight: 500,
              letterSpacing: '0.05em',
              textTransform: 'uppercase'
            }}
          >
            Next-Gen AI Motion &amp; Media Studio
          </p>
        </div>

        {/* Progress Bar Container */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div
            style={{
              width: '100%',
              height: '8px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              borderRadius: '999px',
              overflow: 'hidden',
              padding: '2px',
              border: '1px solid rgba(255, 255, 255, 0.1)'
            }}
          >
            <div
              style={{
                width: `${progress}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #8b5cf6 0%, #06b6d4 100%)',
                borderRadius: '999px',
                transition: 'width 0.1s ease-out',
                boxShadow: '0 0 12px rgba(6, 182, 212, 0.8)'
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
            <span style={{ color: 'rgba(255, 255, 255, 0.7)', fontWeight: 500 }}>{statusText}</span>
            <span style={{ color: '#06b6d4', fontWeight: 700, fontFamily: 'monospace' }}>{progress}%</span>
          </div>
        </div>

        {/* Skip Button */}
        <button
          onClick={handleSkip}
          style={{
            marginTop: '8px',
            background: 'transparent',
            border: 'none',
            color: 'rgba(255, 255, 255, 0.4)',
            fontSize: '0.8rem',
            cursor: 'pointer',
            padding: '4px 12px',
            borderRadius: '6px',
            transition: 'all 0.2s',
            fontWeight: 500
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = 'rgba(255, 255, 255, 0.8)')}
          onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(255, 255, 255, 0.4)')}
        >
          Skip Intro &rarr;
        </button>
      </div>

      <style>{`
        @keyframes sjPulse {
          0% { transform: scale(0.9) translate(-10px, -10px); opacity: 0.5; }
          100% { transform: scale(1.1) translate(10px, 10px); opacity: 0.9; }
        }
        @keyframes sjSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
