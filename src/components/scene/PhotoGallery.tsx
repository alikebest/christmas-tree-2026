import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { PHOTO_ITEMS, TREE_CONFIG, type SceneMode, type ThemeConfig } from '../../config/themes';

interface PhotoGalleryProps {
  mode: SceneMode;
  theme: ThemeConfig;
  visible: boolean;
  onSelectPhoto: (index: number) => void;
}

type SlotPhase = 'IDLE' | 'FALLING' | 'PERCHED' | 'MELTING';

interface PhotoSlot {
  slotIndex: number;
  photoIndex: number;
  phase: SlotPhase;
  timer: number;
  fallDuration: number;
  meltDuration: number;
  cooldown: number;
  startPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  chaosPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
  fallSpinY: number;
  swayPhase: number;
  swayAmp: number;
  baseScale: number;
  tiltZ: number;
  dissolve: number;
  entryAlpha: number;
}

const SLOT_COUNT = 14;
const MAX_FALLING = 8;
const MAX_ON_TREE = 6;
const PERCH_DURATION = 3.0; // Stay perched on tree for 3 seconds before melting

const tempLookTarget = new THREE.Vector3();
const tempMatrix = new THREE.Matrix4();
const tempUp = new THREE.Vector3(0, 1, 0);
const tempEuler = new THREE.Euler();
const tempQuatA = new THREE.Quaternion();
const tempQuatB = new THREE.Quaternion();
const tempColor = new THREE.Color();

