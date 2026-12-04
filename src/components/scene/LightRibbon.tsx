import { useMemo, useRef } from 'react';
import { useFrame, extend } from '@react-three/fiber';
import { shaderMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { TREE_CONFIG, type SceneMode, type ThemeConfig } from '../../config/themes';

const RibbonParticleMaterial = shaderMaterial(
  {
    uTime: 0,
    uProgress: 1,
    uColorPrimary: new THREE.Color('#ffe29a'),
    uColorSecondary: new THREE.Color('#e6a84e'),
    uPixelRatio: 1,
  },
  /* glsl */ `
    uniform float uTime;
    uniform float uProgress;
    uniform float uPixelRatio;

    attribute vec3 aTreePos;
    attribute float aPhase;
    attribute float aRandom;
    attribute float aStrand;

    varying float vPhase;
    varying float vRandom;
    varying float vStrand;
    varying float vPulse;

    float easeInOutCubic(float t) {
      return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
    }

    void main() {
      float t = easeInOutCubic(uProgress);

      // Travelling light wave spiraling upward along the ribbon
      float wave = sin(aPhase * 18.0 - uTime * 2.8 + aStrand * 3.14159);
      float pulse = 0.65 + 0.35 * wave;

      vec3 floatOffset = vec3(
        sin(uTime * 1.4 + aPhase * 12.0 + aRandom * 6.28) * 0.12,
        cos(uTime * 1.2 + aPhase * 10.0) * 0.12,
        cos(uTime * 1.4 + aPhase * 12.0 + aRandom * 6.28) * 0.12
      );

      vec3 finalPos = mix(position, aTreePos + floatOffset, t);
      vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);

      float size = mix(28.0, 62.0, aRandom) * (0.75 + 0.55 * pulse);
      gl_PointSize = clamp((size * uPixelRatio) / max(-mvPosition.z, 1.0), 1.5, 20.0);
      gl_Position = projectionMatrix * mvPosition;

      vPhase = aPhase;
      vRandom = aRandom;
      vStrand = aStrand;
      vPulse = pulse;
    }
  `,
  /* glsl */ `
    uniform vec3 uColorPrimary;
    uniform vec3 uColorSecondary;

    varying float vPhase;
    varying float vRandom;
    varying float vStrand;
    varying float vPulse;

    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;

      float core = smoothstep(0.5, 0.0, d);
      float halo = pow(core, 1.8);

      vec3 col = mix(uColorPrimary, uColorSecondary, vStrand * 0.65 + vRandom * 0.35);
      // Bright white-gold core for sparkle
      col = mix(col, vec3(1.0), pow(core, 4.0) * 0.6);

      gl_FragColor = vec4(col * (1.1 + vPulse * 0.7), halo * 0.92);
    }
  `
);

extend({ RibbonParticleMaterial });

interface LightRibbonProps {
  mode: SceneMode;
  theme: ThemeConfig;
}

const targetPrimary = new THREE.Color();
const targetSecondary = new THREE.Color();

export function LightRibbon({ mode, theme }: LightRibbonProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const materialRef = useRef<any>(null);

  const { chaosPositions, treePositions, phases, randoms, strands } = useMemo(() => {
    const count = TREE_CONFIG.ribbonParticles;
    const h = TREE_CONFIG.height;
    const rBase = TREE_CONFIG.radius;

    const chaosPositions = new Float32Array(count * 3);
    const treePositions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const randoms = new Float32Array(count);
    const strands = new Float32Array(count);

    const turns = 3.8;

    for (let i = 0; i < count; i++) {
      const strand = i % 2; // Dual intertwined silk light ribbons
      const progress = i / count;
      const normY = 0.2 + progress * 0.78;
      const y = normY * h - h / 2;

      const angle = progress * Math.PI * 2 * turns + strand * Math.PI;
      const baseRadius = Math.pow(1 - normY, 0.92) * (rBase + 0.55) + 0.35;

      // Soft ribbon thickness & dust scatter
      const radialSpread = (Math.random() - 0.5) * 0.65;
      const verticalSpread = (Math.random() - 0.5) * 0.45;
      const r = Math.max(0.2, baseRadius + radialSpread);

      treePositions[i * 3] = Math.cos(angle) * r;
      treePositions[i * 3 + 1] = y + verticalSpread;
      treePositions[i * 3 + 2] = Math.sin(angle) * r;

      // Chaos: wide luminous Milky Way swirl
      const chaosAngle = progress * Math.PI * 6 + strand * Math.PI + (Math.random() - 0.5) * 0.7;
      const chaosRadius = 10 + progress * 24 + (Math.random() - 0.5) * 4;
      chaosPositions[i * 3] = Math.cos(chaosAngle) * chaosRadius;
      chaosPositions[i * 3 + 1] = (Math.random() - 0.5) * 18;
      chaosPositions[i * 3 + 2] = Math.sin(chaosAngle) * chaosRadius;

      phases[i] = progress;
      randoms[i] = Math.random();
      strands[i] = strand;
    }

    return { chaosPositions, treePositions, phases, randoms, strands };
  }, []);

  useFrame((state, delta) => {
    const mat = materialRef.current;
    if (!mat) return;

    const dt = Math.min(delta, 0.05);
    mat.uTime = state.clock.elapsedTime;
    mat.uPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    mat.uProgress = MathUtils.damp(mat.uProgress, mode === 'FORMED' ? 1 : 0, 2.0, dt);

    targetPrimary.set(theme.ribbon.primary);
    targetSecondary.set(theme.ribbon.secondary);
    mat.uColorPrimary.lerp(targetPrimary, dt * 4);
    mat.uColorSecondary.lerp(targetSecondary, dt * 4);
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[chaosPositions, 3]} />
        <bufferAttribute attach="attributes-aTreePos" args={[treePositions, 3]} />
        <bufferAttribute attach="attributes-aPhase" args={[phases, 1]} />
        <bufferAttribute attach="attributes-aRandom" args={[randoms, 1]} />
        <bufferAttribute attach="attributes-aStrand" args={[strands, 1]} />
      </bufferGeometry>
      {/* @ts-expect-error custom R3F extended shaderMaterial */}
      <ribbonParticleMaterial
        ref={materialRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
