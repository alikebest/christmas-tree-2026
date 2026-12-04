import { useEffect, useMemo, useRef } from 'react';
import { useFrame, extend } from '@react-three/fiber';
import { shaderMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { TREE_CONFIG, type SceneMode, type ThemeConfig } from '../../config/themes';

/**
 * Builds one deeply sculpted, fully opaque evergreen bough tier
 * with pronounced outward-flaring umbrella skirt, bold branch clusters,
 * and strong inter-tier ambient occlusion (deep shadow at neck, bright tips).
 */
function createSculptedTierGeometry(
  bottomRadius: number,
  topRadius: number,
  height: number,
  lobes: number,
  phase: number,
  isTopTier: boolean
): THREE.BufferGeometry {
  const radialSegs = 80;
  const heightSegs = 14;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // Ring 0..heightSegs: outer sculpted foliage canopy (bottom rim -> top neck)
  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = outer flaring skirt rim, 1 = recessed top neck under upper tier

    // Concave flaring profile creates clear stepped overhang between consecutive tiers
    const profileT = isTopTier ? Math.pow(1 - v, 1.15) : Math.pow(1 - v, 1.48);
    const baseR = MathUtils.lerp(topRadius, bottomRadius, profileT);

    // Bold branch clustering concentrated on the lower flaring boughs
    const lobeStrength = Math.pow(1 - v, 0.72);

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;

      const lobeCos = Math.cos(theta * lobes + phase);
      const lobeFactor = 0.5 + 0.5 * lobeCos; // 0 = deep cleft between boughs, 1 = protruding branch tip
      const secondaryFrond = Math.sin(theta * lobes * 3.0 + phase * 1.7) * 0.042;
      const needleMicro = Math.cos(theta * lobes * 6.0 - v * 10.0) * 0.016;

      const radialScale =
        1.0 +
        lobeStrength *
          (0.28 * Math.pow(lobeFactor, 1.45) - 0.13 + secondaryFrond + needleMicro);

      const r = isTopTier && iy === heightSegs ? 0 : Math.max(0.02, baseR * radialScale);

      // Natural spruce drape: dips slightly at bough shoulder then gently sweeps out at the very tip
      const drape =
        -Math.pow(1 - v, 1.6) * (0.55 + bottomRadius * 0.045) * (0.35 + 0.65 * lobeFactor) +
        Math.pow(1 - v, 5.0) * 0.22 * lobeFactor;
      const y = v * height + drape;

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);

      // High-contrast inter-tier shading:
      // - Deep shadow at upper neck tucked underneath the tier above (v -> 1)
      // - Crisp bright highlight along the protruding outer bough rim & branch ridges (v -> 0)
      const neckShadow = isTopTier
        ? MathUtils.lerp(1.18, 0.72, Math.pow(v, 1.4))
        : MathUtils.lerp(1.22, 0.2, Math.pow(v, 1.15));
      const valleyShadow = MathUtils.lerp(0.62, 1.16, Math.pow(lobeFactor, 1.15));
      const rimLift = Math.pow(1 - v, 2.4) * 0.24 * lobeFactor;

      const shade = MathUtils.clamp(neckShadow * valleyShadow + rimLift, 0.16, 1.42);
      colors.push(shade, shade, shade);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward-facing normals in Three.js right-handed space
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  // Dark recessed underside cap so each overhanging tier casts crisp visual depth underneath
  const centerIndex = positions.length / 3;
  positions.push(0, 0.55, 0);
  colors.push(0.14, 0.14, 0.14);

  for (let ix = 0; ix < radialSegs; ix++) {
    indices.push(centerIndex, ix, ix + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const AccentDustMaterial = shaderMaterial(
  {
    uTime: 0,
    uProgress: 1,
    uColorPrimary: new THREE.Color('#f5d07a'),
    uColorSecondary: new THREE.Color('#ffffff'),
    uPixelRatio: 1,
  },
  /* glsl */ `
    uniform float uTime;
    uniform float uProgress;
    uniform float uPixelRatio;

    attribute vec3 aTreePos;
    attribute float aRandom;

    varying float vRandom;
    varying float vTwinkle;
    varying float vMix;

    float easeInOutCubic(float t) {
      return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
    }

    void main() {
      float t = easeInOutCubic(uProgress);
      vec3 formedDrift = vec3(
        sin(uTime * 1.1 + aRandom * 18.0) * 0.06,
        cos(uTime * 0.9 + aRandom * 14.0) * 0.05,
        cos(uTime * 1.1 + aRandom * 18.0) * 0.06
      );
      vec3 chaosDrift = vec3(
        sin(uTime * 0.4 + position.y * 0.2),
        cos(uTime * 0.35 + position.x * 0.2),
        sin(uTime * 0.45 + position.z * 0.2)
      ) * 0.65;

      vec3 finalPos = mix(position + chaosDrift, aTreePos + formedDrift, t);
      vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);

      float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + aRandom * 3.2) + aRandom * 28.0);
      float baseSize = mix(42.0, 68.0, aRandom) * mix(1.25, 0.85, t);
      gl_PointSize = clamp((baseSize * twinkle * uPixelRatio) / max(-mvPosition.z, 1.0), 1.5, 18.0);
      gl_Position = projectionMatrix * mvPosition;

      vRandom = aRandom;
      vTwinkle = twinkle;
      vMix = t;
    }
  `,
  /* glsl */ `
    uniform vec3 uColorPrimary;
    uniform vec3 uColorSecondary;

    varying float vRandom;
    varying float vTwinkle;
    varying float vMix;

    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float glow = pow(smoothstep(0.5, 0.04, d), 1.75);
      vec3 col = mix(uColorPrimary, uColorSecondary, step(0.62, vRandom));
      gl_FragColor = vec4(col * (1.1 + 0.55 * vTwinkle), glow * mix(0.88, 0.72, vMix));
    }
  `
);

extend({ AccentDustMaterial });

interface FoliageProps {
  mode: SceneMode;
  theme: ThemeConfig;
}

interface TierData {
  geo: THREE.BufferGeometry;
  y: number;
  baseSpin: number;
}

const targetOuterColor = new THREE.Color();
const targetInnerColor = new THREE.Color();
const targetTipColor = new THREE.Color();

export function Foliage({ mode, theme }: FoliageProps) {
  const tierMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dustMatRef = useRef<any>(null);

  const tierCount = 9;

  // Shared fully opaque sculpted evergreen material (colors smoothly lerped per-frame from theme)
  const tierMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#0d5238'),
        emissive: new THREE.Color('#042419'),
        emissiveIntensity: 0.16,
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.12,
        envMapIntensity: 1.05,
      }),
    []
  );

  // Build 7 distinct stepped spruce tiers above the exposed trunk & roots
  const tiers = useMemo<TierData[]>(() => {
    const h = TREE_CONFIG.height;
    const rBase = TREE_CONFIG.radius;
    const list: TierData[] = [];

    for (let i = 2; i < tierCount; i++) {
      const localIdx = i - 2; // 0..6 (7 visible tiers)
      const localFrac = localIdx / 6;
      const frac = i / tierCount;
      const isTop = i === tierCount - 1;
      const y = frac * (h * 0.86) - h / 2 - 0.15;

      // Distinct stepped overhang radii from broad lower skirt to crisp tapered crown
      const bottomRadius = Math.pow(1 - frac * 0.86, 0.9) * rBase * 1.06;
      const topRadius = isTop ? 0 : bottomRadius * 0.25;
      const tierHeight = isTop ? 4.3 : MathUtils.lerp(3.65, 2.95, localFrac);
      const lobes = Math.round(11 - localIdx * 0.65);
      const phase = localIdx * 1.48;

      const geo = createSculptedTierGeometry(bottomRadius, topRadius, tierHeight, lobes, phase, isTop);
      list.push({
        geo,
        y,
        baseSpin: localIdx * 0.42,
      });
    }

    return list;
  }, [tierCount]);

  // Subtle surface sparkle dust (and star-cloud particles in CHAOS mode)
  const { chaosPositions, treePositions, randoms } = useMemo(() => {
    const count = 3600;
    const h = TREE_CONFIG.height;
    const rBase = TREE_CONFIG.radius;

    const chaosPositions = new Float32Array(count * 3);
    const treePositions = new Float32Array(count * 3);
    const randoms = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Chaos starfield cloud
      const u = Math.random();
      const v = Math.random();
      const thetaC = u * Math.PI * 2;
      const phiC = Math.acos(2 * v - 1);
      const radC = 12 + Math.cbrt(Math.random()) * 22;
      chaosPositions[i * 3] = radC * Math.sin(phiC) * Math.cos(thetaC);
      chaosPositions[i * 3 + 1] = radC * Math.cos(phiC) * 0.72 + 1.5;
      chaosPositions[i * 3 + 2] = radC * Math.sin(phiC) * Math.sin(thetaC);

      // Surface glint points resting just outside the remaining upper foliage tiers
      const rawNormY = 1 - Math.pow(Math.random(), 0.76);
      const normY = 0.2 + rawNormY * 0.8;
      const y = normY * h - h / 2;
      const r = Math.pow(1 - normY, 0.92) * rBase * (1.01 + Math.random() * 0.08) + 0.12;
      const theta = Math.random() * Math.PI * 2;

      treePositions[i * 3] = Math.cos(theta) * r;
      treePositions[i * 3 + 1] = y;
      treePositions[i * 3 + 2] = Math.sin(theta) * r;

      randoms[i] = Math.random();
    }

    return { chaosPositions, treePositions, randoms };
  }, []);

  useEffect(() => {
    return () => {
      tiers.forEach((tier) => tier.geo.dispose());
      tierMaterial.dispose();
    };
  }, [tiers, tierMaterial]);

  const progressRef = useRef(1);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const isFormed = mode === 'FORMED';
    progressRef.current = MathUtils.damp(progressRef.current, isFormed ? 1 : 0, 2.6, dt);

    // Smoothly transition solid evergreen material color with theme
    targetOuterColor.set(theme.foliage.outer);
    targetInnerColor.set(theme.foliage.inner);
    tierMaterial.color.lerp(targetOuterColor, dt * 4);
    tierMaterial.emissive.lerp(targetInnerColor, dt * 4);

    // Staggered blossoming animation for each solid foliage tier
    const p = progressRef.current;
    for (let i = 0; i < tiers.length; i++) {
      const mesh = tierMeshRefs.current[i];
      if (!mesh) continue;

      const localT = MathUtils.clamp((p - i * 0.035) / (1 - (tiers.length - 1) * 0.035), 0, 1);
      const eased = localT < 0.5
        ? 4 * localT * localT * localT
        : 1 - Math.pow(-2 * localT + 2, 3) / 2;

      mesh.visible = eased > 0.015;
      const scaleXZ = Math.max(0.001, eased);
      const scaleY = Math.max(0.001, 0.25 + 0.75 * eased);
      mesh.scale.set(scaleXZ, scaleY, scaleXZ);
      mesh.rotation.y = tiers[i].baseSpin + (1 - eased) * 1.15;
    }

    // Update surface sparkle dust
    const dustMat = dustMatRef.current;
    if (dustMat) {
      dustMat.uTime = state.clock.elapsedTime;
      dustMat.uPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      dustMat.uProgress = progressRef.current;

      targetTipColor.set(theme.foliage.tip);
      dustMat.uColorPrimary.lerp(targetTipColor, dt * 4);
      targetOuterColor.set(theme.star.color);
      dustMat.uColorSecondary.lerp(targetOuterColor, dt * 4);
    }
  });

  return (
    <group>
      {/* 9 Layered Solid Sculpted Spruce Canopy Tiers */}
      {tiers.map((tier, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            tierMeshRefs.current[idx] = el;
          }}
          geometry={tier.geo}
          material={tierMaterial}
          position={[0, tier.y, 0]}
          castShadow
          receiveShadow
        />
      ))}

      {/* Subtle Outer Shimmer Dust (expands into starry nebula in CHAOS mode) */}
      <points frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[chaosPositions, 3]} />
          <bufferAttribute attach="attributes-aTreePos" args={[treePositions, 3]} />
          <bufferAttribute attach="attributes-aRandom" args={[randoms, 1]} />
        </bufferGeometry>
        {/* @ts-expect-error custom R3F extended shaderMaterial */}
        <accentDustMaterial
          ref={dustMatRef}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
}