function createPolaroidDissolveMaterial(
  initialMap: THREE.Texture,
  borderColor: THREE.Color,
  accentColor: string,
  glowColor: string
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: initialMap },
      uBorderColor: { value: borderColor.clone() },
      uAccentColor: { value: new THREE.Color(accentColor) },
      uGlowColor: { value: new THREE.Color(glowColor) },
      uDissolve: { value: 0 },
      uAlpha: { value: 1 },
      uHover: { value: 0 },
      uSeed: { value: Math.random() * 100 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uBorderColor;
      uniform vec3 uAccentColor;
      uniform vec3 uGlowColor;
      uniform float uDissolve;
      uniform float uAlpha;
      uniform float uHover;
      uniform float uSeed;

      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 4; i++) {
          v += amp * valueNoise(p);
          p = p * 2.08 + vec2(13.7, 9.2);
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        if (uAlpha <= 0.01) discard;

        // Organic snowflake-like dissolve: melts inward from edges with crystalline noise
        vec2 edgeDistVec = min(vUv, 1.0 - vUv);
        float edgeDist = min(edgeDistVec.x, edgeDistVec.y);
        float radialFromEdge = clamp(edgeDist * 2.15, 0.0, 1.0);
        float noise = fbm(vUv * 6.5 + vec2(uSeed, uSeed * 0.7));
        float meltField = mix(noise, radialFromEdge, 0.42);

        float threshold = uDissolve * 1.18 - 0.09;
        if (meltField < threshold) discard;

        // Polaroid layout in UV space (card aspect 1.28 x 1.58)
        // Outer metallic trim -> warm paper frame -> square photo window with wider bottom chin
        bool isOuterTrim =
          vUv.x < 0.024 || vUv.x > 0.976 || vUv.y < 0.02 || vUv.y > 0.98;
        bool isPhotoWindow =
          vUv.x >= 0.085 && vUv.x <= 0.915 && vUv.y >= 0.245 && vUv.y <= 0.915;

        vec3 color;
        if (isOuterTrim) {
          color = mix(uAccentColor * 0.85, uGlowColor * 1.65, uHover);
        } else if (isPhotoWindow) {
          vec2 photoUv = vec2(
            (vUv.x - 0.085) / (0.915 - 0.085),
            (vUv.y - 0.245) / (0.915 - 0.245)
          );
          vec3 texCol = texture2D(uMap, photoUv).rgb;
          color = texCol * (0.94 + uHover * 0.28);
        } else {
          // Subtle paper vignette & warmth on Polaroid frame
          float frameShade = 0.86 + 0.14 * (1.0 - length(vUv - 0.5));
          color = uBorderColor * frameShade * (0.82 + uHover * 0.16);
        }

        // Frosty luminous melting rim along the active dissolve frontier
        float meltEdgeBand = smoothstep(threshold + 0.14, threshold, meltField) * step(0.005, uDissolve);
        color = mix(color, uGlowColor * 2.25, meltEdgeBand * 0.92);

        float finalAlpha = uAlpha * smoothstep(threshold, threshold + 0.04, meltField);
        gl_FragColor = vec4(color, finalAlpha);
      }
    `,
  });
}

function createShuffledDeck(length: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function PhotoGallery(props: PhotoGalleryProps) {
  if (PHOTO_ITEMS.length === 0) return null;
  return <PhotoGalleryInner {...props} />;
}

function PhotoGalleryInner({ mode, theme, visible, onSelectPhoto }: PhotoGalleryProps) {
  const photoPaths = useMemo(() => PHOTO_ITEMS.map((item) => item.src), []);
  const textures = useTexture(photoPaths);

  const slotGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const hoveredSlotRef = useRef<number | null>(null);
  const deckRef = useRef<number[]>(createShuffledDeck(PHOTO_ITEMS.length));
  const spawnDelayRef = useRef(0.6);

  useEffect(() => {
    hoveredSlotRef.current = hoveredSlot;
    document.body.style.cursor = hoveredSlot !== null && visible ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredSlot, visible]);

  useEffect(() => {
    textures.forEach((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    });
  }, [textures]);

  const cardGeo = useMemo(() => new THREE.PlaneGeometry(1.28, 1.58), []);

  const nextPhotoFromDeck = () => {
    if (deckRef.current.length === 0) {
      deckRef.current = createShuffledDeck(PHOTO_ITEMS.length);
    }
    return deckRef.current.pop()!;
  };

  // Sample an organic perch spot on the outer surface of the 7 upper foliage tiers
  // using best-candidate spacing so perched photos never overlap
  const pickTreeLandingSpot = (slots: PhotoSlot[], excludeSlot: number): THREE.Vector3 => {
    const h = TREE_CONFIG.height;
    const rBase = TREE_CONFIG.radius;
    const minY = 0.25;
    const maxY = 0.85;
    const minOneMinusYSq = (1 - maxY) * (1 - maxY);
    const maxOneMinusYSq = (1 - minY) * (1 - minY);

    const activeTargets: THREE.Vector3[] = [];
    for (let i = 0; i < slots.length; i++) {
      if (i !== excludeSlot && slots[i].phase !== 'IDLE') {
        activeTargets.push(slots[i].targetPos);
      }
    }

    const sampleOnce = () => {
      const u = Math.random();
      const oneMinusY = Math.sqrt(minOneMinusYSq + u * (maxOneMinusYSq - minOneMinusYSq));
      const normY = 1 - oneMinusY;
      const y = normY * h - h / 2;
      const r = Math.pow(1 - normY, 0.9) * rBase * 1.06 + 0.88 + Math.random() * 0.42;
      const theta = Math.random() * Math.PI * 2;
      return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
    };

    if (activeTargets.length === 0) return sampleOnce();

    let best = sampleOnce();
    let bestMinDistSq = -1;
    for (let c = 0; c < 36; c++) {
      const cand = sampleOnce();
      let minDistSq = Infinity;
      for (let j = 0; j < activeTargets.length; j++) {
        const dSq = cand.distanceToSquared(activeTargets[j]);
        if (dSq < minDistSq) minDistSq = dSq;
      }
      if (minDistSq > bestMinDistSq) {
        bestMinDistSq = minDistSq;
        best = cand;
      }
    }
    return best;
  };

  const computePerchQuaternion = (pos: THREE.Vector3, tiltZ: number, out: THREE.Quaternion) => {
    tempLookTarget.set(pos.x * 2.2, pos.y + 0.3, pos.z * 2.2);
    tempMatrix.lookAt(tempLookTarget, pos, tempUp);
    out.setFromRotationMatrix(tempMatrix);
    tempEuler.set(0, 0, tiltZ);
    tempQuatB.setFromEuler(tempEuler);
    out.multiply(tempQuatB);
  };

  // Pre-allocate 10 reusable photo slots + their dedicated dissolve materials
  const { slots, materials } = useMemo(() => {
    const slotsArr: PhotoSlot[] = [];
    const matsArr: THREE.ShaderMaterial[] = [];

    for (let i = 0; i < SLOT_COUNT; i++) {
      const photoIdx = i % PHOTO_ITEMS.length;
      const borderHex = theme.photoBorders[i % theme.photoBorders.length];
      const borderColor = new THREE.Color(borderHex);

      // Chaos mode: spread gracefully in a 3D ring around the scene
      const chaosAngle = (i / SLOT_COUNT) * Math.PI * 2 + (i % 2) * 0.28;
      const chaosR = 14.5 + (i % 3) * 3.8;
      const chaosPos = new THREE.Vector3(
        Math.cos(chaosAngle) * chaosR,
        ((i % 5) - 2) * 2.8,
        Math.sin(chaosAngle) * chaosR
      );

      const slot: PhotoSlot = {
        slotIndex: i,
        photoIndex: photoIdx,
        phase: 'IDLE',
        timer: 0,
        fallDuration: 6.2,
        meltDuration: 1.65,
        cooldown: 0.4 + i * 0.45,
        startPos: new THREE.Vector3(0, 16, 0),
        targetPos: new THREE.Vector3(0, 0, 5),
        chaosPos,
        currentPos: new THREE.Vector3(0, 16, 0),
        targetQuat: new THREE.Quaternion(),
        fallSpinY: 0.75,
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 1.2 + Math.random() * 1.1,
        baseScale: 0.98 + Math.random() * 0.24,
        tiltZ: (Math.random() - 0.5) * 0.24,
        dissolve: 0,
        entryAlpha: 0,
      };
      slotsArr.push(slot);

      const mat = createPolaroidDissolveMaterial(
        textures[photoIdx],
        borderColor,
        theme.accent,
        theme.star.color
      );
      matsArr.push(mat);
    }

    // Seed initial scene so user immediately sees 2 perched photos + 6 gently falling across the sky
    for (let i = 0; i < 8; i++) {
      const slot = slotsArr[i];
      const photoIdx = nextPhotoFromDeck();
      slot.photoIndex = photoIdx;
      matsArr[i].uniforms.uMap.value = textures[photoIdx];

      const target = pickTreeLandingSpot(slotsArr, i);
      slot.targetPos.copy(target);
      slot.tiltZ = (Math.random() - 0.5) * 0.24;
      computePerchQuaternion(target, slot.tiltZ, slot.targetQuat);

      const skyR = Math.hypot(target.x, target.z) + 2.5 + Math.random() * 3.0;
      const skyAngle = Math.atan2(target.z, target.x) + (Math.random() - 0.5) * 0.7;
      slot.startPos.set(Math.cos(skyAngle) * skyR, 15.5 + Math.random() * 3.5, Math.sin(skyAngle) * skyR);
      slot.fallDuration = 5.8 + Math.random() * 2.2;

      if (i < 2) {
        slot.phase = 'PERCHED';
        slot.timer = i * 1.2; // Stagger their 3s melt timers
        slot.currentPos.copy(target);
        slot.entryAlpha = 1;
        slot.dissolve = 0;
      } else {
        slot.phase = 'FALLING';
        const progress = 0.08 + ((i - 2) / 6) * 0.72;
        slot.timer = progress * slot.fallDuration;
        slot.currentPos.lerpVectors(slot.startPos, slot.targetPos, progress);
        slot.entryAlpha = 1;
        slot.dissolve = 0;
      }
    }

    return { slots: slotsArr, materials: matsArr };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textures]);

  useEffect(() => {
    return () => {
      cardGeo.dispose();
      materials.forEach((m) => m.dispose());
    };
  }, [cardGeo, materials]);

  // Launch a single idle slot from the snowy night sky
  const launchSlot = (slot: PhotoSlot, mat: THREE.ShaderMaterial) => {
    const photoIdx = nextPhotoFromDeck();
    slot.photoIndex = photoIdx;
    slot.phase = 'FALLING';
    slot.timer = 0;
    slot.fallDuration = 5.6 + Math.random() * 2.4;
    slot.meltDuration = 1.55 + Math.random() * 0.35;
    slot.dissolve = 0;
    slot.entryAlpha = 0;
    slot.baseScale = 0.96 + Math.random() * 0.24;
    slot.tiltZ = (Math.random() - 0.5) * 0.26;
    slot.swayPhase = Math.random() * Math.PI * 2;
    slot.swayAmp = 1.1 + Math.random() * 1.2;
    slot.fallSpinY = (Math.random() > 0.5 ? 1 : -1) * (0.45 + Math.random() * 0.5);

    const target = pickTreeLandingSpot(slots, slot.slotIndex);
    slot.targetPos.copy(target);
    computePerchQuaternion(target, slot.tiltZ, slot.targetQuat);

    // Spawn high above & slightly outward so it drifts gracefully onto the branch
    const baseAngle = Math.atan2(target.z, target.x) + (Math.random() - 0.5) * 0.85;
    const skyR = Math.hypot(target.x, target.z) + 2.8 + Math.random() * 3.8;
    slot.startPos.set(
      Math.cos(baseAngle) * skyR,
      15.5 + Math.random() * 4.0,
      Math.sin(baseAngle) * skyR
    );
    slot.currentPos.copy(slot.startPos);

    mat.uniforms.uMap.value = textures[photoIdx];
    mat.uniforms.uSeed.value = Math.random() * 100;
    mat.uniforms.uDissolve.value = 0;
    mat.uniforms.uAlpha.value = 0;
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = state.clock.elapsedTime;
    const isFormed = mode === 'FORMED';

    // Count active falling and on-tree slots for strict concurrency limits
    let fallingCount = 0;
    let onTreeCount = 0;
    for (let i = 0; i < slots.length; i++) {
      const p = slots[i].phase;
      if (p === 'FALLING') fallingCount++;
      else if (p === 'PERCHED' || p === 'MELTING') onTreeCount++;
    }

    // Periodically spawn a new falling photo when below caps
    if (isFormed && visible) {
      spawnDelayRef.current -= dt;
      if (spawnDelayRef.current <= 0 && fallingCount < MAX_FALLING && fallingCount + onTreeCount < SLOT_COUNT) {
        const idleSlot = slots.find((s) => s.phase === 'IDLE' && s.cooldown <= 0);
        if (idleSlot) {
          launchSlot(idleSlot, materials[idleSlot.slotIndex]);
          spawnDelayRef.current = 0.55 + Math.random() * 0.45;
        }
      }
    }

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const mat = materials[i];
      const group = slotGroupRefs.current[i];
      if (!group) continue;

      const isHovered = hoveredSlotRef.current === i && visible;

      // Sync theme accent, glow, and paper border smoothly
      tempColor.set(theme.accent);
      mat.uniforms.uAccentColor.value.lerp(tempColor, dt * 4);
      tempColor.set(theme.star.color);
      mat.uniforms.uGlowColor.value.lerp(tempColor, dt * 4);
      tempColor.set(theme.photoBorders[i % theme.photoBorders.length]);
      mat.uniforms.uBorderColor.value.lerp(tempColor, dt * 4);
      mat.uniforms.uHover.value = MathUtils.damp(mat.uniforms.uHover.value, isHovered ? 1 : 0, 8, dt);

      // In CHAOS mode: gracefully suspend falling/melting and float all 10 cards in an open gallery
      if (!isFormed) {
        if (slot.phase === 'IDLE') {
          slot.phase = 'PERCHED';
          slot.timer = 0;
          slot.currentPos.copy(slot.chaosPos);
        }
        slot.dissolve = MathUtils.damp(slot.dissolve, 0, 5, dt);
        slot.entryAlpha = MathUtils.damp(slot.entryAlpha, visible ? 1 : 0, 5, dt);
        slot.currentPos.lerp(slot.chaosPos, dt * 1.8);

        group.visible = slot.entryAlpha > 0.02;
        group.position.copy(slot.currentPos);
        group.position.y += Math.sin(time * 0.9 + slot.swayPhase) * 0.28;

        tempLookTarget.set(0, group.position.y * 0.6, 0);
        group.lookAt(tempLookTarget);
        group.rotation.y += Math.PI;
        group.rotation.z += slot.tiltZ * 0.5;

        const targetScale = visible ? slot.baseScale * (isHovered ? 1.32 : 1.08) : 0.0001;
        group.scale.setScalar(MathUtils.damp(group.scale.x, targetScale, 7, dt));
        mat.uniforms.uDissolve.value = slot.dissolve;
        mat.uniforms.uAlpha.value = slot.entryAlpha;
        continue;
      }

      // FORMED mode: Snow-like falling -> 3s tree perch -> snowflake melt dissolve
      if (slot.phase === 'IDLE') {
        slot.cooldown = Math.max(0, slot.cooldown - dt);
        group.visible = false;
        mat.uniforms.uAlpha.value = 0;
        continue;
      }

      if (slot.phase === 'FALLING') {
        // Pause falling drift if user hovers to click it mid-air
        if (!isHovered) {
          slot.timer += dt;
        }
        const rawT = MathUtils.clamp(slot.timer / slot.fallDuration, 0, 1);
        // Gentle deceleration as it lands onto the spruce bough
        const easeOut = 1 - Math.pow(1 - rawT, 2.1);

        slot.currentPos.lerpVectors(slot.startPos, slot.targetPos, easeOut);

        // Snow-like horizontal flutter that smoothly tapers off right before landing
        const flutterEnvelope = Math.sin(rawT * Math.PI) * (1 - rawT * 0.5);
        slot.currentPos.x += Math.sin(time * 1.35 + slot.swayPhase) * slot.swayAmp * flutterEnvelope;
        slot.currentPos.z += Math.cos(time * 1.15 + slot.swayPhase * 1.3) * slot.swayAmp * flutterEnvelope;

        slot.entryAlpha = MathUtils.damp(
          slot.entryAlpha,
          visible ? MathUtils.clamp(rawT * 4.5, 0, 1) : 0,
          8,
          dt
        );
        slot.dissolve = 0;

        group.position.copy(slot.currentPos);

        // Smoothly transition from graceful tumbling drift to upright outward-facing perch
        tempEuler.set(
          Math.sin(time * 1.1 + slot.swayPhase) * 0.45 * (1 - rawT),
          time * slot.fallSpinY + slot.swayPhase,
          Math.cos(time * 0.95 + slot.swayPhase) * 0.4 * (1 - rawT)
        );
        tempQuatA.setFromEuler(tempEuler);
        const alignBlend = MathUtils.smoothstep(rawT, 0.58, 1.0);
        group.quaternion.copy(tempQuatA).slerp(slot.targetQuat, alignBlend);

        if (rawT >= 1) {
          // Enforce max on-tree cap: if tree is full, melt immediately rather than crowding
          if (onTreeCount >= MAX_ON_TREE) {
            slot.phase = 'MELTING';
            slot.timer = 0;
          } else {
            slot.phase = 'PERCHED';
            slot.timer = 0;
            onTreeCount++;
          }
          slot.currentPos.copy(slot.targetPos);
        }
      } else if (slot.phase === 'PERCHED') {
        // Freeze the 3-second countdown while hovered so user can comfortably click to inspect
        if (!isHovered) {
          slot.timer += dt;
        }
        slot.entryAlpha = MathUtils.damp(slot.entryAlpha, visible ? 1 : 0, 6, dt);
        slot.dissolve = MathUtils.damp(slot.dissolve, 0, 6, dt);

        slot.currentPos.lerp(slot.targetPos, dt * 4);
        group.position.copy(slot.currentPos);
        if (isHovered) {
          group.position.multiplyScalar(1.06);
        }

        // Gentle hanging breeze sway while perched on branch
        group.quaternion.copy(slot.targetQuat);
        if (!isHovered) {
          tempEuler.set(
            Math.cos(time * 0.85 + slot.swayPhase) * 0.03,
            0,
            Math.sin(time * 1.0 + slot.swayPhase) * 0.05
          );
          tempQuatB.setFromEuler(tempEuler);
          group.quaternion.multiply(tempQuatB);
        }

        if (slot.timer >= PERCH_DURATION) {
          slot.phase = 'MELTING';
          slot.timer = 0;
        }
      } else if (slot.phase === 'MELTING') {
        if (isHovered) {
          // Rescue from melting if user hovers just in time
          slot.timer = Math.max(0, slot.timer - dt * 1.6);
        } else {
          slot.timer += dt;
        }

        const meltT = MathUtils.clamp(slot.timer / slot.meltDuration, 0, 1);
        slot.dissolve = meltT;
        slot.entryAlpha = MathUtils.damp(slot.entryAlpha, visible ? 1 : 0, 6, dt);

        // Gently shimmer and drift slightly upward as the snowflake-photo melts away
        group.position.copy(slot.targetPos);
        group.position.y += meltT * 0.35;
        group.quaternion.copy(slot.targetQuat);

        if (meltT >= 1) {
          slot.phase = 'IDLE';
          slot.timer = 0;
          slot.cooldown = 0.7 + Math.random() * 1.2;
          slot.dissolve = 1;
          slot.entryAlpha = 0;
          if (hoveredSlotRef.current === i) {
            setHoveredSlot(null);
          }
        }
      }

      const targetScale =
        visible && slot.phase !== 'IDLE' ? slot.baseScale * (isHovered ? 1.3 : 1.0) : 0.0001;
      const nextScale = MathUtils.damp(group.scale.x, targetScale, 7, dt);
      group.scale.setScalar(nextScale);

      group.visible = visible && slot.phase !== 'IDLE' && slot.entryAlpha > 0.015;
      mat.uniforms.uDissolve.value = slot.dissolve;
      mat.uniforms.uAlpha.value = slot.entryAlpha;
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>, slotIdx: number) => {
    if (!visible) return;
    const slot = slots[slotIdx];
    if (!slot || slot.phase === 'IDLE') return;
    e.stopPropagation();
    onSelectPhoto(slot.photoIndex);
  };

  return (
    <group>
      {slots.map((slot, i) => (
        <group
          key={slot.slotIndex}
          ref={(el) => {
            slotGroupRefs.current[i] = el;
          }}
          visible={false}
          onClick={(e) => handleClick(e, i)}
          onPointerOver={(e) => {
            if (!visible || slots[i].phase === 'IDLE') return;
            e.stopPropagation();
            setHoveredSlot(i);
          }}
          onPointerOut={() => {
            setHoveredSlot((prev) => (prev === i ? null : prev));
          }}
        >
          {/* Front Face */}
          <mesh geometry={cardGeo} material={materials[i]} position={[0, 0, 0.012]} />
          {/* Back Face */}
          <mesh
            geometry={cardGeo}
            material={materials[i]}
            position={[0, 0, -0.012]}
            rotation={[0, Math.PI, 0]}
          />
        </group>
      ))}
    </group>
  );
}
