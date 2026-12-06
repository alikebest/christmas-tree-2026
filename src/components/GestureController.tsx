import { useEffect, useRef } from 'react';
import {
  GestureRecognizer,
  FilesetResolver,
  DrawingUtils,
  type GestureRecognizerResult,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';
import { THEMES, type SceneMode, type ThemeId } from '../config/themes';
import { type GestureCameraInput } from './scene/ChristmasScene';

const MEDIAPIPE_ASSET_PATH = `${import.meta.env.BASE_URL}mediapipe`;
const READY_STATUS = '手势已就绪：比 1 用流金暗夜，比 2 用冰雪童话';
const THEME_GESTURE_HOLD_MS = 250;
const THEME_GESTURES = new Map<string, ThemeId>([
  ['Pointing_Up', 'obsidian-gold'],
  ['Victory', 'frost-aurora'],
]);
const PHOTO_GESTURE_HOLD_MS = 500;
const PHOTO_GESTURE_RELEASE_MS = 180;
const OK_FINGERTIP_GAP_RATIO = 0.22;
const EXTENDED_FINGER_RATIO = 0.87;
const INDEX_BASE = 5;
const MIDDLE_BASE = 9;
const OK_EXTENDED_FINGER_BASES = [MIDDLE_BASE, 13, 17];
const MIN_CROSSING_SINE = 0.45;
const CROSSING_MIN_FRACTION = 0.1;
const CROSSING_MAX_FRACTION = 0.97;
const PALM_MOVEMENT_DEAD_ZONE = 0.005;
const PALM_POSITION_SMOOTHING_MS = 34;
const HORIZONTAL_ORBIT_GAIN = Math.PI * 2;
const VERTICAL_ORBIT_GAIN = Math.PI * 1.2;
const PALM_SCALE_DEAD_ZONE = 0.045;
const PALM_SMOOTHING_MS = 70;
const PALM_TRACKING_GAP_MS = 300;
const MIN_ZOOM_STEP = 0.0015;

type PhotoGesture = 'toggle-playback' | 'hide-gallery';

function outsideDeadZone(change: number, deadZone: number) {
  return Math.sign(change) * Math.max(0, Math.abs(change) - deadZone);
}

function handDistance(a: NormalizedLandmark, b: NormalizedLandmark, heightToWidth: number) {
  return Math.hypot(a.x - b.x, (a.y - b.y) * heightToWidth, a.z - b.z);
}

function measurePalmSize(landmarks: NormalizedLandmark[] | undefined, heightToWidth: number) {
  const wrist = landmarks?.[0];
  const indexBase = landmarks?.[INDEX_BASE];
  const middleBase = landmarks?.[MIDDLE_BASE];
  const pinkyBase = landmarks?.[17];
  if (!wrist || !indexBase || !middleBase || !pinkyBase) return null;

  // Combine palm length and width in image-width units. Relative depth helps when the palm tilts.
  const size = Math.hypot(
    handDistance(wrist, middleBase, heightToWidth),
    handDistance(indexBase, pinkyBase, heightToWidth),
  );
  return size > 0 && Number.isFinite(size) ? size : null;
}

function isOkGesture(landmarks: NormalizedLandmark[] | undefined, palmSize: number | null, heightToWidth: number) {
  if (!landmarks || landmarks.length < 21 || palmSize === null) return false;
  const thumbIndexGap = handDistance(landmarks[4], landmarks[8], heightToWidth);
  if (!Number.isFinite(thumbIndexGap) || thumbIndexGap > palmSize * OK_FINGERTIP_GAP_RATIO) return false;

  return OK_EXTENDED_FINGER_BASES.every((baseIndex) => isFingerExtended(landmarks, baseIndex, heightToWidth));
}

function isFingerExtended(landmarks: NormalizedLandmark[], baseIndex: number, heightToWidth: number) {
  const wrist = landmarks[0];
  const base = landmarks[baseIndex];
  const firstJoint = landmarks[baseIndex + 1];
  const secondJoint = landmarks[baseIndex + 2];
  const tip = landmarks[baseIndex + 3];
  const fingerLength = handDistance(base, firstJoint, heightToWidth)
    + handDistance(firstJoint, secondJoint, heightToWidth)
    + handDistance(secondJoint, tip, heightToWidth);
  return handDistance(base, tip, heightToWidth) >= fingerLength * EXTENDED_FINGER_RATIO
    && handDistance(wrist, tip, heightToWidth) > handDistance(wrist, firstJoint, heightToWidth);
}

function isCrossedIndexGesture(firstHand: NormalizedLandmark[], secondHand: NormalizedLandmark[], heightToWidth: number) {
  const bothPointing = [firstHand, secondHand].every((hand) => hand.length >= 21
    && isFingerExtended(hand, INDEX_BASE, heightToWidth)
    && !isFingerExtended(hand, MIDDLE_BASE, heightToWidth));
  if (!bothPointing) return false;

  const firstBase = firstHand[INDEX_BASE];
  const secondBase = secondHand[INDEX_BASE];
  const firstTip = firstHand[INDEX_BASE + 3];
  const secondTip = secondHand[INDEX_BASE + 3];
  const firstX = firstTip.x - firstBase.x;
  const firstY = (firstTip.y - firstBase.y) * heightToWidth;
  const secondX = secondTip.x - secondBase.x;
  const secondY = (secondTip.y - secondBase.y) * heightToWidth;
  const cross = firstX * secondY - firstY * secondX;
  if (Math.abs(cross) <= Math.hypot(firstX, firstY) * Math.hypot(secondX, secondY) * MIN_CROSSING_SINE) return false;

  // The intersection must fall inside both projected fingers, with room beyond the crossing.
  const offsetX = secondBase.x - firstBase.x;
  const offsetY = (secondBase.y - firstBase.y) * heightToWidth;
  const firstFraction = (offsetX * secondY - offsetY * secondX) / cross;
  const secondFraction = (offsetX * firstY - offsetY * firstX) / cross;
  return [firstFraction, secondFraction].every((fraction) => fraction >= CROSSING_MIN_FRACTION
    && fraction <= CROSSING_MAX_FRACTION);
}

interface GestureControllerProps {
  enabled: boolean;
  debugMode: boolean;
  galleryOpen: boolean;
  onModeChange: (mode: SceneMode) => void;
  onThemeChange: (themeId: ThemeId) => void;
  onTogglePhotoPlayback: () => boolean;
  onHideGallery: () => void;
  onStatusChange: (status: string) => void;
  cameraInputRef: React.MutableRefObject<GestureCameraInput>;
}

export function GestureController({
  enabled,
  debugMode,
  galleryOpen,
  onModeChange,
  onThemeChange,
  onTogglePhotoPlayback,
  onHideGallery,
  onStatusChange,
  cameraInputRef,
}: GestureControllerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const debugRef = useRef(debugMode);
  const galleryOpenRef = useRef(galleryOpen);
  const onModeRef = useRef(onModeChange);
  const onThemeRef = useRef(onThemeChange);
  const onTogglePhotoPlaybackRef = useRef(onTogglePhotoPlayback);
  const onStatusRef = useRef(onStatusChange);

  useEffect(() => {
    debugRef.current = debugMode;
  }, [debugMode]);

  useEffect(() => {
    galleryOpenRef.current = galleryOpen;
  }, [galleryOpen]);

  useEffect(() => {
    onModeRef.current = onModeChange;
  }, [onModeChange]);

  useEffect(() => {
    onThemeRef.current = onThemeChange;
  }, [onThemeChange]);

  useEffect(() => {
    onTogglePhotoPlaybackRef.current = onTogglePhotoPlayback;
  }, [onTogglePhotoPlayback]);

  useEffect(() => {
    onStatusRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let recognizer: GestureRecognizer | null = null;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let lastGestureTime = 0;
    let lastVideoTime = -1;
    let lastTimestamp = 0;
    let themeGesture: { id: ThemeId; startedAt: number; sampledAt: number; applied: boolean } | null = null;
    let photoGesture: { kind: PhotoGesture; startedAt: number; lastSeenAt: number; applied: boolean } | null = null;
    let palmPosition: {
      anchorX: number;
      anchorY: number;
      filteredX: number;
      filteredY: number;
      sampledAt: number;
    } | null = null;
    let palmZoom: { filtered: number; baseline: number; sampledAt: number } | null = null;

    const cleanup = () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      cameraInputRef.current.azimuthDelta = 0;
      cameraInputRef.current.polarDelta = 0;
      cameraInputRef.current.zoomDelta = 0;

      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (recognizer) {
        try {
          recognizer.close();
        } catch {
          // ignore close errors
        }
        recognizer = null;
      }
    };

    const updateThemeGesture = (themeId: ThemeId | undefined, now: number) => {
      if (!themeId) {
        themeGesture = null;
        return;
      }

      if (themeGesture?.id !== themeId || now - themeGesture.sampledAt > PALM_TRACKING_GAP_MS) {
        themeGesture = { id: themeId, startedAt: now, sampledAt: now, applied: false };
        return;
      }

      themeGesture.sampledAt = now;
      if (!themeGesture.applied && now - themeGesture.startedAt >= THEME_GESTURE_HOLD_MS) {
        themeGesture.applied = true;
        onThemeRef.current(themeId);
        onStatusRef.current(`识别手势：切换到${THEMES[themeId].name}`);
      }
    };

    const updatePhotoGesture = (kind: PhotoGesture | null, now: number) => {
      if (!kind) {
        if (photoGesture && now - photoGesture.lastSeenAt >= PHOTO_GESTURE_RELEASE_MS) {
          photoGesture = null;
        }
        return;
      }

      if (photoGesture?.kind !== kind || (!photoGesture.applied && now - photoGesture.lastSeenAt >= PHOTO_GESTURE_RELEASE_MS)) {
        photoGesture = { kind, startedAt: now, lastSeenAt: now, applied: false };
        return;
      }

      photoGesture.lastSeenAt = now;
      if (!photoGesture.applied && now - photoGesture.startedAt >= PHOTO_GESTURE_HOLD_MS) {
        photoGesture.applied = true;
        if (kind === 'hide-gallery') {
          onHideGallery();
          onStatusRef.current('识别手势：X 已暂停并隐藏画廊');
        } else {
          const toggled = onTogglePhotoPlaybackRef.current();
          onStatusRef.current(toggled ? '识别手势：👌 切换照片轮播' : '识别手势：暂无照片可播放');
        }
      }
    };

    const updateRotation = (landmarks: NormalizedLandmark[] | undefined, cameraInput: GestureCameraInput, now: number) => {
      const wrist = landmarks?.[0];
      if (!wrist) {
        palmPosition = null;
        cameraInput.azimuthDelta = 0;
        cameraInput.polarDelta = 0;
        return;
      }

      const middleBase = landmarks?.[MIDDLE_BASE] ?? wrist;
      const x = (wrist.x + middleBase.x) * 0.5;
      const y = (wrist.y + middleBase.y) * 0.5;
      if (!palmPosition || now - palmPosition.sampledAt > PALM_TRACKING_GAP_MS) {
        palmPosition = { anchorX: x, anchorY: y, filteredX: x, filteredY: y, sampledAt: now };
        cameraInput.azimuthDelta = 0;
        cameraInput.polarDelta = 0;
        return;
      }

      const smoothing = 1 - Math.exp(-(now - palmPosition.sampledAt) / PALM_POSITION_SMOOTHING_MS);
      palmPosition.filteredX += (x - palmPosition.filteredX) * smoothing;
      palmPosition.filteredY += (y - palmPosition.filteredY) * smoothing;
      const dx = outsideDeadZone(palmPosition.filteredX - palmPosition.anchorX, PALM_MOVEMENT_DEAD_ZONE);
      const dy = outsideDeadZone(palmPosition.filteredY - palmPosition.anchorY, PALM_MOVEMENT_DEAD_ZONE);
      // Track the edge of the dead zone so small, deliberate movements accumulate.
      palmPosition.anchorX += dx;
      palmPosition.anchorY += dy;
      palmPosition.sampledAt = now;
      cameraInput.azimuthDelta -= dx * HORIZONTAL_ORBIT_GAIN;
      cameraInput.polarDelta += dy * VERTICAL_ORBIT_GAIN;
    };

    const updateGestures = (results: GestureRecognizerResult, now: number, heightToWidth: number) => {
      const cameraInput = cameraInputRef.current;
      const [landmarks, secondHand] = results.landmarks;
      if (landmarks?.[0] && secondHand?.[0]) {
        const trackCrossing = galleryOpenRef.current || (photoGesture?.kind === 'hide-gallery' && photoGesture.applied);
        const crossed = trackCrossing && isCrossedIndexGesture(landmarks, secondHand, heightToWidth);
        updatePhotoGesture(crossed ? 'hide-gallery' : null, now);
        updateThemeGesture(undefined, now);
        updateRotation(undefined, cameraInput, now);
        palmZoom = null;
        cameraInput.zoomDelta = 0;
        return;
      }

      const palmSize = measurePalmSize(landmarks, heightToWidth);
      const photoGestureDetected = isOkGesture(landmarks, palmSize, heightToWidth);
      updatePhotoGesture(photoGestureDetected ? 'toggle-playback' : null, now);

      const topGesture = results.gestures[0]?.[0];
      const gestureName = !photoGestureDetected && topGesture && topGesture.score > 0.48
        ? topGesture.categoryName
        : undefined;
      updateThemeGesture(gestureName ? THEME_GESTURES.get(gestureName) : undefined, now);

      if (now - lastGestureTime > 450) {
        if (gestureName === 'Open_Palm') {
          onModeRef.current('FORMED');
          onStatusRef.current('识别手势：张开手掌 · 凝聚成树');
          lastGestureTime = now;
        } else if (gestureName === 'Closed_Fist') {
          onModeRef.current('CHAOS');
          onStatusRef.current('识别手势：握紧拳头 · 星河散开');
          lastGestureTime = now;
        }
      }

      updateRotation(landmarks, cameraInput, now);

      if (palmSize === null) {
        palmZoom = null;
        cameraInput.zoomDelta = 0;
        return;
      }

      // Log scale measures proportional size changes across different hands and starting distances.
      const logSize = Math.log(palmSize);
      if (!palmZoom || now - palmZoom.sampledAt > PALM_TRACKING_GAP_MS) {
        palmZoom = { filtered: logSize, baseline: logSize, sampledAt: now };
        cameraInput.zoomDelta = 0;
        return;
      }

      const smoothing = 1 - Math.exp(-(now - palmZoom.sampledAt) / PALM_SMOOTHING_MS);
      palmZoom.filtered += (logSize - palmZoom.filtered) * smoothing;
      palmZoom.sampledAt = now;

      const zoomDelta = outsideDeadZone(palmZoom.filtered - palmZoom.baseline, PALM_SCALE_DEAD_ZONE);
      if (Math.abs(zoomDelta) >= MIN_ZOOM_STEP) {
        palmZoom.baseline += zoomDelta;
        cameraInput.zoomDelta += zoomDelta;
      }
    };

    const predictLoop = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (
        recognizer &&
        video &&
        canvas &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        video.currentTime !== lastVideoTime
      ) {
        lastVideoTime = video.currentTime;
        const ts = Math.max(performance.now(), lastTimestamp + 1);
        lastTimestamp = ts;
        const results = recognizer.recognizeForVideo(video, ts);
        const ctx = canvas.getContext('2d');

        if (ctx) {
          if (debugRef.current) {
            if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
            }
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (results.landmarks) {
              const drawingUtils = new DrawingUtils(ctx);
              for (const landmarks of results.landmarks) {
                drawingUtils.drawConnectors(landmarks, GestureRecognizer.HAND_CONNECTIONS, {
                  color: '#f5d07a',
                  lineWidth: 2,
                });
                drawingUtils.drawLandmarks(landmarks, {
                  color: '#ff6b6b',
                  lineWidth: 1,
                });
              }
            }
          } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
        }

        updateGestures(results, ts, video.videoHeight / video.videoWidth);
      }

      rafId = requestAnimationFrame(predictLoop);
    };

    const setup = async () => {
      onStatusRef.current('正在加载 AI 手势模型...');
      try {
        const vision = await FilesetResolver.forVisionTasks(`${MEDIAPIPE_ASSET_PATH}/wasm`);
        if (cancelled) return;

        const modelUrl = `${MEDIAPIPE_ASSET_PATH}/gesture_recognizer.task`;

        try {
          recognizer = await GestureRecognizer.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelUrl,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
          });
        } catch {
          recognizer = await GestureRecognizer.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelUrl,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
          });
        }
        if (cancelled) {
          recognizer.close();
          return;
        }

        onStatusRef.current('正在请求摄像头权限...');
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          onStatusRef.current('摄像头不可用或权限被拒绝');
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: 'user' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          if (cancelled) return;
          onStatusRef.current(READY_STATUS);
          predictLoop();
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : '模型或摄像头初始化失败';
          onStatusRef.current(`手势启动失败：${msg}`);
        }
      }
    };

    setup();
    return cleanup;
  }, [enabled, cameraInputRef, onHideGallery]);

  if (!enabled) return null;

  return (
    <div className={`camera-preview glass-panel ${debugMode ? 'is-visible' : 'is-hidden'}`}>
      <video ref={videoRef} playsInline muted autoPlay />
      <canvas ref={canvasRef} />
      <span className="camera-badge">AI CAMERA</span>
    </div>
  );
}
