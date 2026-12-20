import { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createDockPlanetTextures,
  createGlowSpriteTexture,
  createHubPlanetTextures,
  createMilkyWaySkyTexture,
  createRoutePlanetTextures,
} from '@/components/solar3d/proceduralTextures';
import { cn } from '@/lib/utils';

export type TrueSolarSimStage =
  | 'idle'
  | 'ignition'
  | 'shockwave'
  | 'warp'
  | 'settle';

export interface TrueSolarPlanetMetric {
  id: 'routes' | 'hubs' | 'docks';
  title: string;
  chip: string;
  detailLine: string;
  deltaText: string;
  accentHex: string;
  tone: 'cyan' | 'violet' | 'emerald' | 'amber' | 'red';
  onClick: () => void;
}

interface TrueSolar3DViewportProps {
  planets: [TrueSolarPlanetMetric, TrueSolarPlanetMetric, TrueSolarPlanetMetric];
  openHubsRatio: number; // 0..1 controlling moon visibility on Hub Lattice planet
  orbiting: boolean;
  simStage: TrueSolarSimStage;
  simNonce: number;
  resetCamNonce: number;
  solveMs: number | null;
  onSimulate: () => void;
  onUserInteract?: () => void;
}

const ORBIT_DEFS = [
  // Planet 1: Route Planner (inner, fastest, 6° tilt)
  {
    id: 'routes' as const,
    rx: 8.6,
    rz: 7.4,
    tiltX: (6 * Math.PI) / 180,
    tiltZ: (4 * Math.PI) / 180,
    speed: 0.32,
    startAngle: 2.35,
    radius: 1.05,
    color: '#38BDF8',
  },
  // Planet 2: Hub Lattice (middle, 15° tilt, Saturn-inspired ringed world)
  {
    id: 'hubs' as const,
    rx: 13.8,
    rz: 11.9,
    tiltX: (15 * Math.PI) / 180,
    tiltZ: (-6 * Math.PI) / 180,
    speed: 0.21,
    startAngle: -0.45,
    radius: 1.38,
    color: '#A78BFA',
  },
  // Planet 3: Dock Schedule (outer, -9° tilt, emerald-teal terrestrial world)
  {
    id: 'docks' as const,
    rx: 19.2,
    rz: 16.4,
    tiltX: (-9 * Math.PI) / 180,
    tiltZ: (5 * Math.PI) / 180,
    speed: 0.145,
    startAngle: 0.85,
    radius: 1.18,
    color: '#10B981',
  },
];

function createAtmosphereMaterial(colorHex: string, power = 3.2, intensity = 0.85) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPower: { value: power },
      uIntensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float rim = pow(clamp(1.0 - max(dot(vNormal, viewDir), 0.0), 0.0, 1.0), uPower);
        gl_FragColor = vec4(uColor * uIntensity, rim * 0.9);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: false,
  });
}

function createSunPlasmaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      // Lightweight fast procedural solar granulation (driver-safe)
      float gran(vec3 p, float t) {
        float a = sin(p.x * 2.8 + t * 0.9) * cos(p.y * 2.6 - t * 0.7) * sin(p.z * 2.4 + t * 0.8);
        float b = sin(p.x * 6.2 - t * 1.4 + p.y * 4.1) * cos(p.z * 5.8 + t * 1.1);
        float c = sin(p.y * 10.5 + t * 2.1 + p.z * 8.4) * 0.35;
        return 0.5 + 0.32 * a + 0.14 * b + 0.08 * c;
      }

      void main() {
        vec3 n = normalize(vPos);
        float g = gran(n * 1.8, uTime);
        float fresnel = pow(clamp(1.0 - max(dot(vNormal, vViewDir), 0.0), 0.0, 1.0), 2.3);

        vec3 coreWhite = vec3(1.0, 0.97, 0.86);
        vec3 solarGold = vec3(1.0, 0.74, 0.22);
        vec3 flareOrange = vec3(0.95, 0.38, 0.06);
        vec3 quantumCyan = vec3(0.22, 0.85, 1.0);

        vec3 col = mix(flareOrange, solarGold, smoothstep(0.22, 0.65, g));
        col = mix(col, coreWhite, smoothstep(0.62, 0.92, g));

        // Ultra-thin electric-cyan quantum meridian filaments
        float latLine = smoothstep(0.985, 0.999, abs(sin(n.y * 16.0)));
        float lonLine = smoothstep(0.985, 0.999, abs(sin(atan(n.z, n.x) * 6.0 + uTime * 0.22)));
        float filament = max(latLine, lonLine) * 0.28;
        col = mix(col, quantumCyan, filament);

        // Soft glowing rim boost
        col += mix(solarGold, quantumCyan, 0.35) * fresnel * 0.55;
        col *= uIntensity;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function getOrbitPoint(theta: number, def: (typeof ORBIT_DEFS)[number], target: THREE.Vector3) {
  const x = def.rx * Math.cos(theta);
  const z = def.rz * Math.sin(theta);
  target.set(x, 0, z);
  target.applyAxisAngle(new THREE.Vector3(1, 0, 0), def.tiltX);
  target.applyAxisAngle(new THREE.Vector3(0, 0, 1), def.tiltZ);
  return target;
}

const CHIP_CLASSES: Record<TrueSolarPlanetMetric['tone'], string> = {
  cyan: 'border-sky-400/50 bg-[#040A1E]/88 text-sky-200',
  violet: 'border-violet-400/50 bg-[#040A1E]/88 text-violet-200',
  emerald: 'border-emerald-400/50 bg-[#040A1E]/88 text-emerald-200',
  amber: 'border-amber-400/55 bg-[#040A1E]/90 text-amber-200',
  red: 'border-red-400/65 bg-[#040A1E]/92 text-red-200 animate-pulse',
};

export const TrueSolar3DViewport = memo(function TrueSolar3DViewport({
  planets,
  openHubsRatio,
  orbiting,
  simStage,
  simNonce,
  resetCamNonce,
  solveMs,
  onSimulate,
  onUserInteract,
}: TrueSolar3DViewportProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const sunLabelRef = useRef<HTMLDivElement | null>(null);

  const [hoveredId, setHoveredId] = useState<'sun' | 'routes' | 'hubs' | 'docks' | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const orbitingRef = useRef(orbiting);
  orbitingRef.current = orbiting;
  const simStageRef = useRef(simStage);
  simStageRef.current = simStage;
  const hoveredRef = useRef(hoveredId);
  hoveredRef.current = hoveredId;
  const openHubsRatioRef = useRef(openHubsRatio);
  openHubsRatioRef.current = openHubsRatio;
  const planetsRef = useRef(planets);
  planetsRef.current = planets;
  const onSimulateRef = useRef(onSimulate);
  onSimulateRef.current = onSimulate;
  const onUserInteractRef = useRef(onUserInteract);
  onUserInteractRef.current = onUserInteract;

  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; active: boolean }>({
    pos: new THREE.Vector3(0, 14.5, 34),
    target: new THREE.Vector3(0, 0, 0),
    active: false,
  });

  const sparkTriggerRef = useRef(0);
  const shockTriggerRef = useRef(0);

  // Trigger camera dolly / shockwave / sparks when simStage changes
  useEffect(() => {
    if (simStage === 'ignition') {
      const aspect = (hostRef.current?.clientWidth || 1200) / Math.max(1, hostRef.current?.clientHeight || 700);
      const baseZ = aspect < 0.85 ? 42 : 26.5;
      camGoalRef.current = {
        pos: new THREE.Vector3(3.5, 11.2, baseZ),
        target: new THREE.Vector3(0, 0, 0),
        active: true,
      };
    } else if (simStage === 'shockwave') {
      sparkTriggerRef.current += 1;
      shockTriggerRef.current += 1;
    } else if (simStage === 'settle') {
      const aspect = (hostRef.current?.clientWidth || 1200) / Math.max(1, hostRef.current?.clientHeight || 700);
      const dist = aspect < 0.85 ? 50 : aspect < 1.15 ? 40 : 34;
      camGoalRef.current = {
        pos: new THREE.Vector3(0, dist * 0.44, dist),
        target: new THREE.Vector3(0, 0, 0),
        active: true,
      };
    }
  }, [simStage, simNonce]);

  useEffect(() => {
    if (resetCamNonce === 0) return;
    const aspect = (hostRef.current?.clientWidth || 1200) / Math.max(1, hostRef.current?.clientHeight || 700);
    const dist = aspect < 0.85 ? 50 : aspect < 1.15 ? 40 : 34;
    camGoalRef.current = {
      pos: new THREE.Vector3(0, dist * 0.44, dist),
      target: new THREE.Vector3(0, 0, 0),
      active: true,
    };
  }, [resetCamNonce]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const aspect = width / height;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#01030A');

    const initDist = aspect < 0.85 ? 50 : aspect < 1.15 ? 40 : 34;
    const camera = new THREE.PerspectiveCamera(42, aspect, 0.2, 260);
    camera.position.set(0, initDist * 0.44, initDist);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.minDistance = 11;
    controls.maxDistance = 68;
    controls.target.set(0, 0, 0);

    let userHasDragged = false;
    controls.addEventListener('start', () => {
      userHasDragged = true;
      camGoalRef.current.active = false;
      onUserInteractRef.current?.();
    });

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. Milky Way Sky Dome
    const skyTex = createMilkyWaySkyTexture();
    const skyGeo = new THREE.SphereGeometry(125, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide });
    scene.add(new THREE.Mesh(skyGeo, skyMat));
    disposables.push(skyTex, skyGeo, skyMat);

    // 2. 3D Starfield (2,200 twinkling stars with color temperatures)
    const starCount = 2200;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const tempPalette = [
      new THREE.Color('#FFFFFF'),
      new THREE.Color('#CFE4FF'),
      new THREE.Color('#FDE6C4'),
      new THREE.Color('#A5C8FF'),
    ];
    for (let i = 0; i < starCount; i += 1) {
      const r = 46 + Math.random() * 68;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = tempPalette[i % tempPalette.length];
      const bright = 0.65 + Math.random() * 0.35;
      starCol[i * 3] = c.r * bright;
      starCol[i * 3 + 1] = c.g * bright;
      starCol[i * 3 + 2] = c.b * bright;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const starsPoints = new THREE.Points(starGeo, starMat);
    scene.add(starsPoints);
    disposables.push(starGeo, starMat);

    // 3. Distant Outer Asteroid / Data Belt (InstancedMesh)
    const beltCount = 220;
    const beltGeo = new THREE.IcosahedronGeometry(0.11, 0);
    const beltMat = new THREE.MeshStandardMaterial({
      color: '#64748B',
      roughness: 0.85,
      metalness: 0.35,
    });
    const beltInst = new THREE.InstancedMesh(beltGeo, beltMat, beltCount);
    const beltDummy = new THREE.Object3D();
    for (let i = 0; i < beltCount; i += 1) {
      const a = (i / beltCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const rad = 22.8 + Math.random() * 4.2;
      const y = (Math.random() - 0.5) * 1.9;
      beltDummy.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
      beltDummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const s = 0.5 + Math.random() * 1.3;
      beltDummy.scale.set(s, s * 0.75, s);
      beltDummy.updateMatrix();
      beltInst.setMatrixAt(i, beltDummy.matrix);
    }
    beltInst.instanceMatrix.needsUpdate = true;
    scene.add(beltInst);
    disposables.push(beltGeo, beltMat);

    // 4. Real Sun Light + Dim Cool-Blue Night Fill
    const sunLight = new THREE.PointLight('#FFE2B0', 58, 0, 0.92);
    sunLight.position.set(0, 0, 0);
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight('#5C8FD6', '#0A1428', 0.52);
    scene.add(hemiLight);

    // 5. Photorealistic Central NEXUS Sun
    const sunGeo = new THREE.SphereGeometry(2.65, 48, 36);
    const sunMat = createSunPlasmaMaterial();
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.userData = { targetId: 'sun' };
    scene.add(sunMesh);
    disposables.push(sunGeo, sunMat);

    const sunAtmoGeo = new THREE.SphereGeometry(3.05, 36, 28);
    const sunAtmoMat = createAtmosphereMaterial('#FBBF24', 2.6, 1.05);
    const sunAtmo = new THREE.Mesh(sunAtmoGeo, sunAtmoMat);
    scene.add(sunAtmo);
    disposables.push(sunAtmoGeo, sunAtmoMat);

    const coronaTex = createGlowSpriteTexture(
      'rgba(255, 244, 210, 0.78)',
      'rgba(245, 158, 11, 0.28)'
    );
    const coronaMat = new THREE.SpriteMaterial({
      map: coronaTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coronaSprite = new THREE.Sprite(coronaMat);
    coronaSprite.scale.set(13.5, 13.5, 1);
    scene.add(coronaSprite);
    disposables.push(coronaTex, coronaMat);

    const cyanRimTex = createGlowSpriteTexture(
      'rgba(56, 189, 248, 0.14)',
      'rgba(56, 189, 248, 0.06)'
    );
    const cyanRimMat = new THREE.SpriteMaterial({
      map: cyanRimTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cyanRimSprite = new THREE.Sprite(cyanRimMat);
    cyanRimSprite.scale.set(16.5, 16.5, 1);
    scene.add(cyanRimSprite);
    disposables.push(cyanRimTex, cyanRimMat);

    // 6. Inclined Orbital Track Rings
    const orbitLineMats: THREE.LineBasicMaterial[] = [];
    const scratchPt = new THREE.Vector3();
    ORBIT_DEFS.forEach((def) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 128; i += 1) {
        const t = (i / 128) * Math.PI * 2;
        pts.push(getOrbitPoint(t, def, new THREE.Vector3()));
      }
      const og = new THREE.BufferGeometry().setFromPoints(pts);
      const om = new THREE.LineBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.28,
      });
      scene.add(new THREE.Line(og, om));
      orbitLineMats.push(om);
      disposables.push(og, om);
    });

    // 7. Three Realistic PBR Orbiting Planets
    const pickables: THREE.Object3D[] = [sunMesh];
    const planetGroups: THREE.Group[] = [];
    const planetMeshes: THREE.Mesh[] = [];
    const reticleMats: THREE.MeshBasicMaterial[] = [];
    const hubMoons: THREE.Mesh[] = [];
    let routeCloudMesh: THREE.Mesh | null = null;
    let routeSatGroup: THREE.Group | null = null;
    let dockStationGroup: THREE.Group | null = null;

    ORBIT_DEFS.forEach((def, idx) => {
      const grp = new THREE.Group();
      const reticleGeo = new THREE.RingGeometry(def.radius * 1.48, def.radius * 1.58, 40);
      const reticleMat = new THREE.MeshBasicMaterial({
        color: def.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const reticle = new THREE.Mesh(reticleGeo, reticleMat);
      reticle.rotation.x = Math.PI / 2;
      grp.add(reticle);
      reticleMats.push(reticleMat);
      disposables.push(reticleGeo, reticleMat);

      if (def.id === 'routes') {
        const tex = createRoutePlanetTextures();
        const geo = new THREE.SphereGeometry(def.radius, 42, 32);
        const mat = new THREE.MeshStandardMaterial({
          map: tex.map,
          bumpMap: tex.bumpMap,
          bumpScale: 0.05,
          roughnessMap: tex.roughnessMap,
          roughness: 0.72,
          metalness: 0.08,
          emissive: new THREE.Color('#38BDF8'),
          emissiveMap: tex.emissiveMap,
          emissiveIntensity: 0.45,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.z = 0.28;
        mesh.userData = { targetId: 'routes' };
        grp.add(mesh);
        planetMeshes.push(mesh);
        pickables.push(mesh);

        // Separate rotating cloud layer
        const clGeo = new THREE.SphereGeometry(def.radius * 1.03, 36, 28);
        const clMat = new THREE.MeshStandardMaterial({
          map: tex.cloudMap,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          roughness: 0.9,
        });
        routeCloudMesh = new THREE.Mesh(clGeo, clMat);
        grp.add(routeCloudMesh);

        // Blue Rayleigh Fresnel atmosphere
        const atGeo = new THREE.SphereGeometry(def.radius * 1.12, 32, 24);
        const atMat = createAtmosphereMaterial('#38BDF8', 3.4, 0.95);
        grp.add(new THREE.Mesh(atGeo, atMat));

        // Orbiting 3D satellite beacon
        routeSatGroup = new THREE.Group();
        const satGeo = new THREE.BoxGeometry(0.14, 0.1, 0.28);
        const satMat = new THREE.MeshBasicMaterial({ color: '#67E8F9' });
        const sat = new THREE.Mesh(satGeo, satMat);
        sat.position.set(def.radius * 1.48, 0.18, 0);
        routeSatGroup.add(sat);
        grp.add(routeSatGroup);

        disposables.push(
          tex.map,
          tex.bumpMap,
          tex.roughnessMap,
          tex.emissiveMap!,
          tex.cloudMap!,
          geo,
          mat,
          clGeo,
          clMat,
          atGeo,
          atMat,
          satGeo,
          satMat
        );
      } else if (def.id === 'hubs') {
        const tex = createHubPlanetTextures();
        const geo = new THREE.SphereGeometry(def.radius, 42, 32);
        const mat = new THREE.MeshStandardMaterial({
          map: tex.map,
          bumpMap: tex.bumpMap,
          bumpScale: 0.03,
          roughnessMap: tex.roughnessMap,
          roughness: 0.68,
          metalness: 0.12,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.z = 0.36;
        mesh.userData = { targetId: 'hubs' };
        grp.add(mesh);
        planetMeshes.push(mesh);
        pickables.push(mesh);

        // Iconic Saturn-style tilted multi-band RingGeometry
        const ringGeo = new THREE.RingGeometry(def.radius * 1.38, def.radius * 2.38, 64);
        // Remap UV radially so striped ring texture wraps concentrically
        const posAttr = ringGeo.attributes.position;
        const uvAttr = ringGeo.attributes.uv;
        for (let k = 0; k < posAttr.count; k += 1) {
          const x = posAttr.getX(k);
          const y = posAttr.getY(k);
          const r = Math.hypot(x, y);
          const u = (r - def.radius * 1.38) / (def.radius * 1.0);
          uvAttr.setXY(k, u, 0.5);
        }
        const ringMat = new THREE.MeshStandardMaterial({
          map: tex.ringMap,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.86,
          roughness: 0.55,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2 - 0.34;
        ringMesh.rotation.y = 0.25;
        grp.add(ringMesh);

        // Atmospheric rim halo
        const atGeo = new THREE.SphereGeometry(def.radius * 1.1, 32, 24);
        const atMat = createAtmosphereMaterial('#A78BFA', 3.3, 0.8);
        grp.add(new THREE.Mesh(atGeo, atMat));

        // 3 small orbiting 3D moon spheres (representing active/open hubs)
        const moonGeo = new THREE.SphereGeometry(0.18, 16, 12);
        const moonMat = new THREE.MeshStandardMaterial({
          color: '#CBD5E1',
          emissive: '#38BDF8',
          emissiveIntensity: 0.18,
          roughness: 0.8,
        });
        for (let m = 0; m < 3; m += 1) {
          const moon = new THREE.Mesh(moonGeo, moonMat);
          grp.add(moon);
          hubMoons.push(moon);
        }

        disposables.push(
          tex.map,
          tex.bumpMap,
          tex.roughnessMap,
          tex.ringMap!,
          geo,
          mat,
          ringGeo,
          ringMat,
          atGeo,
          atMat,
          moonGeo,
          moonMat
        );
      } else {
        // Planet 3: Dock Schedule — Emerald/Teal terrestrial with warm amber dock-hub lights
        const tex = createDockPlanetTextures();
        const geo = new THREE.SphereGeometry(def.radius, 42, 32);
        const mat = new THREE.MeshStandardMaterial({
          map: tex.map,
          bumpMap: tex.bumpMap,
          bumpScale: 0.06,
          roughnessMap: tex.roughnessMap,
          roughness: 0.72,
          metalness: 0.1,
          emissive: new THREE.Color('#F59E0B'),
          emissiveMap: tex.emissiveMap,
          emissiveIntensity: 0.65,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.z = -0.22;
        mesh.userData = { targetId: 'docks' };
        grp.add(mesh);
        planetMeshes.push(mesh);
        pickables.push(mesh);

        const atGeo = new THREE.SphereGeometry(def.radius * 1.11, 32, 24);
        const atMat = createAtmosphereMaterial('#10B981', 3.4, 0.82);
        grp.add(new THREE.Mesh(atGeo, atMat));

        // Small orbiting 3D station ring node
        dockStationGroup = new THREE.Group();
        const stGeo = new THREE.TorusGeometry(0.18, 0.045, 8, 18);
        const stMat = new THREE.MeshBasicMaterial({ color: '#FBBF24' });
        const st = new THREE.Mesh(stGeo, stMat);
        st.position.set(def.radius * 1.56, 0.25, 0);
        dockStationGroup.add(st);
        grp.add(dockStationGroup);

        disposables.push(
          tex.map,
          tex.bumpMap,
          tex.roughnessMap,
          tex.emissiveMap!,
          geo,
          mat,
          atGeo,
          atMat,
          stGeo,
          stMat
        );
      }

      // Initialize position cleanly
      getOrbitPoint(ORBIT_DEFS[idx].startAngle, def, scratchPt);
      grp.position.copy(scratchPt);
      scene.add(grp);
      planetGroups.push(grp);
    });

    // 8. Stage 2 Shockwave Rings, Stage 2 Energy Beams, Stage 3 Comet Ribbons & Sparks
    const shockRings = ['#FBBF24', '#38BDF8', '#A78BFA'].map((col) => {
      const geo = new THREE.RingGeometry(2.6, 2.95, 64);
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2 - 0.16;
      mesh.visible = false;
      scene.add(mesh);
      disposables.push(geo, mat);
      return { mesh, mat, age: 99 };
    });

    const beamLines = ORBIT_DEFS.map((def) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      disposables.push(geo, mat);
      return { line, geo, mat };
    });

    const trailBuffers: THREE.Vector3[][] = [[], [], []];
    const trailLines = ORBIT_DEFS.map((def) => {
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.LineBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      disposables.push(geo, mat);
      return { line, geo, mat };
    });

    const sparkCount = 90;
    const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.9,
    });
    const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    sparkInst.visible = false;
    const sparkData = Array.from({ length: sparkCount }, (_, i) => ({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      color: new THREE.Color(['#FDE68A', '#38BDF8', '#A78BFA', '#10B981'][i % 4]),
    }));
    sparkData.forEach((s, i) => sparkInst.setColorAt(i, s.color));
    if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
    scene.add(sparkInst);
    disposables.push(sparkGeo, sparkMat);

    // Raycast Hover & Click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const pickTarget = (ev: PointerEvent): 'sun' | 'routes' | 'hubs' | 'docks' | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        return hits[0].object.userData?.targetId ?? null;
      }
      return null;
    };

    const onMove = (ev: PointerEvent) => {
      const hit = pickTarget(ev);
      if (hit !== hoveredRef.current) {
        hoveredRef.current = hit;
        setHoveredId(hit);
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      }
    };
    const onDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
    };
    const onUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
      const hit = pickTarget(ev);
      if (hit === 'sun') {
        onSimulateRef.current();
      } else if (hit === 'routes') {
        planetsRef.current[0].onClick();
      } else if (hit === 'hubs') {
        planetsRef.current[1].onClick();
      } else if (hit === 'docks') {
        planetsRef.current[2].onClick();
      }
    };

    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let tabHidden = document.hidden;
    const onVis = () => {
      tabHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVis);

    // Animation loop
    const angles = ORBIT_DEFS.map((d) => d.startAngle);
    const proj = new THREE.Vector3();
    let seenSparkTrigger = 0;
    let seenShockTrigger = 0;
    let raf = 0;
    let tSec = 0;
    let lastMs = performance.now();

    const animate = (nowMs: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      if (tabHidden) return;

      const stage = simStageRef.current;
      tSec += dt;

      // Subtle Sun plasma animation & ignition flare
      sunMat.uniforms.uTime.value = tSec * (stage === 'ignition' || stage === 'shockwave' ? 2.8 : 1.0);
      const targetSunInt =
        stage === 'ignition' || stage === 'shockwave'
          ? 1.48
          : hoveredRef.current === 'sun'
            ? 1.18
            : 1.0;
      sunMat.uniforms.uIntensity.value +=
        (targetSunInt - sunMat.uniforms.uIntensity.value) * Math.min(1, dt * 6);
      const cScale =
        stage === 'ignition' || stage === 'shockwave'
          ? 16.5 + Math.sin(tSec * 8) * 1.1
          : 13.5 + Math.sin(tSec * 2.2) * 0.45;
      coronaSprite.scale.set(cScale, cScale, 1);

      // Gentle idle sway (cancels immediately on user drag)
      if (!userHasDragged && !prefersReducedMotion && !camGoalRef.current.active && stage === 'idle') {
        camera.position.x = Math.sin(tSec * 0.14) * 1.8;
      }

      // Smooth camera glide / dolly
      if (camGoalRef.current.active) {
        camera.position.lerp(camGoalRef.current.pos, Math.min(1, dt * 3.8));
        controls.target.lerp(camGoalRef.current.target, Math.min(1, dt * 3.8));
        if (camera.position.distanceTo(camGoalRef.current.pos) < 0.2) {
          camGoalRef.current.active = false;
        }
      }
      controls.update();

      // Drift distant asteroid belt & starfield softly
      if (!prefersReducedMotion) {
        beltInst.rotation.y += dt * (stage === 'warp' ? 0.14 : 0.025);
        starsPoints.rotation.y += dt * 0.004;
      }

      // Trigger Stage 2 shockwaves
      if (shockTriggerRef.current !== seenShockTrigger) {
        seenShockTrigger = shockTriggerRef.current;
        shockRings.forEach((sr, i) => {
          sr.age = -i * 0.16;
          sr.mesh.visible = true;
        });
      }
      shockRings.forEach((sr) => {
        if (!sr.mesh.visible) return;
        sr.age += dt;
        if (sr.age < 0) return;
        if (sr.age > 1.15) {
          sr.mesh.visible = false;
          sr.mat.opacity = 0;
          return;
        }
        const s = 1 + sr.age * 8.2;
        sr.mesh.scale.set(s, s, 1);
        sr.mat.opacity = (1 - sr.age / 1.15) * 0.72;
      });

      // Trigger Stage 2 cosmic spark burst
      if (sparkTriggerRef.current !== seenSparkTrigger) {
        seenSparkTrigger = sparkTriggerRef.current;
        sparkInst.visible = true;
        sparkData.forEach((sp) => {
          sp.pos.set(0, 0, 0);
          const theta = Math.random() * Math.PI * 2;
          const phi = (Math.random() - 0.5) * 0.85;
          const spd = 8 + Math.random() * 14;
          sp.vel.set(
            Math.cos(theta) * Math.cos(phi) * spd,
            Math.sin(phi) * spd * 0.5,
            Math.sin(theta) * Math.cos(phi) * spd
          );
          sp.life = 1.0;
        });
      }
      if (sparkInst.visible) {
        let alive = 0;
        sparkData.forEach((sp, i) => {
          if (sp.life > 0) {
            sp.pos.addScaledVector(sp.vel, dt);
            sp.vel.multiplyScalar(0.95);
            sp.life -= dt * 0.9;
            alive += 1;
            beltDummy.position.copy(sp.pos);
            const sc = Math.max(0.01, sp.life);
            beltDummy.scale.set(sc, sc, sc);
          } else {
            beltDummy.scale.set(0, 0, 0);
          }
          beltDummy.updateMatrix();
          sparkInst.setMatrixAt(i, beltDummy.matrix);
        });
        sparkInst.instanceMatrix.needsUpdate = true;
        if (alive === 0) sparkInst.visible = false;
      }

      // Orbit planets + update PBR rotations, moons, satellites, beams & trails
      const warpMul =
        stage === 'warp' ? 4.8 : stage === 'shockwave' ? 2.1 : stage === 'ignition' ? 1.5 : 1.0;

      ORBIT_DEFS.forEach((def, idx) => {
        const isHov = hoveredRef.current === def.id;
        const slowFactor = isHov ? 0.14 : 1.0;
        if (!prefersReducedMotion && (orbitingRef.current || stage !== 'idle')) {
          angles[idx] += def.speed * dt * warpMul * slowFactor;
        }

        const pGrp = planetGroups[idx];
        getOrbitPoint(angles[idx], def, pGrp.position);

        // Axial rotation
        if (!prefersReducedMotion) {
          planetMeshes[idx].rotation.y += dt * (idx === 1 ? 0.18 : 0.28);
        }

        // Orbit ring & hover reticle brightness
        orbitLineMats[idx].opacity =
          isHov || stage === 'ignition' || stage === 'shockwave' || stage === 'warp'
            ? 0.72
            : 0.28;
        reticleMats[idx].opacity = isHov ? 0.85 : 0;

        // Energy beam arcs from Sun (Stage 2)
        const bm = beamLines[idx];
        if (stage === 'shockwave' || stage === 'warp') {
          const mid = pGrp.position.clone().multiplyScalar(0.5);
          mid.y += Math.sin(tSec * 6 + idx) * 1.4;
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(0, 0, 0),
            mid,
            pGrp.position.clone()
          );
          bm.geo.setFromPoints(curve.getPoints(18));
          bm.mat.opacity = stage === 'shockwave' ? 0.82 : 0.45;
        } else {
          bm.mat.opacity = 0;
        }

        // Comet ribbon trails (Stage 3)
        const tb = trailBuffers[idx];
        if (stage === 'warp') {
          tb.push(pGrp.position.clone());
          if (tb.length > 20) tb.shift();
          trailLines[idx].geo.setFromPoints(tb);
          trailLines[idx].mat.opacity = 0.78;
        } else {
          if (tb.length > 0) {
            tb.shift();
            trailLines[idx].geo.setFromPoints(tb);
            trailLines[idx].mat.opacity = 0.35;
          } else {
            trailLines[idx].mat.opacity = 0;
          }
        }
      });

      if (routeCloudMesh && !prefersReducedMotion) routeCloudMesh.rotation.y += dt * 0.34;
      if (routeSatGroup && !prefersReducedMotion) routeSatGroup.rotation.y += dt * 1.45;
      if (dockStationGroup && !prefersReducedMotion) dockStationGroup.rotation.y -= dt * 0.95;

      // Orbit active hub moons around Hub Lattice planet
      const activeMoonCount = Math.max(1, Math.round(openHubsRatioRef.current * 3));
      hubMoons.forEach((m, mi) => {
        m.visible = mi < activeMoonCount;
        const a = tSec * (0.9 + mi * 0.35) + mi * 2.1;
        m.position.set(
          Math.cos(a) * (2.6 + mi * 0.42),
          Math.sin(a * 0.7) * 0.55,
          Math.sin(a) * (2.6 + mi * 0.42)
        );
      });

      renderer.render(scene, camera);

      // Project crisp upright HTML overlay labels (with depth dimming when behind Sun)
      const viewW = host.clientWidth;
      const viewH = host.clientHeight;
      const sunDist = camera.position.length();

      if (sunLabelRef.current) {
        proj.set(0, 3.25, 0).project(camera);
        const sx = (proj.x * 0.5 + 0.5) * viewW;
        const sy = (-proj.y * 0.5 + 0.5) * viewH;
        sunLabelRef.current.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        sunLabelRef.current.style.opacity = proj.z < 1 ? '1' : '0';
      }

      ORBIT_DEFS.forEach((def, idx) => {
        const el = labelElsRef.current[idx];
        if (!el) return;
        const pPos = planetGroups[idx].position;
        proj.set(pPos.x, pPos.y + def.radius + 0.95, pPos.z).project(camera);
        if (proj.z > 1 || proj.z < -1) {
          el.style.opacity = '0';
          return;
        }
        const sx = (proj.x * 0.5 + 0.5) * viewW;
        const sy = (-proj.y * 0.5 + 0.5) * viewH;
        const pDist = camera.position.distanceTo(pPos);
        const behindSun = pDist > sunDist + 2.5;
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = behindSun ? '0.68' : '1';
      });
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (contextLost) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[#01030A] font-mono text-[12px] text-amber-200">
        WebGL context lost — please refresh the page to restore the 3D Solar System.
      </div>
    );
  }

  const showDeltas = solveMs !== null && (simStage === 'settle' || simStage === 'idle');

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Three.js WebGL Mount */}
      <div ref={hostRef} className="absolute inset-0 w-full h-full" />

      {/* Projected Screen-Space HTML Labels (pointer-events-none so canvas drag/click is unobstructed) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {/* Sun Badge */}
        <div
          ref={sunLabelRef}
          className="absolute left-0 top-0 text-center transition-opacity duration-200"
        >
          <div className="font-display font-bold text-[15px] tracking-[0.14em] text-amber-50 drop-shadow-[0_2px_10px_rgba(251,191,36,0.65)]">
            NEXUS
          </div>
          <div className="font-mono text-[9px] text-amber-200/85 tracking-[0.06em]">
            {simStage !== 'idle' ? 'SIMULATING...' : 'Click Sun to Simulate'}
          </div>
        </div>

        {/* Planet Labels + Expand on Hover + Post-Sim Delta */}
        {planets.map((p, idx) => {
          const isHov = hoveredId === p.id;
          return (
            <div
              key={p.id}
              ref={(el) => {
                labelElsRef.current[idx] = el;
              }}
              className="absolute left-0 top-0 flex flex-col items-center gap-0.5 transition-opacity duration-150"
            >
              {showDeltas && (
                <span className="whitespace-nowrap rounded-full border border-emerald-400/55 bg-[#01030A]/90 px-2 py-0.5 font-mono text-[8.5px] font-semibold text-emerald-300">
                  {p.deltaText}
                </span>
              )}
              <div
                className={cn(
                  'whitespace-nowrap rounded-lg border px-2 py-0.5 backdrop-blur-md shadow-lg text-center transition-all',
                  CHIP_CLASSES[p.tone],
                  isHov && 'scale-105 border-white/60'
                )}
              >
                <div className="font-display text-[11px] font-bold leading-tight text-white">
                  {p.title}
                </div>
                <div className="font-mono text-[9px] tabular-nums leading-tight">
                  {p.chip}
                </div>
                {isHov && (
                  <div className="mt-0.5 pt-0.5 border-t border-white/15 font-mono text-[8.5px] text-slate-200">
                    {p.detailLine} · Click to open
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
