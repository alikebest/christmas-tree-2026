import { Suspense, useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  Environment,
  Lightformer,
  OrbitControls,
  PerspectiveCamera,
  Sparkles,
  Stars,
} from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { type SceneMode, type ThemeConfig } from '../../config/themes';
import { Foliage } from './Foliage';
import { LightRibbon } from './LightRibbon';
import { Ornaments } from './Ornaments';
import { PhotoGallery } from './PhotoGallery';
import { TreeBase } from './TreeBase';
import { Snowfall } from './Snowfall';

export interface GestureCameraInput {
  azimuthDelta: number;
  polarDelta: number;
  zoomDelta: number;
}

interface ChristmasSceneProps {
  mode: SceneMode;
  theme: ThemeConfig;
  autoRotate: boolean;
  showSnow: boolean;
  snowCount: number;
  showPhotos: boolean;
  galleryOpen: boolean;
  resetSignal: number;
  gestureCameraInputRef: React.MutableRefObject<GestureCameraInput>;
  onSelectPhoto: (index: number) => void;
}

const targetBgColor = new THREE.Color();
const introCamPos = new THREE.Vector3();
const introLookTarget = new THREE.Vector3();
const gestureOrbit = new THREE.Spherical();

const INTRO_DURATION = 5.0; // 5-second ascending spiral fly-around shot
const DEFAULT_CAM_POS = new THREE.Vector3(0, 4.5, 39);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.5, 0);
const GESTURE_ORBIT_DAMPING = 32;
const GESTURE_ORBIT_SETTLE_ANGLE = 0.0005;
const GESTURE_ZOOM_SENSITIVITY = 1.6;

function smoothOrbitStep(angle: number, blend: number) {
  const step = angle * blend;
  return Math.abs(angle - step) <= GESTURE_ORBIT_SETTLE_ANGLE ? angle : step;
}

function easeSlowFastSlow(t: number): number {
  // Pronounced slow -> fast -> slow cinematic S-curve
  const cubic = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const quint = t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
  return cubic * 0.45 + quint * 0.55;
}

function sampleSpiralIntro(rawT: number, outPos: THREE.Vector3, outTarget: THREE.Vector3) {
  const orbitT = easeSlowFastSlow(rawT);
  const smoothT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

  // Full 360° camera orbit (+Z -> left -> back -> right -> front +Z)
  const angle = -orbitT * Math.PI * 2;
  // Pull back smoothly from close-up around ground gifts/treats to full panorama
  const radius = MathUtils.lerp(15.2, 39.0, smoothT);
  const camY = MathUtils.lerp(-7.8, DEFAULT_CAM_POS.y, smoothT);

  const x = Math.sin(angle) * radius;
  const z = Math.cos(angle) * radius;
  outPos.set(x, camY, z);

  // Forward-tangent gaze offset aligned with leftward orbit direction, returning dead-center at t=1
  const tangentLead = Math.sin(rawT * Math.PI) * 2.2;
  const leadX = -Math.cos(angle) * tangentLead;
  const leadZ = Math.sin(angle) * tangentLead;
  const lookY = MathUtils.lerp(-9.0, DEFAULT_TARGET.y, smoothT);

  outTarget.set(leadX, lookY, leadZ);
}

