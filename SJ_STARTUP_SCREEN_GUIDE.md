# SJ Startup SplashScreen Integration Guide

This guide provides instructions for using and replicating the **SJ 3D Animated Startup SplashScreen** across React Web, React Native / Expo, and HTML projects.

---

## Included Startup Screen Files

- **`SJSplashScreen.tsx`**: React (TypeScript / JavaScript) Component for Web applications (Vite, Next.js, Create React App).
- **`SJSplashScreen.html`**: Standalone HTML5 / CSS3 page with embedded zero-dependency JavaScript animations.
- **`SJ_STARTUP_SCREEN_GUIDE.md`**: Complete setup guide and usage documentation.

---

## 1. Quick Usage Example (React / Web / Vite)

Copy `SJSplashScreen.tsx` into your project's `src/` directory and render it at app launch inside your main component (e.g. `App.jsx` or `App.tsx`):

```tsx
import React, { useState } from 'react';
import SJSplashScreen from './SJSplashScreen';

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <>
      {showSplash && (
        <SJSplashScreen
          duration={2800} 
          onFinished={() => setShowSplash(false)} 
        />
      )}
      
      {/* Main App Content */}
      <div className="app-main">
        <h1>Welcome to 7rakni Studio</h1>
      </div>
    </>
  );
}
```

---

## 2. React Native / Expo Setup Instructions

> **Note on Mobile Runtimes**: Standard Web HTML DOM tags (`<div>`, `<span>`, `<h1>`, `<style>`) are not natively rendered by React Native. If you are importing the splash screen into a **React Native / Expo** app, use the native component implementation below (`SJSplashScreen.native.tsx`).

### React Native / Expo Component (`SJSplashScreen.native.tsx`)

Create a file named `SJSplashScreen.tsx` in your Expo or React Native app:

```tsx
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity, Dimensions } from 'react-native';

interface SJSplashScreenProps {
  onFinished?: () => void;
  duration?: number;
}

export default function SJSplashScreen({ onFinished, duration = 2800 }: SJSplashScreenProps) {
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('Initializing 7rakni Studio...');
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start spin animation
    Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 4000,
        useNativeDriver: true,
      })
    ).start();

    // Progress counter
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
        handleFinish();
      }
    }, 40);

    return () => clearInterval(interval);
  }, []);

  const handleFinish = () => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 500,
      useNativeDriver: true,
    }).start(() => {
      if (onFinished) onFinished();
    });
  };

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <View style={styles.card}>
        <View style={styles.logoContainer}>
          <Animated.View style={[styles.logoBadge, { transform: [{ rotateY: spin }] }]}>
            <Text style={styles.logoText}>SJ</Text>
          </Animated.View>
        </View>

        <View style={styles.brandHeader}>
          <Text style={styles.title}>7rakni<Text style={styles.highlight}>.ai</Text></Text>
          <Text style={styles.subtitle}>Next-Gen AI Motion & Media Studio</Text>
        </View>

        <View style={styles.progressContainer}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progress}%` }]} />
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.status}>{statusText}</Text>
            <Text style={styles.percent}>{progress}%</Text>
          </View>
        </View>

        <TouchableOpacity onPress={handleFinish} activeOpacity={0.7}>
          <Text style={styles.skipText}>Skip Intro →</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#090a0f',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 99999,
  },
  card: {
    width: width * 0.88,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  logoContainer: {
    width: 100,
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  logoBadge: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#a855f7',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#a855f7',
    shadowRadius: 15,
    shadowOpacity: 0.8,
  },
  logoText: {
    fontSize: 32,
    fontWeight: '900',
    color: '#ffffff',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#ffffff',
  },
  highlight: {
    color: '#06b6d4',
  },
  subtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    marginTop: 4,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  progressContainer: {
    width: '100%',
    marginBottom: 16,
  },
  track: {
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  fill: {
    height: '100%',
    backgroundColor: '#06b6d4',
    borderRadius: 4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  status: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  percent: {
    fontSize: 12,
    color: '#06b6d4',
    fontWeight: '700',
  },
  skipText: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.5)',
    fontWeight: '500',
  },
});
```

---

## 3. Pure HTML / Mobile Webview Integration

If you need to use the splash screen in a mobile Webview or standalone HTML landing page:

1. Open or copy `SJSplashScreen.html`.
2. Include the container `<div id="sj-splash">...</div>` at the top of your `<body>`.
3. Adjust the duration setting in `<script>` if desired (default `2800` ms).

---

## Component Properties (Props)

| Prop | Type | Default | Description |
|---|---|---|---|
| `onFinished` | `() => void` | `undefined` | Callback invoked when splash animation completes or when user clicks "Skip Intro". |
| `duration` | `number` | `2800` | Duration in milliseconds for progress bar to reach 100%. |

---
