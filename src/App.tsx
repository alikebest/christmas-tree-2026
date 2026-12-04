import { Component, type ErrorInfo, type ReactNode, useCallback, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { THEMES, TREE_CONFIG, type SceneMode, type ThemeId } from './config/themes';
import { ChristmasScene, type GestureVelocity } from './components/scene/ChristmasScene';
import { OverlayUI } from './components/ui/OverlayUI';
import { PhotoModal } from './components/ui/PhotoModal';
import { GestureController } from './components/GestureController';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class SceneErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'WebGL 场景渲染异常' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D Scene Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fallback-screen">
          <div className="fallback-card glass-panel">
            <h2>3D 场景初始化遇到问题</h2>
            <p>{this.state.message}</p>
            <button
              type="button"
              className="primary-cta"
              onClick={() => window.location.reload()}
            >
              重新加载页面
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [themeId, setThemeId] = useState<ThemeId>('obsidian-gold');
  const [mode, setMode] = useState<SceneMode>('FORMED');
  const [autoRotate, setAutoRotate] = useState(true);
  const [showSnow, setShowSnow] = useState(true);
  const [snowCount, setSnowCount] = useState(TREE_CONFIG.snowCount);
  const [showPhotos, setShowPhotos] = useState(true);
  const [gestureEnabled, setGestureEnabled] = useState(false);
  const [gestureDebug, setGestureDebug] = useState(false);
  const [gestureStatus, setGestureStatus] = useState('准备启动手势识别...');
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number | null>(null);
  const [zenMode, setZenMode] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);

  const gestureVelocityRef = useRef<GestureVelocity>({ azimuth: 0, polar: 0 });
  const theme = THEMES[themeId];

  const handleToggleMode = useCallback(() => {
    setMode((prev) => (prev === 'FORMED' ? 'CHAOS' : 'FORMED'));
  }, []);

  const handleToggleGesture = useCallback(() => {
    setGestureEnabled((prev) => {
      const next = !prev;
      if (!next) {
        setGestureDebug(false);
      }
      return next;
    });
  }, []);

  const handleToggleSnow = useCallback(() => {
    setShowSnow((prev) => {
      const next = !prev;
      if (next && snowCount === 0) {
        setSnowCount(TREE_CONFIG.snowCount);
      }
      return next;
    });
  }, [snowCount]);

  const handleChangeSnowCount = useCallback((nextCount: number) => {
    setSnowCount(nextCount);
    if (nextCount > 0) {
      setShowSnow(true);
    }
  }, []);

  const handleResetView = useCallback(() => {
    setResetSignal((n) => n + 1);
  }, []);

  return (
    <div
      className="app-shell"
      style={
        {
          '--accent': theme.accent,
          '--accent-soft': theme.accentSoft,
          '--scene-bg': theme.background,
        } as React.CSSProperties
      }
    >
      {/* Subtle Ambient Vignette Backdrop */}
      <div className="ambient-glow" aria-hidden="true" />

      {/* 3D WebGL Canvas */}
      <div className="canvas-stage">
        <SceneErrorBoundary>
          <Canvas
            dpr={[1, 2]}
            gl={{
              antialias: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.08,
              powerPreference: 'high-performance',
            }}
            onCreated={() => {
              requestAnimationFrame(() => setSceneReady(true));
            }}
          >
            <ChristmasScene
              mode={mode}
              theme={theme}
              autoRotate={autoRotate}
              showSnow={showSnow}
              snowCount={snowCount}
              showPhotos={showPhotos}
              galleryOpen={selectedPhotoIndex !== null}
              resetSignal={resetSignal}
              gestureVelocityRef={gestureVelocityRef}
              onSelectPhoto={setSelectedPhotoIndex}
            />
          </Canvas>
        </SceneErrorBoundary>
      </div>

      {/* Glassmorphic HUD */}
      <OverlayUI
        theme={theme}
        mode={mode}
        autoRotate={autoRotate}
        showSnow={showSnow}
        snowCount={snowCount}
        showPhotos={showPhotos}
        gestureEnabled={gestureEnabled}
        gestureDebug={gestureDebug}
        gestureStatus={gestureStatus}
        zenMode={zenMode}
        onSelectTheme={setThemeId}
        onToggleMode={handleToggleMode}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        onToggleSnow={handleToggleSnow}
        onChangeSnowCount={handleChangeSnowCount}
        onTogglePhotos={() => setShowPhotos((v) => !v)}
        onToggleGesture={handleToggleGesture}
        onToggleGestureDebug={() => setGestureDebug((v) => !v)}
        onResetView={handleResetView}
        onToggleZenMode={() => setZenMode((v) => !v)}
      />

      {/* On-Demand AI Gesture Controller */}
      <GestureController
        enabled={gestureEnabled}
        debugMode={gestureDebug}
        onModeChange={setMode}
        onStatusChange={setGestureStatus}
        velocityRef={gestureVelocityRef}
      />

      {/* Polaroid Photo Lightbox */}
      <PhotoModal
        photoIndex={selectedPhotoIndex}
        onClose={() => setSelectedPhotoIndex(null)}
        onChangeIndex={setSelectedPhotoIndex}
      />

      {/* Smooth Entry Loading Veil */}
      <div className={`loading-veil ${sceneReady ? 'is-ready' : ''}`} aria-hidden={sceneReady}>
        <div className="loading-star" />
        <p>正在点亮星光圣诞树...</p>
      </div>
    </div>
  );
}
