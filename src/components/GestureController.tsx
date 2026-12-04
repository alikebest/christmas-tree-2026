import { useEffect, useRef } from 'react';
import { GestureRecognizer, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import { type SceneMode } from '../config/themes';
import { type GestureVelocity } from './scene/ChristmasScene';

interface GestureControllerProps {
  enabled: boolean;
  debugMode: boolean;
  onModeChange: (mode: SceneMode) => void;
  onStatusChange: (status: string) => void;
  velocityRef: React.MutableRefObject<GestureVelocity>;
}

export function GestureController({
  enabled,
  debugMode,
  onModeChange,
  onStatusChange,
  velocityRef,
}: GestureControllerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const debugRef = useRef(debugMode);
  const onModeRef = useRef(onModeChange);
  const onStatusRef = useRef(onStatusChange);

  useEffect(() => {
    debugRef.current = debugMode;
  }, [debugMode]);

  useEffect(() => {
    onModeRef.current = onModeChange;
  }, [onModeChange]);

  useEffect(() => {
    onStatusRef.current = onStatusChange;
  }, [onStatusChange]);

  useEffect(() => {
    if (!enabled) {
      velocityRef.current.azimuth = 0;
      velocityRef.current.polar = 0;
      return;
    }

    let cancelled = false;
    let recognizer: GestureRecognizer | null = null;
    let stream: MediaStream | null = null;
    let rafId = 0;
    let lastGestureTime = 0;
    let lastVideoTime = -1;
    let lastTimestamp = 0;

    const cleanup = () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      velocityRef.current.azimuth = 0;
      velocityRef.current.polar = 0;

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

        if (results.gestures.length > 0 && results.gestures[0].length > 0) {
          const topGesture = results.gestures[0][0];
          const now = performance.now();

          if (topGesture.score > 0.48 && now - lastGestureTime > 450) {
            if (topGesture.categoryName === 'Open_Palm') {
              onModeRef.current('CHAOS');
              onStatusRef.current('识别手势：张开手掌 · 星河散开');
              lastGestureTime = now;
            } else if (topGesture.categoryName === 'Closed_Fist') {
              onModeRef.current('FORMED');
              onStatusRef.current('识别手势：握紧拳头 · 凝聚成树');
              lastGestureTime = now;
            }
          }
        }

        // Track hand position independently of discrete gesture classification
        if (results.landmarks.length > 0 && results.landmarks[0].length > 0) {
          const wrist = results.landmarks[0][0];
          const az = (0.5 - wrist.x) * 0.085;
          const po = (wrist.y - 0.5) * 0.04;
          velocityRef.current.azimuth = Math.abs(az) > 0.008 ? az : 0;
          velocityRef.current.polar = Math.abs(po) > 0.006 ? po : 0;
        } else {
          velocityRef.current.azimuth = 0;
          velocityRef.current.polar = 0;
        }
      }

      rafId = requestAnimationFrame(predictLoop);
    };

    const setup = async () => {
      onStatusRef.current('正在加载 AI 手势模型...');
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
        );
        if (cancelled) return;

        const modelUrl =
          'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';

        try {
          recognizer = await GestureRecognizer.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelUrl,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
          });
        } catch {
          recognizer = await GestureRecognizer.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelUrl,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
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
          onStatusRef.current('手势已就绪：请对着镜头抬手');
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
  }, [enabled, velocityRef]);

  if (!enabled) return null;

  return (
    <div className={`camera-preview glass-panel ${debugMode ? 'is-visible' : 'is-hidden'}`}>
      <video ref={videoRef} playsInline muted autoPlay />
      <canvas ref={canvasRef} />
      <span className="camera-badge">AI CAMERA</span>
    </div>
  );
}