export function ChristmasScene({
  mode,
  theme,
  autoRotate,
  showSnow,
  snowCount,
  showPhotos,
  galleryOpen,
  resetSignal,
  gestureCameraInputRef,
  onSelectPhoto,
}: ChristmasSceneProps) {
  const controlsRef = useRef<React.ElementRef<typeof OrbitControls>>(null);
  const viewOffsetRef = useRef(0);
  const introActiveRef = useRef(true);
  const introElapsedRef = useRef(0);
  const [introPlaying, setIntroPlaying] = useState(true);
  const { scene, camera, size, gl } = useThree();

  // Save default hero view for Reset button, then position camera at front ground-level start
  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) {
      camera.position.copy(DEFAULT_CAM_POS);
      controls.target.copy(DEFAULT_TARGET);
      controls.update();
      controls.saveState();
    }

    // Place camera at start of 360° ascending spiral shot behind the loading veil
    sampleSpiralIntro(0, introCamPos, introLookTarget);
    camera.position.copy(introCamPos);
    camera.lookAt(introLookTarget);
    if (controls) {
      controls.target.copy(introLookTarget);
    }

    const cancelIntro = () => {
      if (!introActiveRef.current) return;
      introActiveRef.current = false;
      setIntroPlaying(false);
    };

    const domEl = gl.domElement;
    domEl.addEventListener('pointerdown', cancelIntro, { passive: true });
    domEl.addEventListener('wheel', cancelIntro, { passive: true });
    domEl.addEventListener('touchstart', cancelIntro, { passive: true });

    return () => {
      domEl.removeEventListener('pointerdown', cancelIntro);
      domEl.removeEventListener('wheel', cancelIntro);
      domEl.removeEventListener('touchstart', cancelIntro);
      if (camera instanceof THREE.PerspectiveCamera) {
        camera.clearViewOffset();
      }
    };
  }, [camera, gl]);

  // Cancel opening intro immediately if user opens gallery
  useEffect(() => {
    if (galleryOpen && introActiveRef.current) {
      introActiveRef.current = false;
      setIntroPlaying(false);
    }
  }, [galleryOpen]);

  // Smoothly reset camera when user triggers Reset View
  useEffect(() => {
    if (resetSignal === 0 || !controlsRef.current) return;
    if (introActiveRef.current) {
      introActiveRef.current = false;
      setIntroPlaying(false);
    }
    const gestureInput = gestureCameraInputRef.current;
    gestureInput.azimuthDelta = 0;
    gestureInput.polarDelta = 0;
    gestureInput.zoomDelta = 0;
    controlsRef.current.reset();
  }, [resetSignal, gestureCameraInputRef]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const gestureInput = gestureCameraInputRef.current;
    const { azimuthDelta, polarDelta, zoomDelta } = gestureInput;
    gestureInput.zoomDelta = 0;

    // Smoothly blend background & fog color on theme switch
    targetBgColor.set(theme.background);
    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(targetBgColor, dt * 3.5);
    } else {
      scene.background = targetBgColor.clone();
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerp(targetBgColor, dt * 3.5);
    }

    // Execute 5-second slow-fast-slow 360° camera fly-around opening shot
    if (introActiveRef.current) {
      gestureInput.azimuthDelta = 0;
      gestureInput.polarDelta = 0;
      introElapsedRef.current += dt;
      const rawT = MathUtils.clamp(introElapsedRef.current / INTRO_DURATION, 0, 1);

      sampleSpiralIntro(rawT, introCamPos, introLookTarget);

      camera.position.copy(introCamPos);
      camera.lookAt(introLookTarget);
      // Gentle aerial banking roll peaking mid-orbit, leveling cleanly to 0° at start & end
      const bankRoll = Math.sin(rawT * Math.PI) * 0.075;
      camera.rotateZ(bankRoll);

      if (controlsRef.current) {
        controlsRef.current.target.copy(introLookTarget);
      }

      if (rawT >= 1) {
        introActiveRef.current = false;
        setIntroPlaying(false);
        camera.position.copy(DEFAULT_CAM_POS);
        camera.up.set(0, 1, 0);
        camera.lookAt(DEFAULT_TARGET);
        if (controlsRef.current) {
          controlsRef.current.target.copy(DEFAULT_TARGET);
          controlsRef.current.update();
        }
      }
      return;
    }

    // Gently re-center target if user interrupted the intro early while looking near the ground
    if (controlsRef.current && controlsRef.current.target.distanceToSquared(DEFAULT_TARGET) > 0.0004) {
      controlsRef.current.target.lerp(DEFAULT_TARGET, dt * 3.2);
      controlsRef.current.update();
    }

    // Smoothly shift tree to the left third when the right gallery panel is open
    // using PerspectiveCamera.setViewOffset so OrbitControls stays centered on the tree
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetOffsetRatio = galleryOpen && size.width >= 820 ? 0.165 : 0;
      const nextRatio = MathUtils.damp(viewOffsetRef.current, targetOffsetRatio, 5.5, dt);
      viewOffsetRef.current = nextRatio;

      if (Math.abs(nextRatio) > 0.0004) {
        camera.setViewOffset(
          size.width,
          size.height,
          size.width * nextRatio,
          0,
          size.width,
          size.height
        );
      } else if (camera.view?.enabled) {
        camera.clearViewOffset();
      }
    }

    const controls = controlsRef.current;
    if (controls && (azimuthDelta !== 0 || polarDelta !== 0 || zoomDelta !== 0)) {
      const position = controls.object.position;
      gestureOrbit.setFromVector3(position.sub(controls.target));

      // Spread each camera sample over render frames, with the same response at different frame rates.
      const blend = 1 - Math.exp(-GESTURE_ORBIT_DAMPING * dt);
      const allowedPolarDelta = MathUtils.clamp(
        polarDelta,
        controls.minPolarAngle - gestureOrbit.phi,
        controls.maxPolarAngle - gestureOrbit.phi
      );
      const azimuthStep = smoothOrbitStep(azimuthDelta, blend);
      const polarStep = smoothOrbitStep(allowedPolarDelta, blend);
      gestureInput.azimuthDelta = azimuthDelta - azimuthStep;
      gestureInput.polarDelta = allowedPolarDelta - polarStep;
      gestureOrbit.theta += azimuthStep;
      gestureOrbit.phi += polarStep;
      gestureOrbit.radius = MathUtils.clamp(
        gestureOrbit.radius * Math.exp(-zoomDelta * GESTURE_ZOOM_SENSITIVITY),
        controls.minDistance,
        controls.maxDistance
      );
      position.setFromSpherical(gestureOrbit).add(controls.target);
      controls.object.lookAt(controls.target);
    }
  });

  return (
    <>
      <color attach="background" args={[theme.background]} />
      <fog attach="fog" args={[theme.fogColor, 48, 125]} />

      <PerspectiveCamera makeDefault position={[0, 4.5, 39]} fov={42} />
      <OrbitControls
        ref={controlsRef}
        enabled={!introPlaying}
        target={[0, 0.5, 0]}
        enablePan={false}
        enableDamping
        dampingFactor={0.055}
        minDistance={18}
        maxDistance={72}
        minPolarAngle={Math.PI * 0.16}
        maxPolarAngle={Math.PI * 0.58}
        autoRotate={autoRotate && !introPlaying}
        autoRotateSpeed={mode === 'FORMED' ? 0.55 : 0.25}
      />

      {/* Offline procedural studio environment reflections (no external HDR CDN dependency) */}
      <Environment key={theme.id} resolution={256} frames={1}>
        <Lightformer
          form="ring"
          intensity={2.4}
          color={theme.keyLights.warm}
          position={[0, 14, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={18}
        />
        <Lightformer
          form="rect"
          intensity={1.8}
          color={theme.keyLights.fill}
          position={[-18, 6, 12]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[14, 24, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.2}
          color={theme.keyLights.rim}
          position={[18, 8, -12]}
          rotation={[0, -Math.PI * 0.75, 0]}
          scale={[14, 24, 1]}
        />
      </Environment>

      {/* Sculpted Three-Point Festive Lighting */}
      <ambientLight color={theme.ambientLight.color} intensity={theme.ambientLight.intensity} />
      <pointLight position={[18, 22, 22]} intensity={95} distance={90} color={theme.keyLights.warm} />
      <pointLight position={[-20, 10, -18]} intensity={55} distance={85} color={theme.keyLights.fill} />
      <pointLight position={[0, 13, 0]} intensity={42} distance={40} color={theme.star.halo} />
      <pointLight position={[0, -9, 12]} intensity={28} distance={50} color={theme.keyLights.rim} />

      {/* Atmospheric Starfield & Floating Dust */}
      <Stars radius={90} depth={55} count={3600} factor={3.2} saturation={0.15} fade speed={0.6} />
      <Sparkles
        count={220}
        scale={[34, 28, 34]}
        size={3.5}
        speed={0.35}
        opacity={0.45}
        color={theme.star.color}
      />
      <Snowfall enabled={showSnow} count={snowCount} theme={theme} />

      {/* Centerpiece Grand Christmas Tree */}
      <group position={[0, 0.2, 0]}>
        <Foliage mode={mode} theme={theme} />
        <LightRibbon mode={mode} theme={theme} />
        <Ornaments mode={mode} theme={theme} />
        <TreeBase mode={mode} theme={theme} />
        <Suspense fallback={null}>
          <PhotoGallery
            mode={mode}
            theme={theme}
            visible={showPhotos}
            onSelectPhoto={onSelectPhoto}
          />
        </Suspense>
      </group>

      {/* Cinema Post-Processing */}
      <EffectComposer multisampling={4}>
        <Bloom
          luminanceThreshold={0.78}
          luminanceSmoothing={0.25}
          intensity={1.15}
          radius={0.62}
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.2} darkness={0.72} />
      </EffectComposer>
    </>
  );
}
