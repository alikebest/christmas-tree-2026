import { useEffect, useMemo, useRef } from 'react';
import { useFrame, extend } from '@react-three/fiber';
import { shaderMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { TREE_CONFIG, type ThemeConfig } from '../../config/themes';

/**
 * Procedurally renders a 2x2 crisp high-resolution atlas of 4 distinct
 * six-fold ice-crystal snowflake designs on an offscreen canvas.
 */
function createSnowflakeAtlas(): THREE.CanvasTexture {
  const size = 512;
  const cell = size / 2; // 256px per crystal variant
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const drawPolygon = (sides: number, radius: number, rotation = 0) => {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + rotation;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  const drawSoftCore = (radius: number, alpha: number) => {
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.45, `rgba(235, 248, 255, ${alpha * 0.45})`);
    grad.addColorStop(1, 'rgba(220, 242, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawArmBranch = (
    dist: number,
    length: number,
    width: number,
    angle = Math.PI / 3,
    subBranches = false
  ) => {
    ctx.lineWidth = width;
    for (const dir of [-1, 1]) {
      const x1 = dist;
      const y1 = 0;
      const x2 = dist + Math.cos(angle) * length;
      const y2 = dir * Math.sin(angle) * length;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (subBranches && length > 14) {
        ctx.lineWidth = width * 0.65;
        const midX = x1 + (x2 - x1) * 0.55;
        const midY = y1 + (y2 - y1) * 0.55;
        const subLen = length * 0.42;
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.lineTo(midX + subLen * 0.9, midY);
        ctx.moveTo(midX, midY);
        ctx.lineTo(midX + Math.cos(angle * 1.1) * subLen * 0.6, midY + dir * subLen * 0.8);
        ctx.stroke();
        ctx.lineWidth = width;
      }
    }
  };

  const renderVariant = (col: number, row: number, variant: number) => {
    const cx = col * cell + cell / 2;
    const cy = row * cell + cell / 2;
    const maxR = cell * 0.4; // Safe margin inside cell so rotated UVs never clip

    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(210, 238, 255, 0.72)';
    ctx.shadowBlur = 7;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fillStyle = 'rgba(245, 252, 255, 0.9)';

    // Subtle crystalline ambient glow
    drawSoftCore(maxR * 0.78, 0.24);

    if (variant === 0) {
      // Variant 0: Classic Stellar Dendrite
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(maxR, 0);
        ctx.stroke();

        drawArmBranch(maxR * 0.3, maxR * 0.32, 3.0, Math.PI / 3, true);
        drawArmBranch(maxR * 0.56, maxR * 0.28, 2.5, Math.PI / 3, true);
        drawArmBranch(maxR * 0.78, maxR * 0.16, 2.0, Math.PI / 3, false);

        // Tip crystal diamond
        ctx.beginPath();
        ctx.moveTo(maxR + 4, 0);
        ctx.lineTo(maxR - 5, 4);
        ctx.lineTo(maxR - 10, 0);
        ctx.lineTo(maxR - 5, -4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      drawPolygon(6, maxR * 0.2, Math.PI / 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.stroke();
    } else if (variant === 1) {
      // Variant 1: Fernlike Lace Crystal
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(maxR * 0.98, 0);
        ctx.stroke();

        drawArmBranch(maxR * 0.24, maxR * 0.24, 2.1, Math.PI / 3.1, false);
        drawArmBranch(maxR * 0.4, maxR * 0.34, 2.2, Math.PI / 3, true);
        drawArmBranch(maxR * 0.58, maxR * 0.28, 2.0, Math.PI / 3, false);
        drawArmBranch(maxR * 0.73, maxR * 0.2, 1.8, Math.PI / 3, false);
        drawArmBranch(maxR * 0.85, maxR * 0.11, 1.5, Math.PI / 3, false);
        ctx.restore();
      }
      drawPolygon(6, maxR * 0.14, 0);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.fill();
    } else if (variant === 2) {
      // Variant 2: Translucent Hexagonal Plate with Ridges
      drawPolygon(6, maxR * 0.56, 0);
      const plateGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, maxR * 0.58);
      plateGrad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
      plateGrad.addColorStop(0.6, 'rgba(220, 244, 255, 0.34)');
      plateGrad.addColorStop(1, 'rgba(255, 255, 255, 0.78)');
      ctx.fillStyle = plateGrad;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.stroke();

      drawPolygon(6, maxR * 0.3, 0);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(maxR * 0.98, 0);
        ctx.stroke();

        drawArmBranch(maxR * 0.62, maxR * 0.22, 2.4, Math.PI / 3, false);
        drawArmBranch(maxR * 0.8, maxR * 0.13, 1.8, Math.PI / 3, false);
        ctx.restore();
      }
    } else {
      // Variant 3: Delicate Faceted Ice Star
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        // Tapered crystalline spear
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(maxR * 0.95, 0);
        ctx.lineTo(0, 4.5);
        ctx.closePath();
        ctx.fillStyle = 'rgba(245, 252, 255, 0.82)';
        ctx.fill();

        drawArmBranch(maxR * 0.45, maxR * 0.26, 2.3, Math.PI / 3, false);
        drawArmBranch(maxR * 0.7, maxR * 0.16, 1.8, Math.PI / 3, false);

        // Short intermediate crystal facet at 30 deg
        ctx.rotate(Math.PI / 6);
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(maxR * 0.42, 0);
        ctx.stroke();
        ctx.restore();
      }
      drawSoftCore(maxR * 0.26, 0.85);
    }

    ctx.restore();
  };

  renderVariant(0, 0, 0);
  renderVariant(1, 0, 1);
  renderVariant(0, 1, 2);
  renderVariant(1, 1, 3);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const CrystalSnowMaterial = shaderMaterial(
  {
    uTime: 0,
    uColor: new THREE.Color('#eef7ff'),
    uOpacity: 0.9,
    uPixelRatio: 1,
    uAtlas: null as THREE.Texture | null,
  },
  /* glsl */ `
    uniform float uTime;
    uniform float uPixelRatio;

    attribute float aSpeed;
    attribute float aRandom;
    attribute float aSize;
    attribute float aRotation;
    attribute float aSpin;
    attribute float aVariant;

    varying float vAlpha;
    varying float vAngle;
    varying float vVariant;
    varying float vGlint;

    void main() {
      vec3 pos = position;
      float fallRange = 56.0;
      pos.y = mod(pos.y - uTime * aSpeed + fallRange * 0.5, fallRange) - fallRange * 0.5;

      // Natural winter breeze & fluttering drift
      float swayFreq = 0.35 + aRandom * 0.45;
      float swayAmp = 1.2 + aRandom * 1.4;
      pos.x += sin(uTime * swayFreq + aRandom * 31.4) * swayAmp + sin(uTime * 0.18 + pos.y * 0.08) * 0.8;
      pos.z += cos(uTime * (swayFreq * 0.85) + aRandom * 23.1) * swayAmp;

      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      float depth = max(-mvPosition.z, 2.0);
      gl_PointSize = clamp((aSize * uPixelRatio) / depth, 4.0, 46.0);
      gl_Position = projectionMatrix * mvPosition;

      // Soft vertical fade-in/out & subtle distance fade
      float edgeFade = smoothstep(-28.0, -19.0, pos.y) * smoothstep(28.0, 19.0, pos.y);
      float nearFade = smoothstep(3.0, 10.0, depth);
      vAlpha = edgeFade * nearFade * (0.55 + 0.45 * aRandom);

      vAngle = aRotation + uTime * aSpin;
      vVariant = aVariant;

      // Delicate ice-crystal light glint as the flake rotates
      float glintWave = sin(uTime * (1.8 + aRandom * 2.5) + aRandom * 40.0);
      vGlint = pow(max(glintWave, 0.0), 6.0);
    }
  `,
  /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform sampler2D uAtlas;

    varying float vAlpha;
    varying float vAngle;
    varying float vVariant;
    varying float vGlint;

    void main() {
      vec2 centered = gl_PointCoord - vec2(0.5);
      float c = cos(vAngle);
      float s = sin(vAngle);
      vec2 rotated = vec2(
        centered.x * c - centered.y * s,
        centered.x * s + centered.y * c
      ) + vec2(0.5);

      if (rotated.x < 0.0 || rotated.x > 1.0 || rotated.y < 0.0 || rotated.y > 1.0) {
        discard;
      }

      // Pick one of the 4 crystal cells in the 2x2 atlas
      float idx = floor(vVariant + 0.5);
      float col = mod(idx, 2.0);
      float row = floor(idx * 0.5);
      vec2 atlasUv = (rotated + vec2(col, row)) * 0.5;

      vec4 texSample = texture2D(uAtlas, atlasUv);
      if (texSample.a < 0.03) discard;

      // Crisp ice-white core tinted subtly by theme color + specular glint
      vec3 crystalColor = mix(uColor, vec3(1.0), 0.58 + vGlint * 0.35);
      float brightness = 1.0 + vGlint * 0.55;
      float finalAlpha = texSample.a * vAlpha * uOpacity;

      gl_FragColor = vec4(crystalColor * brightness, finalAlpha);
    }
  `
);

extend({ CrystalSnowMaterial });

interface SnowfallProps {
  enabled: boolean;
  count: number;
  theme: ThemeConfig;
}

const targetSnowColor = new THREE.Color();

export function Snowfall({ enabled, count, theme }: SnowfallProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const matRef = useRef<any>(null);
  const geoRef = useRef<THREE.BufferGeometry>(null);

  const atlasTexture = useMemo(() => createSnowflakeAtlas(), []);

  useEffect(() => {
    return () => {
      atlasTexture.dispose();
    };
  }, [atlasTexture]);

  const { positions, speeds, randoms, sizes, rotations, spins, variants } = useMemo(() => {
    const maxCount = TREE_CONFIG.maxSnowCount;
    const positions = new Float32Array(maxCount * 3);
    const speeds = new Float32Array(maxCount);
    const randoms = new Float32Array(maxCount);
    const sizes = new Float32Array(maxCount);
    const rotations = new Float32Array(maxCount);
    const spins = new Float32Array(maxCount);
    const variants = new Float32Array(maxCount);

    for (let i = 0; i < maxCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 68;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 56;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 68;

      const sizeRoll = Math.random();
      // Mix of delicate small crystals + striking hero foreground snowflakes
      const crystalSize =
        sizeRoll > 0.82
          ? 520 + Math.random() * 440
          : sizeRoll > 0.4
          ? 270 + Math.random() * 240
          : 150 + Math.random() * 140;

      sizes[i] = crystalSize;
      // Larger flakes drift down slightly slower and more gracefully
      speeds[i] = MathUtils.lerp(2.5, 1.05, Math.min(crystalSize / 900, 1)) + Math.random() * 0.5;
      randoms[i] = Math.random();
      rotations[i] = Math.random() * Math.PI * 2;
      spins[i] = (Math.random() - 0.5) * 1.1;
      variants[i] = i % 4;
    }

    return { positions, speeds, randoms, sizes, rotations, spins, variants };
  }, []);

  // Update GPU draw range instantaneously with zero geometry rebuild when slider moves
  useEffect(() => {
    if (!geoRef.current) return;
    const activeCount = MathUtils.clamp(Math.round(count), 0, TREE_CONFIG.maxSnowCount);
    geoRef.current.setDrawRange(0, activeCount);
  }, [count]);

  useFrame((state, delta) => {
    const mat = matRef.current;
    if (!mat) return;
    const dt = Math.min(delta, 0.05);

    mat.uTime = state.clock.elapsedTime;
    mat.uPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    mat.uOpacity = MathUtils.damp(mat.uOpacity, enabled && count > 0 ? 0.92 : 0, 3.5, dt);

    targetSnowColor.set(theme.snow);
    mat.uColor.lerp(targetSnowColor, dt * 4);
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry ref={geoRef}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aSpeed" args={[speeds, 1]} />
        <bufferAttribute attach="attributes-aRandom" args={[randoms, 1]} />
        <bufferAttribute attach="attributes-aSize" args={[sizes, 1]} />
        <bufferAttribute attach="attributes-aRotation" args={[rotations, 1]} />
        <bufferAttribute attach="attributes-aSpin" args={[spins, 1]} />
        <bufferAttribute attach="attributes-aVariant" args={[variants, 1]} />
      </bufferGeometry>
      {/* @ts-expect-error custom R3F extended shaderMaterial */}
      <crystalSnowMaterial
        ref={matRef}
        uAtlas={atlasTexture}
        transparent
        depthWrite={false}
        blending={THREE.NormalBlending}
      />
    </points>
  );
}
