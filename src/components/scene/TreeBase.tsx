import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { MathUtils } from 'three';
import { TREE_CONFIG, type SceneMode, type ThemeConfig } from '../../config/themes';
import { GroundTreats } from './GroundTreats';

interface TreeBaseProps {
  mode: SceneMode;
  theme: ThemeConfig;
}

interface GiftSpec {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotY: number;
  colorIdx: number;
  hasBow: boolean;
}

interface GroundLightSeed {
  pos: THREE.Vector3;
  baseScale: number;
  speed: number;
  phase: number;
  colorIndex: number;
}

const targetGlowColor = new THREE.Color();
const lightDummy = new THREE.Object3D();
const tempLightColor = new THREE.Color();

const ROOT_ANGLES = [0.22, 1.28, 2.36, 3.34, 4.42, 5.46];

/**
 * Generates a closed, smoothly tapered 3D root/tendril mesh along a spline curve.
 */
function createTaperedRootGeometry(
  points: THREE.Vector3[],
  startRadius: number,
  endRadius: number,
  tubularSegs = 22,
  radialSegs = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const positions: number[] = [];
  const indices: number[] = [];
  const center = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    normal.copy(frames.normals[i]);
    binormal.copy(frames.binormals[i]);

    const baseR = MathUtils.lerp(startRadius, endRadius, Math.pow(t, 0.72));
    // Smooth tip closure at the very end
    const tipPinch = i === tubularSegs ? 0.01 : baseR;

    for (let j = 0; j <= radialSegs; j++) {
      const phi = (j / radialSegs) * Math.PI * 2;
      const organicRipple = 1.0 + 0.08 * Math.sin(t * 14.0 + phi * 3.0);
      const r = tipPinch * organicRipple;

      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);

      vertex.copy(center);
      vertex.addScaledVector(normal, cosPhi * r);
      vertex.addScaledVector(binormal, sinPhi * r);

      // Keep root underside from sinking too deep below floor plane
      if (vertex.y < -0.04) vertex.y = -0.04;

      positions.push(vertex.x, vertex.y, vertex.z);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a sculpted organic trunk with vertical bark furrows and flared root buttresses.
 */
function createSculptedTrunkGeometry(): THREE.BufferGeometry {
  const height = 5.75;
  const geo = new THREE.CylinderGeometry(0.64, 1.12, height, 40, 22, false);
  geo.translate(0, height / 2, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;

    const v = MathUtils.clamp(y / height, 0, 1);
    const theta = Math.atan2(z, x);

    // Flared buttress ridges aligned with the 6 primary roots near the bottom
    const bottomWeight = Math.pow(Math.max(0, 1 - v / 0.42), 1.8);
    let buttress = 0;
    for (let k = 0; k < ROOT_ANGLES.length; k++) {
      let diff = theta - ROOT_ANGLES[k];
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      buttress = Math.max(buttress, Math.exp(-diff * diff * 7.5));
    }

    // Subtle organic bark fluting along the trunk height
    const barkGrooves =
      0.045 * Math.sin(theta * 11.0 + v * 3.0) +
      0.022 * Math.cos(theta * 19.0 - v * 6.0);

    const nextR = r * (1.0 + barkGrooves) + bottomWeight * (0.14 + buttress * 0.46);
    pos.setX(i, Math.cos(theta) * nextR);
    pos.setZ(i, Math.sin(theta) * nextR);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates 6 longer staggered primary roots, each with 2–3 slender branching tendrils
 * anchored directly onto its parent spline for seamless organic growth.
 */
function createRootSystemGeometries(): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];

  ROOT_ANGLES.forEach((baseAngle, idx) => {
    const dir = idx % 2 === 0 ? 1 : -1;
    const reach = 3.95 + (idx % 3) * 0.48;
    const startY = 1.55 + (idx % 2) * 0.34;
    const archY = 0.62 + (idx % 3) * 0.14;

    const p0 = new THREE.Vector3(Math.cos(baseAngle) * 0.62, startY, Math.sin(baseAngle) * 0.62);
    const p1 = new THREE.Vector3(
      Math.cos(baseAngle + dir * 0.06) * 1.48,
      archY,
      Math.sin(baseAngle + dir * 0.06) * 1.48
    );
    const p2 = new THREE.Vector3(
      Math.cos(baseAngle - dir * 0.09) * (reach * 0.56),
      0.26 + (idx % 2) * 0.08,
      Math.sin(baseAngle - dir * 0.09) * (reach * 0.56)
    );
    const p3 = new THREE.Vector3(
      Math.cos(baseAngle + dir * 0.07) * (reach * 0.82),
      0.11,
      Math.sin(baseAngle + dir * 0.07) * (reach * 0.82)
    );
    const p4 = new THREE.Vector3(
      Math.cos(baseAngle + dir * 0.14) * reach,
      0.025,
      Math.sin(baseAngle + dir * 0.14) * reach
    );

    const primaryPoints = [p0, p1, p2, p3, p4];
    const primaryCurve = new THREE.CatmullRomCurve3(primaryPoints);

    // Long sculpted primary root
    geos.push(createTaperedRootGeometry(primaryPoints, 0.36 + (idx % 2) * 0.04, 0.045, 28, 10));

    // 2 to 3 slender branching tendrils sprouting seamlessly along the primary root
    const branchCount = idx % 2 === 0 ? 3 : 2;
    const branchSpecs = [
      { t: 0.34, side: dir, spreadAngle: 0.42, extraLen: 1.35, startR: 0.15, midY: 0.17 },
      { t: 0.6, side: -dir, spreadAngle: 0.38, extraLen: 1.15, startR: 0.11, midY: 0.09 },
      { t: 0.78, side: dir, spreadAngle: 0.34, extraLen: 0.85, startR: 0.08, midY: 0.05 },
    ];

    for (let b = 0; b < branchCount; b++) {
      const spec = branchSpecs[b];
      const startPt = primaryCurve.getPointAt(spec.t);
      const startDist = Math.hypot(startPt.x, startPt.z);
      const startAngle = Math.atan2(startPt.z, startPt.x);
      const outAngle = startAngle + spec.side * spec.spreadAngle;

      const midPt = new THREE.Vector3(
        Math.cos(outAngle) * (startDist + spec.extraLen * 0.55),
        spec.midY,
        Math.sin(outAngle) * (startDist + spec.extraLen * 0.55)
      );
      const endPt = new THREE.Vector3(
        Math.cos(outAngle + spec.side * 0.14) * (startDist + spec.extraLen),
        0.015,
        Math.sin(outAngle + spec.side * 0.14) * (startDist + spec.extraLen)
      );

      geos.push(createTaperedRootGeometry([startPt, midPt, endPt], spec.startR, 0.016, 16, 7));
    }
  });

  return geos;
}

export function TreeBase({ mode, theme }: TreeBaseProps) {
  const giftsRef = useRef<THREE.Group>(null);
  const groundLightsRef = useRef<THREE.InstancedMesh>(null);
  const fillLightARef = useRef<THREE.PointLight>(null);
  const fillLightBRef = useRef<THREE.PointLight>(null);
  const fillLightCRef = useRef<THREE.PointLight>(null);
  const trunkLightRef = useRef<THREE.PointLight>(null);

  const floorY = -TREE_CONFIG.height / 2 - 0.85;

  const unitBoxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const bowLoopGeo = useMemo(() => new THREE.TorusGeometry(0.16, 0.042, 8, 18), []);

  const trunkGeo = useMemo(() => createSculptedTrunkGeometry(), []);
  const rootGeos = useMemo(() => createRootSystemGeometries(), []);

  const barkMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#462b1a',
        roughness: 0.92,
        metalness: 0.04,
      }),
    []
  );

  useEffect(() => {
    return () => {
      unitBoxGeo.dispose();
      bowLoopGeo.dispose();
      trunkGeo.dispose();
      rootGeos.forEach((g) => g.dispose());
      barkMaterial.dispose();
    };
  }, [unitBoxGeo, bowLoopGeo, trunkGeo, rootGeos, barkMaterial]);

  const glowMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color('#d9a441') },
          uTime: { value: 0 },
          uOpacity: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uTime;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;

            // Warm glowing stage floor aura + dual concentric magic rings framing outer gifts
            float centerGlow = exp(-r * r * 2.4) * 0.66;
            float ring1 = exp(-pow((r - 0.56) * 28.0, 2.0)) * 0.64;
            float ring2 = exp(-pow((r - 0.78) * 38.0, 2.0)) * 0.54;
            float shimmer = 0.86 + 0.14 * sin(atan(p.y, p.x) * 8.0 + uTime * 1.4);

            float alpha = (centerGlow + (ring1 + ring2) * shimmer) * (1.0 - smoothstep(0.88, 1.0, r)) * uOpacity;
            gl_FragColor = vec4(uColor * 1.55, alpha);
          }
        `,
      }),
    []
  );

  // Curated gift arrangement: inner under-tree ring + tree-skirt edge + organic outer clusters & stacks
  const gifts = useMemo<GiftSpec[]>(() => {
    const list: GiftSpec[] = [];

    // 1. Inner gifts tucked beneath the lower boughs, leaving breathing room for extended roots (dist: 4.9 - 6.6)
    const innerCount = 8;
    for (let i = 0; i < innerCount; i++) {
      const angle = (i / innerCount) * Math.PI * 2 + (i % 2) * 0.22;
      const dist = 4.9 + (i % 3) * 0.85;
      const width = 1.0 + (i % 3) * 0.25;
      const height = 0.85 + ((i * 2) % 3) * 0.26;
      const depth = 1.0 + ((i + 1) % 3) * 0.25;
      list.push({
        x: Math.cos(angle) * dist,
        y: height / 2,
        z: Math.sin(angle) * dist,
        width,
        height,
        depth,
        rotY: angle + 0.4 * i,
        colorIdx: i,
        hasBow: i % 2 === 0,
      });
    }

    // 2. Tree-skirt edge gifts peeking out around the cone rim (dist: 7.4 - 9.4)
    const skirtCount = 10;
    for (let i = 0; i < skirtCount; i++) {
      const angle = (i / skirtCount) * Math.PI * 2 + 0.28 + ((i * 7) % 5) * 0.06;
      const dist = 7.4 + (i % 3) * 0.95;
      const width = 1.15 + (i % 4) * 0.26;
      const height = 0.85 + ((i * 3) % 4) * 0.26;
      const depth = 1.05 + ((i * 2) % 3) * 0.28;
      list.push({
        x: Math.cos(angle) * dist,
        y: height / 2,
        z: Math.sin(angle) * dist,
        width,
        height,
        depth,
        rotY: angle + 0.55 + (i % 3) * 0.32,
        colorIdx: i + 2,
        hasBow: true,
      });
    }

    // 3. Outer perimeter clusters around the base (dist: 10.4 - 13.0) with stacked mini gifts
    const clusterAngles = [0.25, 1.48, 2.75, 4.05, 5.25];
    clusterAngles.forEach((baseAngle, cIdx) => {
      // Hero box in the outer cluster
      const heroDist = 10.7 + (cIdx % 2) * 1.05;
      const heroW = 1.45 + (cIdx % 3) * 0.28;
      const heroH = 1.15 + ((cIdx + 1) % 3) * 0.25;
      const heroD = 1.35 + (cIdx % 2) * 0.3;
      const hx = Math.cos(baseAngle) * heroDist;
      const hz = Math.sin(baseAngle) * heroDist;

      list.push({
        x: hx,
        y: heroH / 2,
        z: hz,
        width: heroW,
        height: heroH,
        depth: heroD,
        rotY: baseAngle + 0.35 + cIdx * 0.4,
        colorIdx: cIdx,
        hasBow: cIdx % 2 !== 0,
      });

      // Companion box nestled beside the hero box
      const sideAngle = baseAngle + 0.17;
      const sideDist = heroDist + 0.95;
      const sideW = 0.95 + (cIdx % 2) * 0.26;
      const sideH = 0.72 + ((cIdx + 2) % 3) * 0.22;
      const sideD = 0.95 + ((cIdx + 1) % 2) * 0.24;
      list.push({
        x: Math.cos(sideAngle) * sideDist,
        y: sideH / 2,
        z: Math.sin(sideAngle) * sideDist,
        width: sideW,
        height: sideH,
        depth: sideD,
        rotY: sideAngle - 0.5,
        colorIdx: cIdx + 3,
        hasBow: true,
      });

      // Second smaller accent box on the opposite side for uneven organic grouping
      if (cIdx % 2 === 0) {
        const accentAngle = baseAngle - 0.15;
        const accentDist = heroDist + 0.55;
        const accentW = 0.85;
        const accentH = 0.65;
        const accentD = 0.85;
        list.push({
          x: Math.cos(accentAngle) * accentDist,
          y: accentH / 2,
          z: Math.sin(accentAngle) * accentDist,
          width: accentW,
          height: accentH,
          depth: accentD,
          rotY: accentAngle + 0.7,
          colorIdx: cIdx + 1,
          hasBow: true,
        });

        // Stacked mini gift perched right on top of the hero box
        const topW = heroW * 0.56;
        const topH = 0.62;
        const topD = heroD * 0.56;
        list.push({
          x: hx + Math.cos(baseAngle) * 0.06,
          y: heroH + topH / 2 + 0.03,
          z: hz + Math.sin(baseAngle) * 0.06,
          width: topW,
          height: topH,
          depth: topD,
          rotY: baseAngle + 0.95,
          colorIdx: cIdx + 4,
          hasBow: true,
        });
      }
    });

    return list;
  }, []);

  // Fairy lights draped across gift box corners & meandering around the roots and floor
  const groundLights = useMemo<GroundLightSeed[]>(() => {
    const seeds: GroundLightSeed[] = [];

    // 1. Mini fairy lights perched along gift box lid edges & base corners
    gifts.forEach((gift, gIdx) => {
      const cosR = Math.cos(gift.rotY);
      const sinR = Math.sin(gift.rotY);
      const halfW = gift.width * 0.5 + 0.06;
      const halfD = gift.depth * 0.5 + 0.06;
      const topY = gift.y + gift.height * 0.5 + 0.07;

      const corners: [number, number, number][] = [
        [halfW, topY, halfD],
        [-halfW, topY, -halfD],
        [halfW, Math.max(0.1, gift.y - gift.height * 0.5 + 0.1), -halfD],
      ];

      // Put 3 bulbs on larger/outer gifts and 2 bulbs on smaller ones
      const bulbCount = gIdx >= 8 ? 3 : 2;
      for (let c = 0; c < bulbCount; c++) {
        const [lx, ly, lz] = corners[c];
        const wx = gift.x + lx * cosR - lz * sinR;
        const wz = gift.z + lx * sinR + lz * cosR;
        seeds.push({
          pos: new THREE.Vector3(wx, ly, wz),
          baseScale: 0.095 + ((gIdx + c) % 3) * 0.022,
          speed: 1.8 + ((gIdx * 5 + c * 3) % 7) * 0.35,
          phase: (gIdx * 1.3 + c * 2.1) % (Math.PI * 2),
          colorIndex: gIdx + c,
        });
      }
    });

    // 2. Winding ground string lights weaving around the roots & outer gift perimeter
    const innerRingLights = 26;
    for (let i = 0; i < innerRingLights; i++) {
      const angle = (i / innerRingLights) * Math.PI * 2;
      const r = 3.1 + Math.sin(angle * 6) * 0.65;
      const y = 0.09 + (Math.sin(angle * 9) * 0.5 + 0.5) * 0.16;
      seeds.push({
        pos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        baseScale: 0.09 + (i % 3) * 0.02,
        speed: 1.9 + (i % 5) * 0.35,
        phase: i * 0.72,
        colorIndex: i,
      });
    }

    const outerRingLights = 36;
    for (let i = 0; i < outerRingLights; i++) {
      const angle = (i / outerRingLights) * Math.PI * 2 + 0.1;
      const r = 9.8 + Math.sin(angle * 5) * 1.55;
      const y = 0.1 + (Math.cos(angle * 8) * 0.5 + 0.5) * 0.18;
      seeds.push({
        pos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        baseScale: 0.1 + (i % 3) * 0.025,
        speed: 1.7 + (i % 6) * 0.32,
        phase: i * 0.91,
        colorIndex: i + 1,
      });
    }

    return seeds;
  }, [gifts]);

  useEffect(() => {
    if (!groundLightsRef.current) return;
    groundLights.forEach((item, i) => {
      const hex = theme.lights[item.colorIndex % theme.lights.length];
      tempLightColor.set(hex).multiplyScalar(2.6);
      groundLightsRef.current!.setColorAt(i, tempLightColor);
    });
    if (groundLightsRef.current.instanceColor) {
      groundLightsRef.current.instanceColor.needsUpdate = true;
    }
  }, [theme, groundLights]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = state.clock.elapsedTime;
    const isFormed = mode === 'FORMED';

    glowMaterial.uniforms.uTime.value = time;
    glowMaterial.uniforms.uOpacity.value = MathUtils.damp(
      glowMaterial.uniforms.uOpacity.value,
      isFormed ? 1 : 0.18,
      2.6,
      dt
    );
    targetGlowColor.set(theme.baseGlow);
    glowMaterial.uniforms.uColor.value.lerp(targetGlowColor, dt * 4);

    if (giftsRef.current) {
      const s = MathUtils.damp(giftsRef.current.scale.x, isFormed ? 1 : 0.001, 3.2, dt);
      giftsRef.current.scale.setScalar(s);
    }

    // Gently fade low-level ground fill lights in/out with tree state
    const targetFill = isFormed ? 36 : 4;
    const targetTrunkFill = isFormed ? 26 : 3;
    if (fillLightARef.current) {
      fillLightARef.current.intensity = MathUtils.damp(fillLightARef.current.intensity, targetFill, 3, dt);
    }
    if (fillLightBRef.current) {
      fillLightBRef.current.intensity = MathUtils.damp(fillLightBRef.current.intensity, targetFill, 3, dt);
    }
    if (fillLightCRef.current) {
      fillLightCRef.current.intensity = MathUtils.damp(fillLightCRef.current.intensity, targetFill, 3, dt);
    }
    if (trunkLightRef.current) {
      trunkLightRef.current.intensity = MathUtils.damp(trunkLightRef.current.intensity, targetTrunkFill, 3, dt);
    }

    // Animate twinkling gift & ground fairy lights
    if (groundLightsRef.current) {
      for (let i = 0; i < groundLights.length; i++) {
        const item = groundLights[i];
        const twinkle = 0.6 + 0.6 * (0.5 + 0.5 * Math.sin(time * item.speed + item.phase));
        lightDummy.position.copy(item.pos);
        lightDummy.scale.setScalar(item.baseScale * twinkle);
        lightDummy.updateMatrix();
        groundLightsRef.current.setMatrixAt(i, lightDummy.matrix);
      }
      groundLightsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group position={[0, floorY, 0]}>
      {/* Warm Low-Level Ground & Gift Illumination */}
      <pointLight
        ref={trunkLightRef}
        position={[0, 2.4, 2.2]}
        intensity={26}
        distance={22}
        color={theme.keyLights.warm}
      />
      <pointLight
        ref={fillLightARef}
        position={[9.5, 3.2, 6.5]}
        intensity={36}
        distance={26}
        color={theme.keyLights.warm}
      />
      <pointLight
        ref={fillLightBRef}
        position={[-9.5, 3.2, 6.5]}
        intensity={36}
        distance={26}
        color={theme.keyLights.rim}
      />
      <pointLight
        ref={fillLightCRef}
        position={[0, 3.2, -10.5]}
        intensity={36}
        distance={26}
        color={theme.keyLights.fill}
      />

      {/* Luminous Concentric Stage Aura */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={glowMaterial}>
        <planeGeometry args={[36, 36]} />
      </mesh>

      {/* Sculpted Tree Trunk, Gnarled Primary Roots, Gifts & Ground Fairy Lights */}
      <group ref={giftsRef}>
        <mesh geometry={trunkGeo} material={barkMaterial} castShadow receiveShadow />
        {rootGeos.map((geo, idx) => (
          <mesh key={`root-${idx}`} geometry={geo} material={barkMaterial} castShadow receiveShadow />
        ))}

        {/* Twinkling Fairy Lights on Gift Boxes & Ground */}
        <instancedMesh
          ref={groundLightsRef}
          args={[undefined, undefined, groundLights.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[1, 10, 10]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>

        {/* Red Apples & Colorful Swirl Lollipops */}
        <GroundTreats />

        {/* Wrapped Gift Boxes with Lid, Satin Ribbons & Bow */}
        {gifts.map((gift, idx) => {
          const boxColor = theme.ornaments[gift.colorIdx % theme.ornaments.length];
          const ribbonColor =
            idx % 3 === 0 ? theme.star.color : theme.ribbon.primary;
          const lidHeight = Math.min(0.16, gift.height * 0.22);

          return (
            <group
              key={idx}
              position={[gift.x, gift.y, gift.z]}
              rotation={[0, gift.rotY, 0]}
            >
              {/* Main Box Body */}
              <mesh geometry={unitBoxGeo} scale={[gift.width, gift.height, gift.depth]}>
                <meshPhysicalMaterial
                  color={boxColor}
                  roughness={0.32}
                  metalness={0.38}
                  clearcoat={0.55}
                />
              </mesh>

              {/* Slightly Overhanging Gift Lid */}
              <mesh
                geometry={unitBoxGeo}
                position={[0, gift.height / 2 - lidHeight / 2 + 0.02, 0]}
                scale={[gift.width + 0.07, lidHeight, gift.depth + 0.07]}
              >
                <meshPhysicalMaterial
                  color={boxColor}
                  roughness={0.28}
                  metalness={0.42}
                  clearcoat={0.65}
                />
              </mesh>

              {/* Crossed Satin Ribbon X */}
              <mesh
                geometry={unitBoxGeo}
                scale={[gift.width + 0.09, gift.height + 0.05, Math.min(gift.depth * 0.16, 0.22)]}
              >
                <meshStandardMaterial
                  color={ribbonColor}
                  emissive={ribbonColor}
                  emissiveIntensity={0.24}
                  roughness={0.22}
                  metalness={0.82}
                />
              </mesh>

              {/* Crossed Satin Ribbon Z */}
              <mesh
                geometry={unitBoxGeo}
                scale={[Math.min(gift.width * 0.16, 0.22), gift.height + 0.05, gift.depth + 0.09]}
              >
                <meshStandardMaterial
                  color={ribbonColor}
                  emissive={ribbonColor}
                  emissiveIntensity={0.24}
                  roughness={0.22}
                  metalness={0.82}
                />
              </mesh>

              {/* Top Ribbon Bow */}
              {gift.hasBow && (
                <group position={[0, gift.height / 2 + 0.09, 0]}>
                  <mesh
                    geometry={bowLoopGeo}
                    position={[-0.12, 0, 0]}
                    rotation={[0.35, 0.45, 0.35]}
                  >
                    <meshStandardMaterial
                      color={ribbonColor}
                      emissive={ribbonColor}
                      emissiveIntensity={0.3}
                      roughness={0.2}
                      metalness={0.85}
                    />
                  </mesh>
                  <mesh
                    geometry={bowLoopGeo}
                    position={[0.12, 0, 0]}
                    rotation={[0.35, -0.45, -0.35]}
                  >
                    <meshStandardMaterial
                      color={ribbonColor}
                      emissive={ribbonColor}
                      emissiveIntensity={0.3}
                      roughness={0.2}
                      metalness={0.85}
                    />
                  </mesh>
                </group>
              )}
            </group>
          );
        })}
      </group>
    </group>
  );
}
