import { useEffect, useRef, useState } from 'react';
import { PHOTO_ITEMS } from '../../config/themes';

interface PhotoModalProps {
  photoIndex: number | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
}

export function PhotoModal({ photoIndex, onClose, onChangeIndex }: PhotoModalProps) {
  const isOpen = photoIndex !== null && PHOTO_ITEMS.length > 0 && photoIndex < PHOTO_ITEMS.length;
  const [autoPlay, setAutoPlay] = useState(false);
  const [exitingPhoto, setExitingPhoto] = useState<{ key: number; src: string; label: string } | null>(null);
  const lastIndexRef = useRef<number | null>(null);
  const transitionIdRef = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);

  // Track previous photo for smooth crossfade out -> in
  useEffect(() => {
    if (photoIndex === null) {
      lastIndexRef.current = null;
      setExitingPhoto(null);
      return;
    }

    const prevIdx = lastIndexRef.current;
    if (prevIdx !== null && prevIdx !== photoIndex) {
      const prevItem = PHOTO_ITEMS[prevIdx];
      transitionIdRef.current += 1;
      const currentTransitionId = transitionIdRef.current;
      setExitingPhoto({ key: currentTransitionId, src: prevItem.src, label: prevItem.label });

      const cleanupTimer = window.setTimeout(() => {
        setExitingPhoto((curr) => (curr && curr.key === currentTransitionId ? null : curr));
      }, 1100);

      lastIndexRef.current = photoIndex;
      return () => window.clearTimeout(cleanupTimer);
    }

    lastIndexRef.current = photoIndex;
  }, [photoIndex]);

  // Stop slideshow automatically when gallery closes
  useEffect(() => {
    if (!isOpen) setAutoPlay(false);
  }, [isOpen]);

  // Optional gentle slideshow mode
  useEffect(() => {
    if (!isOpen || !autoPlay) return;
    const timer = window.setInterval(() => {
      onChangeIndex((photoIndex + 1) % PHOTO_ITEMS.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isOpen, autoPlay, photoIndex, onChangeIndex]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        onChangeIndex((photoIndex + 1) % PHOTO_ITEMS.length);
      } else if (e.key === 'ArrowLeft') {
        onChangeIndex((photoIndex - 1 + PHOTO_ITEMS.length) % PHOTO_ITEMS.length);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, photoIndex, onClose, onChangeIndex]);

  // Subtle tactile glass tilt & specular glint following the cursor
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width; // 0..1
    const ny = (e.clientY - rect.top) / rect.height; // 0..1
    const tiltY = (nx - 0.5) * 6.5;
    const tiltX = (0.5 - ny) * 6.5;
    el.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
    el.style.setProperty('--glare-x', `${(nx * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-y', `${(ny * 100).toFixed(1)}%`);
    el.style.setProperty('--glare-opacity', '1');
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--glare-opacity', '0');
  };

  if (!isOpen) return null;

  const photo = PHOTO_ITEMS[photoIndex];
  const prevIndex = (photoIndex - 1 + PHOTO_ITEMS.length) % PHOTO_ITEMS.length;
  const nextIndex = (photoIndex + 1) % PHOTO_ITEMS.length;

  return (
    <aside className="gallery-drawer-host" aria-label="回忆画廊">
      <div
        ref={cardRef}
        className="gallery-drawer"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {/* Dynamic Photo-Tinted Ambient Halo Inside Glass Frame */}
        <img src={photo.src} alt="" aria-hidden="true" className="gallery-card-aura" />

        {/* Cursor-Tracking Crystal Specular Glint */}
        <div className="gallery-specular-sheen" aria-hidden="true" />

        {/* Flowing Luminous Rim Gliding Along the Rounded Border */}
        <div className="gallery-border-flow" aria-hidden="true" />
        <div className="gallery-border-flow gallery-border-glow" aria-hidden="true" />

        {/* Minimal Luxury Header: Editorial Counter + Controls */}
        <div className="gallery-drawer-header">
          <div className="gallery-drawer-meta">
            <span className="gallery-spark" aria-hidden="true" />
            <div className="gallery-header-progress">
              <span className="counter-current">{String(photoIndex + 1).padStart(2, '0')}</span>
              <span className="counter-sep">/</span>
              <span className="counter-total">{String(PHOTO_ITEMS.length).padStart(2, '0')}</span>
            </div>
          </div>

          <div className="gallery-header-actions">
            <button
              type="button"
              className={`drawer-icon-btn ${autoPlay ? 'is-active' : ''}`}
              onClick={() => setAutoPlay((v) => !v)}
              aria-label={autoPlay ? '暂停轮播' : '自动轮播'}
              title={autoPlay ? '暂停轮播' : '自动轮播'}
            >
              {autoPlay ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="7 4 20 12 7 20 7 4" />
                </svg>
              )}
            </button>
            <button
              type="button"
              className="drawer-icon-btn"
              onClick={onClose}
              aria-label="关闭画廊"
              title="关闭画廊 (Esc)"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Recessed Museum-Style Photo Stage with Pure Crossfade Transition */}
        <div className="gallery-photo-stage">
          {exitingPhoto && (
            <div className="gallery-image-layer gallery-image-exit" key={`exit-${exitingPhoto.key}`}>
              <img src={exitingPhoto.src} alt={exitingPhoto.label} className="gallery-main-image" />
            </div>
          )}
          <div className="gallery-image-layer gallery-image-enter" key={`enter-${photo.id}`}>
            <img src={photo.src} alt={photo.label} className="gallery-main-image" />
          </div>
          <div className="gallery-image-vignette" aria-hidden="true" />

          {/* Hairline Architectural Corner Accents */}
          <span className="frame-corner corner-tl" aria-hidden="true" />
          <span className="frame-corner corner-tr" aria-hidden="true" />
          <span className="frame-corner corner-bl" aria-hidden="true" />
          <span className="frame-corner corner-br" aria-hidden="true" />

          {/* Hover-Only Crystal Navigation Arrows */}
          <button
            type="button"
            className="stage-arrow stage-arrow-prev"
            onClick={() => onChangeIndex(prevIndex)}
            aria-label="上一张"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            type="button"
            className="stage-arrow stage-arrow-next"
            onClick={() => onChangeIndex(nextIndex)}
            aria-label="下一张"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  );
}
