import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * Creates a sculpted glossy apple geometry with top/bottom dimples and subtle 5-lobe fullness.
 */
function createAppleGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.06), // bottom dimple center
    new THREE.Vector2(0.14, 0.02),
    new THREE.Vector2(0.32, 0.07),
    new THREE.Vector2(0.46, 0.24),
    new THREE.Vector2(0.51, 0.45),
    new THREE.Vector2(0.48, 0.68),
    new THREE.Vector2(0.38, 0.85),
    new THREE.Vector2(0.22, 0.92),
    new THREE.Vector2(0.09, 0.84), // top stem recess
    new THREE.Vector2(0.0, 0.78),
  ];

  const geo = new THREE.LatheGeometry(profile, 32);
  const pos = geo.attributes.position;

  // Add subtle natural 5-lobe organic apple contour
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.01) continue;
    const angle = Math.atan2(z, x);
    const lobe = 1.0 + 0.032 * Math.sin(angle * 5.0) * Math.sin((y / 0.92) * Math.PI);
    pos.setX(i, x * lobe);
    pos.setZ(i, z * lobe);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a warm ruby-red apple skin texture with subtle highlight & bottom blush variation.
 */
function createAppleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#7a0c14');
  grad.addColorStop(0.18, '#c81422');
  grad.addColorStop(0.55, '#e01e2b');
  grad.addColorStop(0.84, '#b81320');
  grad.addColorStop(1.0, '#d97a38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate organic vertical blush streaks & tiny golden lenticel speckles
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * 256 + ((i * 17) % 9);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 120, 90, 0.12)' : 'rgba(95, 6, 12, 0.14)';
    ctx.fillRect(x, 0, 3 + (i % 4), 256);
  }
  for (let i = 0; i < 160; i++) {
    const x = (i * 53) % 256;
    const y = 32 + ((i * 97) % 192);
    ctx.fillStyle = 'rgba(255, 224, 160, 0.22)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a smooth rounded candy disk (lollipop head) with beveled edges
 * and planar UVs on front/back faces so spiral swirl textures map cleanly.
 */
function createCandyDiskGeometry(): THREE.BufferGeometry {
  const radius = 0.56;
  const halfThick = 0.13;
  const geo = new THREE.CylinderGeometry(radius, radius, halfThick * 2, 36, 1, false);
  // Orient disk so flat swirl faces point along +/-Z and stick enters along -Y
  geo.rotateX(Math.PI / 2);

  // Gently round the outer rim and map planar front/back UVs
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y);
    if (Math.abs(z) > halfThick * 0.5) {
      // Slight pillow dome on front/back faces
      const dome = Math.sqrt(Math.max(0, 1 - (r / (radius * 1.15)) ** 2));
      pos.setZ(i, Math.sign(z) * (halfThick * 0.72 + halfThick * 0.45 * dome));
      uv.setXY(i, x / (radius * 2) + 0.5, y / (radius * 2) + 0.5);
    }
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Draws a crisp colorful spiral swirl candy texture on an offscreen canvas.
 */
function createSwirlTexture(colors: string[]): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;

  const parsed = colors.map((hex) => {
    const c = new THREE.Color(hex);
    return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
  });

  const numBands = parsed.length;
  const twist = 13.5; // Spiral tightness

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - cx) / cx;
      const dy = (py - cy) / cy;
      const r = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);

      // Smooth spiral phase
      const spiral = ((angle / (Math.PI * 2)) * numBands + r * twist * 0.55) % numBands;
      const wrapped = (spiral + numBands * 10) % numBands;
      const idxA = Math.floor(wrapped) % numBands;
      const idxB = (idxA + 1) % numBands;
      const frac = wrapped - Math.floor(wrapped);
      // Soft anti-aliased edge between color stripes
      const blend = frac > 0.88 ? (frac - 0.88) / 0.12 : 0;

      const cA = parsed[idxA];
      const cB = parsed[idxB];

      // Subtle glossy white sheen near center
      const sheen = Math.max(0, 1 - r * 3.8) * 32;

      const offset = (py * size + px) * 4;
      data[offset] = Math.min(255, Math.round(cA[0] + (cB[0] - cA[0]) * blend + sheen));
      data[offset + 1] = Math.min(255, Math.round(cA[1] + (cB[1] - cA[1]) * blend + sheen));
      data[offset + 2] = Math.min(255, Math.round(cA[2] + (cB[2] - cA[2]) * blend + sheen));
      data[offset + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

interface ApplePlacement {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
}

interface LollipopPlacement {
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
  paletteIndex: number;
}

const APPLE_PLACEMENTS: ApplePlacement[] = [
  // Front-right cozy pair near roots and inner gifts
  { pos: [2.45, 0, 3.65], rot: [0.08, 0.4, -0.1], scale: 0.92 },
  { pos: [3.25, 0, 3.25], rot: [-0.06, 2.1, 0.12], scale: 0.78 },
  // Front-left prominent apple near outer gift cluster
  { pos: [-3.85, 0, 6.2], rot: [0.1, 1.3, 0.08], scale: 0.96 },
  { pos: [-2.95, 0, 6.65], rot: [-0.08, 4.2, -0.14], scale: 0.8 },
  // Right outer festive edge
  { pos: [7.65, 0, 5.45], rot: [0.05, 0.9, -0.12], scale: 0.94 },
  // Back-left & back-right for full 360-degree view
  { pos: [-6.1, 0, -4.4], rot: [0.12, 3.1, 0.06], scale: 0.88 },
  { pos: [5.4, 0, -6.2], rot: [-0.07, 5.0, -0.09], scale: 0.9 },
];

const LOLLIPOP_PLACEMENTS: LollipopPlacement[] = [
  // Front-left standing slightly tilted like planted in snow beside gifts
  { pos: [-4.6, 0, 5.35], rot: [0.18, 0.35, -0.22], scale: 1.08, paletteIndex: 0 },
  // Front-right tall rainbow swirl lollipop near front roots & gifts
  { pos: [4.25, 0, 4.65], rot: [-0.14, -0.45, 0.2], scale: 1.12, paletteIndex: 1 },
  // Front-center reclining gracefully on the ground
  { pos: [0.45, 0.24, 6.95], rot: [1.34, 0.55, 0.25], scale: 1.0, paletteIndex: 2 },
  // Right outer gift cluster accent
  { pos: [8.85, 0, 3.85], rot: [0.16, -0.85, 0.26], scale: 1.06, paletteIndex: 0 },
  // Left outer gift cluster accent
  { pos: [-8.4, 0, 2.6], rot: [-0.12, 1.15, -0.24], scale: 1.04, paletteIndex: 1 },
  // Back-left standing tilted
  { pos: [-5.1, 0, -6.1], rot: [0.2, 2.6, 0.18], scale: 1.06, paletteIndex: 2 },
  // Back-right reclining beside gifts
  { pos: [6.5, 0.24, -5.2], rot: [1.36, -1.2, -0.22], scale: 1.02, paletteIndex: 1 },
];

export function GroundTreats() {
  const appleGeo = useMemo(() => createAppleGeometry(), []);
  const appleTex = useMemo(() => createAppleTexture(), []);
  const stemGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.78, 0),
      new THREE.Vector3(0.03, 0.94, 0.02),
      new THREE.Vector3(0.11, 1.08, 0.04),
    ]);
    return new THREE.TubeGeometry(curve, 10, 0.028, 7, false);
  }, []);
  const leafGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.15, 0.12, 0.34, 0.02);
    shape.quadraticCurveTo(0.16, -0.1, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false });
    geo.rotateX(-0.35);
    geo.rotateZ(0.32);
    return geo;
  }, []);

  const candyDiskGeo = useMemo(() => createCandyDiskGeometry(), []);
  const stickGeo = useMemo(() => new THREE.CylinderGeometry(0.042, 0.042, 1.85, 10), []);
  const collarGeo = useMemo(() => new THREE.TorusGeometry(0.085, 0.028, 8, 18), []);

  const swirlTextures = useMemo(
    () => [
      // 0: Classic Festive Peppermint Red & Cream + Gold Accent
      createSwirlTexture(['#e11d48', '#fff8f0', '#f59e0b', '#fff8f0']),
      // 1: Vibrant Rainbow Candy Swirl
      createSwirlTexture(['#ff4d79', '#fffdf7', '#fbbf24', '#38bdf8', '#fffdf7', '#34d399']),
      // 2: Berry, Peach & Lavender Pastel Swirl
      createSwirlTexture(['#f43f5e', '#fff7ed', '#fb923c', '#c084fc', '#fff7ed']),
    ],
    []
  );

  const appleMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        map: appleTex,
        roughness: 0.16,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.25,
      }),
    [appleTex]
  );

  const stemMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#4a2b17', roughness: 0.9 }),
    []
  );

  const leafMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#2e8b43',
        roughness: 0.55,
        metalness: 0.05,
        side: THREE.DoubleSide,
      }),
    []
  );

  const stickMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.45,
        metalness: 0.05,
      }),
    []
  );

  const candyMaterials = useMemo(
    () =>
      swirlTextures.map(
        (tex) =>
          new THREE.MeshPhysicalMaterial({
            map: tex,
            roughness: 0.12,
            metalness: 0.05,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05,
            emissive: '#ffffff',
            emissiveMap: tex,
            emissiveIntensity: 0.18,
            envMapIntensity: 1.35,
          })
      ),
    [swirlTextures]
  );

  const collarColors = ['#f5d07a', '#ff6b8b', '#7dd3fc'];

  useEffect(() => {
    return () => {
      appleGeo.dispose();
      appleTex.dispose();
      stemGeo.dispose();
      leafGeo.dispose();
      candyDiskGeo.dispose();
      stickGeo.dispose();
      collarGeo.dispose();
      swirlTextures.forEach((t) => t.dispose());
      appleMaterial.dispose();
      stemMaterial.dispose();
      leafMaterial.dispose();
      stickMaterial.dispose();
      candyMaterials.forEach((m) => m.dispose());
    };
  }, [
    appleGeo,
    appleTex,
    stemGeo,
    leafGeo,
    candyDiskGeo,
    stickGeo,
    collarGeo,
    swirlTextures,
    appleMaterial,
    stemMaterial,
    leafMaterial,
    stickMaterial,
    candyMaterials,
  ]);

  return (
    <group>
      {/* Glossy Christmas Eve Red Apples */}
      {APPLE_PLACEMENTS.map((apple, idx) => (
        <group
          key={`apple-${idx}`}
          position={apple.pos}
          rotation={apple.rot}
          scale={apple.scale}
        >
          <mesh geometry={appleGeo} material={appleMaterial} castShadow receiveShadow />
          <mesh geometry={stemGeo} material={stemMaterial} />
          <mesh geometry={leafGeo} material={leafMaterial} position={[0.04, 0.95, 0.02]} />
        </group>
      ))}

      {/* Colorful Swirl Disk Lollipops */}
      {LOLLIPOP_PLACEMENTS.map((pop, idx) => (
        <group
          key={`lollipop-${idx}`}
          position={pop.pos}
          rotation={pop.rot}
          scale={pop.scale}
        >
          {/* Paper Stick */}
          <mesh geometry={stickGeo} material={stickMaterial} position={[0, 0.92, 0]} />
          {/* Little Festive Ribbon Collar */}
          <mesh geometry={collarGeo} position={[0, 1.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <meshStandardMaterial
              color={collarColors[pop.paletteIndex]}
              emissive={collarColors[pop.paletteIndex]}
              emissiveIntensity={0.25}
              roughness={0.3}
              metalness={0.6}
            />
          </mesh>
          {/* Glossy Swirl Candy Disk */}
          <mesh
            geometry={candyDiskGeo}
            material={candyMaterials[pop.paletteIndex]}
            position={[0, 2.26, 0]}
            castShadow
            receiveShadow
          />
        </group>
      ))}
    </group>
  );
}
