import {
  THEME_LIST,
  TREE_CONFIG,
  type SceneMode,
  type ThemeConfig,
  type ThemeId,
} from '../../config/themes';

export type MusicPlayback = 'paused' | 'buffering' | 'playing' | 'error';

interface OverlayUIProps {
  theme: ThemeConfig;
  mode: SceneMode;
  autoRotate: boolean;
  showSnow: boolean;
  snowCount: number;
  showPhotos: boolean;
  gestureEnabled: boolean;
  gestureDebug: boolean;
  gestureStatus: string;
  musicPlayback: MusicPlayback;
  zenMode: boolean;
  onSelectTheme: (id: ThemeId) => void;
  onToggleMode: () => void;
  onToggleAutoRotate: () => void;
  onToggleSnow: () => void;
  onChangeSnowCount: (count: number) => void;
  onTogglePhotos: () => void;
  onToggleGesture: () => void;
  onToggleGestureDebug: () => void;
  onResetView: () => void;
  onToggleMusic: () => void;
  onToggleZenMode: () => void;
}

export function OverlayUI({
  theme,
  mode,
  autoRotate,
  showSnow,
  snowCount,
  showPhotos,
  gestureEnabled,
  gestureDebug,
  gestureStatus,
  musicPlayback,
  zenMode,
  onSelectTheme,
  onToggleMode,
  onToggleAutoRotate,
  onToggleSnow,
  onChangeSnowCount,
  onTogglePhotos,
  onToggleGesture,
  onToggleGestureDebug,
  onResetView,
  onToggleMusic,
  onToggleZenMode,
}: OverlayUIProps) {
  const musicPlaying = musicPlayback === 'playing';
  const musicActive = musicPlaying || musicPlayback === 'buffering';
  const musicLabel = musicActive ? '暂停音乐' : musicPlayback === 'error' ? '音乐播放失败，点击重试' : '播放音乐';
  const viewControls = (
    <div className={`view-controls${zenMode ? ' zen-controls' : ''}`}>
      <button
        type="button"
        className="glass-icon-btn"
        onClick={onToggleZenMode}
        aria-label={zenMode ? '显示界面' : '隐藏界面'}
        title={zenMode ? '显示界面' : '纯净观景模式（隐藏 UI）'}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          {zenMode ? (
            <>
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </>
          ) : (
            <>
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
              <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </>
          )}
        </svg>
        {zenMode && <span>显示界面</span>}
      </button>
      <button
        type="button"
        className={`glass-icon-btn music-toggle${musicActive ? ' is-active' : ''}${musicPlaying ? ' is-playing' : ''}`}
        onClick={onToggleMusic}
        aria-label={musicLabel}
        title={musicLabel}
      >
        <svg
          className="music-note"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 18V6l12-3v12M9 10l12-3" />
          <ellipse cx="6" cy="18" rx="3" ry="2" />
          <ellipse cx="18" cy="15" rx="3" ry="2" />
        </svg>
      </button>
    </div>
  );

  if (zenMode) return <div className="hud-root">{viewControls}</div>;

  return (
    <div className="hud-root">
      {/* Top Bar */}
      <header className="hud-header">
        <div className="brand-block">
          <span className="brand-eyebrow">WINTER EDITION · 3D MEMORY GALLERY</span>
          <h1 className="brand-title">Merry Christmas</h1>
          <p className="brand-subtitle">{theme.subtitle}</p>
        </div>

        <div className="top-right-controls">
          {/* Theme Switcher Pill */}
          <div className="theme-switcher glass-panel" role="radiogroup" aria-label="视觉主题">
            {THEME_LIST.map((item) => {
              const active = item.id === theme.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`theme-chip ${active ? 'is-active' : ''}`}
                  onClick={() => onSelectTheme(item.id)}
                >
                  <span
                    className="theme-swatch"
                    style={{
                      background: `linear-gradient(135deg, ${item.swatch[0]}, ${item.swatch[1]})`,
                    }}
                  />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>

          {viewControls}
        </div>
      </header>

      {/* Bottom Floating Dock */}
      <footer className="hud-footer">
        {/* Snow Density Slider Pill */}
        {showSnow && (
          <div className="snow-slider-pill glass-panel">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
              <line x1="12" y1="2" x2="12" y2="22" />
              <line x1="2" y1="12" x2="22" y2="12" />
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
              <line x1="19.07" y1="4.93" x2="4.93" y2="19.07" />
            </svg>
            <span className="slider-label">雪花数量</span>
            <input
              type="range"
              className="glass-range"
              min={0}
              max={TREE_CONFIG.maxSnowCount}
              step={50}
              value={snowCount}
              onChange={(e) => onChangeSnowCount(Number(e.target.value))}
              aria-label="调整雪花数量"
              style={
                {
                  '--range-pct': `${(snowCount / TREE_CONFIG.maxSnowCount) * 100}%`,
                } as React.CSSProperties
              }
            />
            <span className="slider-value">{snowCount}</span>
          </div>
        )}

        {/* AI Gesture Status Pill (Only visible when gesture mode is active) */}
        {gestureEnabled && (
          <div className="gesture-banner glass-panel">
            <span
              className={`status-dot ${
                gestureStatus.includes('失败') || gestureStatus.includes('拒绝')
                  ? 'is-error'
                  : gestureStatus.includes('就绪') || gestureStatus.includes('识别')
                  ? 'is-ready'
                  : 'is-loading'
              }`}
            />
            <span className="gesture-status-text">{gestureStatus}</span>
            <span className="gesture-hints">握拳散开 · 张掌成树 · 左右上下转角 · 前后缩放 · 👌 轮播 · X 隐藏画廊</span>
            <button
              type="button"
              className={`mini-pill-btn ${gestureDebug ? 'is-active' : ''}`}
              onClick={onToggleGestureDebug}
            >
              {gestureDebug ? '隐藏画面' : '查看镜头'}
            </button>
          </div>
        )}

        <div className="dock-container glass-panel">
          {/* Primary Action: Form / Disperse */}
          <button type="button" className="primary-cta" onClick={onToggleMode}>
            {mode === 'FORMED' ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                </svg>
                <span>星河散开</span>
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                <span>凝聚成树</span>
              </>
            )}
          </button>

          <div className="dock-divider" />

          {/* Secondary Controls */}
          <div className="dock-actions">
            <button
              type="button"
              className={`dock-btn ${showPhotos ? 'is-active' : ''}`}
              onClick={onTogglePhotos}
              title="显示或隐藏树上的拍立得照片"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <path d="m21 15-5-5L5 21" />
              </svg>
              <span>照片</span>
            </button>

            <button
              type="button"
              className={`dock-btn ${showSnow ? 'is-active' : ''}`}
              onClick={onToggleSnow}
              title="切换漫天飘雪"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <line x1="12" y1="2" x2="12" y2="22" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                <line x1="19.07" y1="4.93" x2="4.93" y2="19.07" />
              </svg>
              <span>飘雪</span>
            </button>

            <button
              type="button"
              className={`dock-btn ${autoRotate ? 'is-active' : ''}`}
              onClick={onToggleAutoRotate}
              title="开关自动旋转"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
              <span>旋转</span>
            </button>

            <button
              type="button"
              className={`dock-btn ${gestureEnabled ? 'is-active' : ''}`}
              onClick={onToggleGesture}
              title="开启或关闭 AI 摄像头手势控制"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M18 11V6a2 2 0 0 0-4 0v4" />
                <path d="M14 10V4a2 2 0 0 0-4 0v6" />
                <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
                <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
              </svg>
              <span>手势</span>
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={onResetView}
              title="重置视角"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              </svg>
              <span>复位</span>
            </button>
          </div>
        </div>

        <p className="interaction-tip">拖拽旋转视角 · 滚轮缩放 · 悬停定格 / 点击拍立得查看大图</p>
      </footer>
    </div>
  );
}
