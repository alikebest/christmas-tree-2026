import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { PHOTO_ITEMS, THEMES, TREE_CONFIG, type SceneMode, type ThemeId } from './config/themes';
import { ChristmasScene, type GestureCameraInput } from './components/scene/ChristmasScene';
import { OverlayUI, type MusicPlayback } from './components/ui/OverlayUI';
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
  const [photoPlayback, setPhotoPlayback] = useState<{ index: number; autoPlay: boolean; visible: boolean } | null>(null);
  const [musicPlayback, setMusicPlayback] = useState<MusicPlayback>('paused');
  const [zenMode, setZenMode] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);

  const gestureCameraInputRef = useRef<GestureCameraInput>({ azimuthDelta: 0, polarDelta: 0, zoomDelta: 0 });
  const musicRef = useRef<HTMLAudioElement>(null);
  const theme = THEMES[themeId];
  const selectedPhotoIndex = photoPlayback?.visible ? photoPlayback.index : null;
  const galleryOpen = selectedPhotoIndex !== null;
  const autoPlayPhotos = photoPlayback?.autoPlay ?? false;

  useEffect(() => {
    if (!autoPlayPhotos || selectedPhotoIndex === null || PHOTO_ITEMS.length < 2) return;
    const timer = window.setTimeout(() => {
      setPhotoPlayback((current) => {
        if (!current?.visible || !current.autoPlay || current.index !== selectedPhotoIndex) return current;
        return { ...current, index: (current.index + 1) % PHOTO_ITEMS.length };
      });
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [autoPlayPhotos, selectedPhotoIndex]);

  const handleSelectPhoto = useCallback((index: number) => {
    setPhotoPlayback((current) => ({ index, autoPlay: current?.autoPlay ?? false, visible: true }));
  }, []);

  const handleChangePhotoIndex = useCallback((index: number) => {
    setPhotoPlayback((current) => current?.visible ? { ...current, index } : current);
  }, []);

  const handleCloseGallery = useCallback(() => setPhotoPlayback(null), []);

  const handleHideGallery = useCallback(() => {
    setPhotoPlayback((current) => current?.visible ? { ...current, visible: false, autoPlay: false } : current);
  }, []);

  const handleTogglePhotoPlayback = useCallback(() => {
    if (PHOTO_ITEMS.length === 0) return false;
    setPhotoPlayback((current) => current?.visible
      ? { ...current, autoPlay: !current.autoPlay }
      : { index: current?.index ?? 0, autoPlay: true, visible: true }
    );
    return true;
  }, []);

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

  const handleToggleMusic = useCallback(() => {
    const music = musicRef.current;
    if (!music) return;

    if (!music.paused) {
      music.pause();
      return;
    }

    void music.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setMusicPlayback('error');
    });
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

      <audio
        ref={musicRef}
        src={`${import.meta.env.BASE_URL}Christmas.mp3`}
        preload="none"
        loop
        hidden
        onPlay={() => setMusicPlayback('buffering')}
        onPlaying={() => setMusicPlayback('playing')}
        onWaiting={(event) => {
          if (!event.currentTarget.paused) setMusicPlayback('buffering');
        }}
        onPause={() => setMusicPlayback('paused')}
        onEnded={() => setMusicPlayback('paused')}
        onError={() => setMusicPlayback('error')}
      />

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
              galleryOpen={galleryOpen}
              resetSignal={resetSignal}
              gestureCameraInputRef={gestureCameraInputRef}
              onSelectPhoto={handleSelectPhoto}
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
        musicPlayback={musicPlayback}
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
        onToggleMusic={handleToggleMusic}
        onToggleZenMode={() => setZenMode((v) => !v)}
      />

      {/* On-Demand AI Gesture Controller */}
      <GestureController
        enabled={gestureEnabled}
        debugMode={gestureDebug}
        galleryOpen={galleryOpen}
        onModeChange={setMode}
        onThemeChange={setThemeId}
        onTogglePhotoPlayback={handleTogglePhotoPlayback}
        onHideGallery={handleHideGallery}
        onStatusChange={setGestureStatus}
        cameraInputRef={gestureCameraInputRef}
      />

      {/* Polaroid Photo Lightbox */}
      <PhotoModal
        photoIndex={selectedPhotoIndex}
        autoPlay={autoPlayPhotos}
        onClose={handleCloseGallery}
        onChangeIndex={handleChangePhotoIndex}
        onToggleAutoPlay={handleTogglePhotoPlayback}
      />

      {/* Smooth Entry Loading Veil */}
      <div className={`loading-veil ${sceneReady ? 'is-ready' : ''}`} aria-hidden={sceneReady}>
        <div className="loading-star" />
        <p>正在点亮星光圣诞树...</p>
      </div>
    </div>
  );
}
