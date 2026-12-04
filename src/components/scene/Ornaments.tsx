import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TREE_CONFIG, type SceneMode, type ThemeConfig } from '../../config/themes';

interface OrnamentsProps {
  mode: SceneMode;
  theme: ThemeConfig;
}

const dummy = new THREE.Object3D();
const tempColor = new THREE.Color();

interface OrnamentSeed {
  treePos: THREE.Vector3;
  chaosPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  scale: number;
  colorIndex: number;
  speed: number;
  phase: number;
  spin: THREE.Vector3;
}

export function Ornaments({ mode, theme }: OrnamentsProps) {
  const baublesRef = useRef<THREE.InstancedMesh>(null);
  const crystalsRef = useRef<THREE.InstancedMesh>(null);
  const lightsRef = useRef<THREE.InstancedMesh>(null);

  const baubleCount = TREE_CONFIG.ornamentCount;
  const crystalCount = 48;
  const lightCount = TREE_CONFIG.lightCount;

  const { baubles, crystals, lights } = useMemo(() => {
    const h = TREE_CONFIG.height;
    const rBase = TREE_CONFIG.radius;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    const makeSeeds = (
      count: number,
      radiusOffset: number,
      minScale: number,
      maxScale: number,
      yMin = 0.06,
      yMax = 0.94
    ): OrnamentSeed[] => {
      return Array.from({ length: count }, (_, i) => {
        const frac = (i + 0.5) / count;
        const normY = yMin + frac * (yMax - yMin);
        const y = normY * h - h / 2;
        const r = Math.pow(1 - normY, 0.92) * rBase * (1.0 + Math.random() * 0.08) + radiusOffset;
        const theta = i * goldenAngle + Math.random() * 0.35;

        const treePos = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
        const chaosPos = new THREE.Vector3(
          (Math.random() - 0.5) * 52,
          (Math.random() - 0.5) * 34 + 2,
          (Math.random() - 0.5) * 52
        );

        return {
          treePos,
          chaosPos,
          currentPos: treePos.clone(),
          scale: minScale + Math.random() * (maxScale - minScale),
          colorIndex: i,
          speed: 1.5 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          spin: new THREE.Vector3(
            (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.5) * 1.6,
            (Math.random() - 0.5) * 1.4
          ),
        };
      });
    };

    return {
      baubles: makeSeeds(baubleCount, 0.12, 0.24, 0.44, 0.22, 0.94),
      crystals: makeSeeds(crystalCount, 0.35, 0.22, 0.38, 0.24, 0.92),
      lights: makeSeeds(lightCount, 0.22, 0.08, 0.15, 0.21, 0.96),
    };
  }, [baubleCount, crystalCount, lightCount]);

  // Update instance colors whenever theme changes
  useEffect(() => {
    if (baublesRef.current) {
      baubles.forEach((item, i) => {
        const hex = theme.ornaments[item.colorIndex % theme.ornaments.length];
        tempColor.set(hex);
        baublesRef.current!.setColorAt(i, tempColor);
      });
      if (baublesRef.current.instanceColor) baublesRef.current.instanceColor.needsUpdate = true;
    }

    if (crystalsRef.current) {
      crystals.forEach((item, i) => {
        const hex = theme.lights[item.colorIndex % theme.lights.length];
        tempColor.set(hex);
        crystalsRef.current!.setColorAt(i, tempColor);
      });
      if (crystalsRef.current.instanceColor) crystalsRef.current.instanceColor.needsUpdate = true;
    }

    if (lightsRef.current) {
      lights.forEach((item, i) => {
        const hex = theme.lights[item.colorIndex % theme.lights.length];
        tempColor.set(hex).multiplyScalar(2.4);
        lightsRef.current!.setColorAt(i, tempColor);
      });
      if (lightsRef.current.instanceColor) lightsRef.current.instanceColor.needsUpdate = true;
    }
  }, [theme, baubles, crystals, lights]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = state.clock.elapsedTime;
    const isFormed = mode === 'FORMED';

    if (baublesRef.current) {
      for (let i = 0; i < baubles.length; i++) {
        const item = baubles[i];
        const target = isFormed ? item.treePos : item.chaosPos;
        item.currentPos.lerp(target, dt * (isFormed ? 2.4 : 1.5));

        dummy.position.copy(item.currentPos);
        if (isFormed) {
          dummy.position.y += Math.sin(time * 1.2 + item.phase) * 0.04;
          dummy.rotation.set(0, time * 0.25 + item.phase, 0);
        } else {
          dummy.rotation.set(time * item.spin.x, time * item.spin.y, time * item.spin.z);
        }
        dummy.scale.setScalar(item.scale);
        dummy.updateMatrix();
        baublesRef.current.setMatrixAt(i, dummy.matrix);
      }
      baublesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (crystalsRef.current) {
      for (let i = 0; i < crystals.length; i++) {
        const item = crystals[i];
        const target = isFormed ? item.treePos : item.chaosPos;
        item.currentPos.lerp(target, dt * (isFormed ? 2.2 : 1.4));

        dummy.position.copy(item.currentPos);
        dummy.position.y += Math.sin(time * 1.6 + item.phase) * 0.08;
        dummy.rotation.set(time * 0.4 + item.phase, time * 0.9 + item.phase, 0);
        const pulse = 0.9 + 0.15 * Math.sin(time * 2.2 + item.phase);
        dummy.scale.set(item.scale * 0.72 * pulse, item.scale * 1.35 * pulse, item.scale * 0.72 * pulse);
        dummy.updateMatrix();
        crystalsRef.current.setMatrixAt(i, dummy.matrix);
      }
      crystalsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (lightsRef.current) {
      for (let i = 0; i < lights.length; i++) {
        const item = lights[i];
        const target = isFormed ? item.treePos : item.chaosPos;
        item.currentPos.lerp(target, dt * (isFormed ? 2.8 : 1.7));

        const twinkle = 0.55 + 0.65 * (0.5 + 0.5 * Math.sin(time * item.speed + item.phase));
        dummy.position.copy(item.currentPos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(item.scale * (isFormed ? twinkle : 0.7));
        dummy.updateMatrix();
        lightsRef.current.setMatrixAt(i, dummy.matrix);
      }
      lightsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Luxury Metallic Glossy Baubles */}
      <instancedMesh ref={baublesRef} args={[undefined, undefined, baubleCount]} frustumCulled={false}>
        <sphereGeometry args={[1, 20, 20]} />
        <meshPhysicalMaterial
          roughness={0.14}
          metalness={0.82}
          clearcoat={1}
          clearcoatRoughness={0.1}
          envMapIntensity={1.4}
        />
      </instancedMesh>

      {/* Faceted Diamond Crystal Pendants */}
      <instancedMesh ref={crystalsRef} args={[undefined, undefined, crystalCount]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshPhysicalMaterial
          roughness={0.08}
          metalness={0.2}
          clearcoat={1}
          emissive={theme.star.emissive}
          emissiveIntensity={0.45}
          envMapIntensity={1.6}
        />
      </instancedMesh>

      {/* Warm Twinkling Fairy Lights */}
      <instancedMesh ref={lightsRef} args={[undefined, undefined, lightCount]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}
