import { memo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Activity,
  Crosshair,
  Layers,
  RotateCcw,
  Tag,
} from 'lucide-react';
import {
  HUB_STATUS_META,
  type EnterpriseFreightLane,
  type EnterpriseHubRecord,
} from '@/components/hub3d/hubNetworkData';
import { cn } from '@/lib/utils';

interface EnterpriseHub3DViewportProps {
  hubs: EnterpriseHubRecord[];
  lanes: EnterpriseFreightLane[];
  selectedHubId: number | null;
  onSelectHub: (id: number) => void;
  focusNonce: number;
  densityDemo: boolean;
  onToggleDensityDemo: () => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 34, 42);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

export const EnterpriseHub3DViewport = memo(function EnterpriseHub3DViewport({
  hubs,
  lanes,
  selectedHubId,
  onSelectHub,
  focusNonce,
  densityDemo,
  onToggleDensityDemo,
}: EnterpriseHub3DViewportProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const selectedIdRef = useRef<number | null>(selectedHubId);
  selectedIdRef.current = selectedHubId;
  const onSelectRef = useRef(onSelectHub);
  onSelectRef.current = onSelectHub;

  const [showLabels, setShowLabels] = useState(true);
  const [flowOn, setFlowOn] = useState(true);
  const [hoveredHubId, setHoveredHubId] = useState<number | null>(null);

  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;
  const flowOnRef = useRef(flowOn);
  flowOnRef.current = flowOn;
  const hoveredIdRef = useRef<number | null>(hoveredHubId);
  hoveredIdRef.current = hoveredHubId;

  const camGoalRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    active: boolean;
  }>({
    pos: DEFAULT_CAM_POS.clone(),
    target: DEFAULT_TARGET.clone(),
    active: false,
  });

  // Reset camera overview
  const handleResetCamera = () => {
    camGoalRef.current = {
      pos: densityDemo ? new THREE.Vector3(0, 44, 54) : DEFAULT_CAM_POS.clone(),
      target: DEFAULT_TARGET.clone(),
      active: true,
    };
  };

  // Smoothly glide onto selected hub
  const focusHubById = (hubId: number | null) => {
    if (hubId === null) return;
    const hub = hubs.find((h) => h.id === hubId);
    if (!hub) return;
    camGoalRef.current = {
      pos: new THREE.Vector3(hub.x3d + 10.5, 11.5, hub.z3d + 13.5),
      target: new THREE.Vector3(hub.x3d, 1.8, hub.z3d),
      active: true,
    };
  };

  useEffect(() => {
    if (focusNonce > 0 && selectedHubId !== null) {
      focusHubById(selectedHubId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce]);

  // Main Three.js scene lifecycle
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070F1F');
    scene.fog = new THREE.FogExp2('#070F1F', densityDemo ? 0.009 : 0.011);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 220);
    camera.position.copy(densityDemo ? new THREE.Vector3(0, 44, 54) : DEFAULT_CAM_POS);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 11;
    controls.maxDistance = 95;
    controls.maxPolarAngle = Math.PI / 2 - 0.07;
    controls.target.copy(DEFAULT_TARGET);
    controls.addEventListener('start', () => {
      // Cancel glide if user drags manually
      camGoalRef.current.active = false;
    });

    // Soft Enterprise Lighting (no heavy arcade bloom)
    const hemi = new THREE.HemisphereLight('#C7D8F2', '#0B1324', 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#F1F5F9', 1.35);
    keyLight.position.set(24, 38, 26);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 110;
    const sc = densityDemo ? 42 : 30;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#38BDF8', 0.35);
    fillLight.position.set(-28, 18, -20);
    scene.add(fillLight);

    // Muted Architectural Ground & Drafting Grid
    const groundGeo = new THREE.PlaneGeometry(180, 180);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#081224',
      roughness: 0.92,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(130, 52, '#1E3A5F', '#11223B');
    grid.position.y = 0.02;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.48;
    });
    scene.add(grid);

    // Track disposable resources cleanly
    const disposables: Array<{ dispose: () => void }> = [groundGeo, groundMat];

    // Shared building & pad geometries
    const padGeo = new THREE.BoxGeometry(4.4, 0.24, 3.6);
    const bodyGeo = new THREE.BoxGeometry(3.2, 1.9, 2.3);
    const parapetGeo = new THREE.BoxGeometry(3.36, 0.14, 2.46);
    const beaconGeo = new THREE.BoxGeometry(3.05, 0.12, 0.12);
    const siloShellGeo = new THREE.CylinderGeometry(0.32, 0.32, 2.25, 16);
    const siloFillGeo = new THREE.CylinderGeometry(0.24, 0.24, 1, 14);
    const selectRingGeo = new THREE.RingGeometry(2.75, 3.08, 40);
    const pulseRingGeo = new THREE.RingGeometry(2.55, 2.75, 36);
    disposables.push(
      padGeo,
      bodyGeo,
      parapetGeo,
      beaconGeo,
      siloShellGeo,
      siloFillGeo,
      selectRingGeo,
      pulseRingGeo
    );

    // InstancedMesh repetitive geometry: roof HVAC/skylights, loading bay doors, ground anchor markers
    const hvacGeo = new THREE.BoxGeometry(0.58, 0.24, 0.48);
    const hvacMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.65,
      metalness: 0.35,
    });
    const hvacInst = new THREE.InstancedMesh(hvacGeo, hvacMat, hubs.length * 2);
    hvacInst.castShadow = true;

    const bayGeo = new THREE.BoxGeometry(0.56, 0.85, 0.08);
    const bayMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.5,
      metalness: 0.4,
    });
    const bayInst = new THREE.InstancedMesh(bayGeo, bayMat, hubs.length * 3);

    const anchorGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10);
    const anchorMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.7,
    });
    const anchorInst = new THREE.InstancedMesh(anchorGeo, anchorMat, hubs.length * 4);
    disposables.push(hvacGeo, hvacMat, bayGeo, bayMat, anchorGeo, anchorMat);

    // Individual hub groups for clean status colors & raycast selection
    const dummy = new THREE.Object3D();
    const pickables: THREE.Object3D[] = [];
    const hubGroups = new Map<number, THREE.Group>();
    const selectRings = new Map<number, THREE.Mesh>();
    const pulseRings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
    const bodyMats = new Map<number, THREE.MeshStandardMaterial>();
    const hubMetaMap = new Map<number, EnterpriseHubRecord>();

    const sharedPadMat = new THREE.MeshStandardMaterial({
      color: '#121E33',
      roughness: 0.88,
      metalness: 0.12,
    });
    const sharedParapetMat = new THREE.MeshStandardMaterial({
      color: '#1F2F4B',
      roughness: 0.7,
      metalness: 0.25,
    });
    const sharedSiloShellMat = new THREE.MeshStandardMaterial({
      color: '#94A3B8',
      transparent: true,
      opacity: 0.22,
      roughness: 0.2,
      metalness: 0.1,
      depthWrite: false,
    });
    disposables.push(sharedPadMat, sharedParapetMat, sharedSiloShellMat);

    hubs.forEach((hub, idx) => {
      hubMetaMap.set(hub.id, hub);
      const statusColor = new THREE.Color(HUB_STATUS_META[hub.status].hex);
      const isInactive = hub.status === 'inactive';

      const grp = new THREE.Group();
      grp.position.set(hub.x3d, 0, hub.z3d);

      // Stepped base pad
      const pad = new THREE.Mesh(padGeo, sharedPadMat);
      pad.position.y = 0.12;
      pad.receiveShadow = true;
      pad.userData = { hubId: hub.id };
      grp.add(pad);
      pickables.push(pad);

      // Matte warehouse building
      const bodyMat = new THREE.MeshStandardMaterial({
        color: isInactive ? '#273449' : '#1E2D45',
        roughness: 0.72,
        metalness: 0.22,
        emissive: isInactive ? new THREE.Color('#000000') : statusColor,
        emissiveIntensity: 0.04,
      });
      disposables.push(bodyMat);
      bodyMats.set(hub.id, bodyMat);

      const buildingHeightScale = isInactive ? 0.65 : 0.88 + (hub.capacity / 500) * 0.42;
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.scale.y = buildingHeightScale;
      body.position.set(-0.22, 0.24 + (1.9 * buildingHeightScale) * 0.5, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = { hubId: hub.id };
      grp.add(body);
      pickables.push(body);

      const roofY = 0.24 + 1.9 * buildingHeightScale;

      // Roof parapet trim
      const parapet = new THREE.Mesh(parapetGeo, sharedParapetMat);
      parapet.position.set(-0.22, roofY + 0.05, 0);
      parapet.castShadow = true;
      grp.add(parapet);

      // Crisp status beacon strip on roof front edge
      const beaconMat = new THREE.MeshBasicMaterial({
        color: statusColor,
      });
      disposables.push(beaconMat);
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(-0.22, roofY + 0.12, 1.18);
      grp.add(beacon);

      // Translucent exterior vertical capacity silo / fill column
      const siloShell = new THREE.Mesh(siloShellGeo, sharedSiloShellMat);
      siloShell.position.set(1.72, 0.24 + 1.125, 0);
      grp.add(siloShell);

      const fillFrac = isInactive ? 0.04 : Math.max(0.06, hub.utilizationPct / 100);
      const fillHeight = Math.max(0.12, fillFrac * 2.15);
      const fillMat = new THREE.MeshStandardMaterial({
        color: statusColor,
        emissive: statusColor,
        emissiveIntensity: isInactive ? 0.05 : 0.35,
        roughness: 0.3,
        metalness: 0.15,
      });
      disposables.push(fillMat);
      const siloFill = new THREE.Mesh(siloFillGeo, fillMat);
      siloFill.scale.y = fillHeight;
      siloFill.position.set(1.72, 0.28 + fillHeight * 0.5, 0);
      grp.add(siloFill);

      // Selection floor ring
      const selMat = new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      });
      disposables.push(selMat);
      const selRing = new THREE.Mesh(selectRingGeo, selMat);
      selRing.rotation.x = -Math.PI / 2;
      selRing.position.y = 0.05;
      selRing.visible = hub.id === selectedIdRef.current;
      grp.add(selRing);
      selectRings.set(hub.id, selRing);

      // Subtle slow pulsing perimeter ring on ground pad for Congested hubs
      if (hub.status === 'congested') {
        const pMat = new THREE.MeshBasicMaterial({
          color: '#EF4444',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
        });
        disposables.push(pMat);
        const pRing = new THREE.Mesh(pulseRingGeo, pMat);
        pRing.rotation.x = -Math.PI / 2;
        pRing.position.y = 0.04;
        grp.add(pRing);
        pulseRings.push({ mesh: pRing, mat: pMat, phase: idx * 0.8 });
      }

      // Fill InstancedMesh matrices for roof HVAC units (2 per hub)
      dummy.position.set(hub.x3d - 0.85, roofY + 0.22, -0.35);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hvacInst.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(hub.x3d + 0.35, roofY + 0.22, 0.25);
      dummy.scale.set(0.85, 0.9, 1.15);
      dummy.updateMatrix();
      hvacInst.setMatrixAt(idx * 2 + 1, dummy.matrix);

      // Fill InstancedMesh matrices for 3 loading bay doors along front face
      for (let b = 0; b < 3; b += 1) {
        dummy.position.set(hub.x3d - 1.05 + b * 0.85, 0.68, hub.z3d + 1.17);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bayInst.setMatrixAt(idx * 3 + b, dummy.matrix);
      }

      // Fill InstancedMesh matrices for 4 ground pad corner anchor markers
      const corners = [
        [-2.05, -1.65],
        [2.05, -1.65],
        [-2.05, 1.65],
        [2.05, 1.65],
      ];
      corners.forEach(([cx, cz], cIdx) => {
        dummy.position.set(hub.x3d + cx, 0.26, hub.z3d + cz);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        anchorInst.setMatrixAt(idx * 4 + cIdx, dummy.matrix);
      });

      scene.add(grp);
      hubGroups.set(hub.id, grp);
    });

    hvacInst.instanceMatrix.needsUpdate = true;
    bayInst.instanceMatrix.needsUpdate = true;
    anchorInst.instanceMatrix.needsUpdate = true;
    scene.add(hvacInst, bayInst, anchorInst);

    // Elevated Freight Lanes (CatmullRomCurve3) + Instanced Flow Pulses
    const activeCurves: Array<{
      curve: THREE.CatmullRomCurve3;
      status: 'active' | 'congested';
      speed: number;
      phase: number;
    }> = [];

    lanes.forEach((lane, lIdx) => {
      const a = hubMetaMap.get(lane.fromId);
      const b = hubMetaMap.get(lane.toId);
      if (!a || !b) return;

      const dist = Math.hypot(b.x3d - a.x3d, b.z3d - a.z3d);
      const arcH = Math.min(4.6, 1.6 + dist * 0.14);
      const midX = (a.x3d + b.x3d) * 0.5;
      const midZ = (a.z3d + b.z3d) * 0.5;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(a.x3d, 1.25, a.z3d),
        new THREE.Vector3(midX, arcH, midZ),
        new THREE.Vector3(b.x3d, 1.25, b.z3d),
      ]);
      const pts = curve.getPoints(28);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      disposables.push(lineGeo);

      if (lane.status === 'inactive') {
        const dashMat = new THREE.LineDashedMaterial({
          color: '#475569',
          dashSize: 0.65,
          gapSize: 0.55,
          transparent: true,
          opacity: 0.42,
        });
        disposables.push(dashMat);
        const line = new THREE.Line(lineGeo, dashMat);
        line.computeLineDistances();
        scene.add(line);
      } else {
        const laneColor = lane.status === 'congested' ? '#EF4444' : '#38BDF8';
        const lineMat = new THREE.LineBasicMaterial({
          color: laneColor,
          transparent: true,
          opacity: lane.status === 'congested' ? 0.68 : 0.42,
        });
        disposables.push(lineMat);
        const line = new THREE.Line(lineGeo, lineMat);
        scene.add(line);
        activeCurves.push({
          curve,
          status: lane.status,
          speed: lane.status === 'congested' ? 0.12 : 0.18 + (lIdx % 3) * 0.03,
          phase: (lIdx * 0.27) % 1,
        });
      }
    });

    // Instanced directional flow pulse packets along active lanes
    const pulseCount = activeCurves.length * 2;
    const packetGeo = new THREE.SphereGeometry(0.18, 10, 10);
    const packetMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const packetInst =
      pulseCount > 0
        ? new THREE.InstancedMesh(packetGeo, packetMat, pulseCount)
        : null;
    if (packetInst) {
      const cActive = new THREE.Color('#38BDF8');
      const cCong = new THREE.Color('#F87171');
      for (let i = 0; i < activeCurves.length; i += 1) {
        const col = activeCurves[i].status === 'congested' ? cCong : cActive;
        packetInst.setColorAt(i * 2, col);
        packetInst.setColorAt(i * 2 + 1, col);
      }
      if (packetInst.instanceColor) packetInst.instanceColor.needsUpdate = true;
      scene.add(packetInst);
    }
    disposables.push(packetGeo, packetMat);

    // Raycaster for hover & click-to-select
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const getHitHubId = (ev: PointerEvent): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0 && typeof hits[0].object.userData?.hubId === 'number') {
        return hits[0].object.userData.hubId;
      }
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const hitId = getHitHubId(ev);
      if (hitId !== hoveredIdRef.current) {
        hoveredIdRef.current = hitId;
        setHoveredHubId(hitId);
        renderer.domElement.style.cursor = hitId !== null ? 'pointer' : 'grab';
      }
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      const moveDist = Math.hypot(
        ev.clientX - pointerDownPos.x,
        ev.clientY - pointerDownPos.y
      );
      if (moveDist > 6) return; // Drag orbit, not click
      const hitId = getHitHubId(ev);
      if (hitId !== null) {
        onSelectRef.current(hitId);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver keeping canvas crisp at all widths
    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // Pause animation loop cleanly when browser tab is hidden
    let paused = document.hidden;
    const onVisibility = () => {
      paused = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Reusable projection scratch vector
    const proj = new THREE.Vector3();
    const packetPos = new THREE.Vector3();
    let raf = 0;
    let clockSec = 0;
    let lastMs = performance.now();

    const animate = (nowMs: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      if (paused) return;

      clockSec += dt;

      // Smooth camera glide on Focus / Reset
      if (camGoalRef.current.active) {
        camera.position.lerp(camGoalRef.current.pos, Math.min(1, dt * 5.2));
        controls.target.lerp(camGoalRef.current.target, Math.min(1, dt * 5.2));
        if (
          camera.position.distanceTo(camGoalRef.current.pos) < 0.15 &&
          controls.target.distanceTo(camGoalRef.current.target) < 0.15
        ) {
          camGoalRef.current.active = false;
        }
      }

      controls.update();

      // Selection ring & subtle hover elevation highlight
      hubGroups.forEach((grp, id) => {
        const isSel = id === selectedIdRef.current;
        const isHov = id === hoveredIdRef.current;
        const ring = selectRings.get(id);
        if (ring) ring.visible = isSel;

        const targetY = isHov ? 0.24 : isSel ? 0.1 : 0;
        grp.position.y += (targetY - grp.position.y) * Math.min(1, dt * 10);

        const bMat = bodyMats.get(id);
        if (bMat) {
          bMat.emissiveIntensity = isSel ? 0.2 : isHov ? 0.14 : 0.04;
        }
      });

      // Subtle pulsing ground perimeter rings on Congested hubs
      for (const pr of pulseRings) {
        const wave = (Math.sin(clockSec * 2.4 + pr.phase) + 1) * 0.5;
        const s = 0.96 + wave * 0.14;
        pr.mesh.scale.set(s, s, 1);
        pr.mat.opacity = 0.2 + wave * 0.42;
      }

      // Animated directional flow pulse packets
      if (packetInst) {
        packetInst.visible = flowOnRef.current;
        if (flowOnRef.current) {
          for (let i = 0; i < activeCurves.length; i += 1) {
            const ac = activeCurves[i];
            const t1 = (ac.phase + clockSec * ac.speed) % 1;
            const t2 = (t1 + 0.5) % 1;
            ac.curve.getPointAt(t1, packetPos);
            dummy.position.copy(packetPos);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            packetInst.setMatrixAt(i * 2, dummy.matrix);

            ac.curve.getPointAt(t2, packetPos);
            dummy.position.copy(packetPos);
            dummy.updateMatrix();
            packetInst.setMatrixAt(i * 2 + 1, dummy.matrix);
          }
          packetInst.instanceMatrix.needsUpdate = true;
        }
      }

      renderer.render(scene, camera);

      // Update projected HTML billboard labels with zoom-distance declutter priority
      const viewW = host.clientWidth;
      const viewH = host.clientHeight;
      const camDist = camera.position.distanceTo(controls.target);

      const placedBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];
      // Sort priority: selected > hovered > congested > low-stock > operational > inactive
      const orderedHubs = [...hubs].sort((a, b) => {
        const score = (h: EnterpriseHubRecord) => {
          if (h.id === selectedIdRef.current) return 100;
          if (h.id === hoveredIdRef.current) return 90;
          if (h.status === 'congested') return 70;
          if (h.status === 'low-stock') return 60;
          if (h.status === 'operational') return 40;
          return 20;
        };
        return score(b) - score(a);
      });

      for (const h of orderedHubs) {
        const el = labelElsRef.current.get(h.id);
        if (!el) continue;
        if (!showLabelsRef.current) {
          el.style.opacity = '0';
          continue;
        }
        const roofH = h.status === 'inactive' ? 2.2 : 3.2 + (h.capacity / 500) * 0.7;
        proj.set(h.x3d, roofH, h.z3d).project(camera);
        if (proj.z > 1 || proj.z < -1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = (proj.x * 0.5 + 0.5) * viewW;
        const sy = (-proj.y * 0.5 + 0.5) * viewH;

        const boxW = h.id === selectedIdRef.current ? 132 : 112;
        const boxH = 26;
        const offScreen = sx < -30 || sx > viewW + 30 || sy < -10 || sy > viewH + 10;
        const isHighPriority =
          h.id === selectedIdRef.current ||
          h.id === hoveredIdRef.current ||
          h.status === 'congested';

        let overlaps = false;
        if (!isHighPriority) {
          overlaps = placedBoxes.some(
            (b) =>
              Math.abs(b.x - sx) < (b.w + boxW) * 0.45 &&
              Math.abs(b.y - sy) < (b.h + boxH) * 0.85
          );
        }

        // Far zoom hides non-priority feeder labels cleanly
        const tooFarFeeder = !isHighPriority && h.isDensityFeeder && camDist > 42;

        if (offScreen || overlaps || tooFarFeeder) {
          el.style.opacity = '0';
          continue;
        }

        placedBoxes.push({ x: sx, y: sy, w: boxW, h: boxH });
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
      }
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [hubs, lanes, densityDemo]);

  return (
    <div className="relative flex-1 min-h-0 overflow-hidden bg-[#060D1C] select-none">
      {/* Three.js Canvas Mount */}
      <div ref={hostRef} className="absolute inset-0 w-full h-full" />

      {/* Crisp Projected HTML Billboard Labels Overlay (pointer-events-none) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {hubs.map((h) => {
          const meta = HUB_STATUS_META[h.status];
          const isSelected = h.id === selectedHubId;
          const isHovered = h.id === hoveredHubId;
          return (
            <div
              key={h.id}
              ref={(el) => {
                if (el) labelElsRef.current.set(h.id, el);
                else labelElsRef.current.delete(h.id);
              }}
              style={{ opacity: 0 }}
              className={cn(
                'absolute left-0 top-0 transition-opacity duration-150 rounded-md border px-1.5 py-0.5 backdrop-blur-md shadow-md whitespace-nowrap',
                isSelected
                  ? 'border-[#38BDF8] bg-[#0B1528]/95 z-20'
                  : isHovered
                    ? 'border-slate-400/70 bg-[#0B1528]/92 z-10'
                    : 'border-slate-700/70 bg-[#060D1C]/86'
              )}
            >
              <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-semibold text-slate-100 leading-tight">
                <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', meta.dotClass)} />
                <span>{h.code}</span>
                <span className="text-slate-400 font-normal">· {h.utilizationPct}%</span>
              </div>
              <div className="text-[9px] text-slate-300/90 leading-tight max-w-[132px] truncate">
                {h.name}
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle Top-Left Semantic Legend */}
      <div className="pointer-events-none hidden sm:flex absolute top-2.5 left-2.5 z-20 flex-wrap items-center gap-2 rounded-lg border border-slate-400/16 bg-[#0B1528]/88 px-2.5 py-1 backdrop-blur-md font-mono text-[9.5px] text-slate-300">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
          Operational
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
          Congested
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
          Low-Stock
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#64748B]" />
          Inactive
        </span>
        <span className="inline-flex items-center gap-1 border-l border-slate-600/60 pl-2">
          <span className="h-1.5 w-2.5 rounded-full bg-[#38BDF8]" />
          Flow Pulse
        </span>
      </div>

      {/* Floating Compact Bottom-Centre Camera Controls Toolbar (wrap-safe, zero clipping) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-16px)] flex flex-wrap justify-center items-center gap-1 rounded-xl border border-slate-400/20 bg-[#0B1528]/92 p-1 backdrop-blur-md shadow-[0_12px_28px_rgba(0,0,0,0.55)]">
        <button
          type="button"
          onClick={handleResetCamera}
          title="Reset Camera"
          className="inline-flex items-center gap-1 h-7 rounded-lg px-2 font-mono text-[10px] font-medium text-slate-200 hover:bg-slate-700/60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="h-3 w-3 text-[#38BDF8]" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        <button
          type="button"
          onClick={() => focusHubById(selectedHubId)}
          disabled={selectedHubId === null}
          title="Focus Selected Hub"
          className="inline-flex items-center gap-1 h-7 rounded-lg px-2 font-mono text-[10px] font-medium text-slate-200 hover:bg-slate-700/60 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Crosshair className="h-3 w-3 text-[#10B981]" />
          <span className="hidden sm:inline">Focus</span>
        </button>

        <div className="h-4 w-px bg-slate-600/50 mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1 h-7 rounded-lg px-2 font-mono text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap',
            showLabels
              ? 'bg-sky-500/20 text-[#38BDF8]'
              : 'text-slate-400 hover:text-slate-200'
          )}
        >
          <Tag className="h-3 w-3" />
          <span className="hidden md:inline">Labels</span>
        </button>

        <button
          type="button"
          onClick={() => setFlowOn((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1 h-7 rounded-lg px-2 font-mono text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap',
            flowOn
              ? 'bg-emerald-500/20 text-[#34D399]'
              : 'text-slate-400 hover:text-slate-200'
          )}
        >
          <Activity className="h-3 w-3" />
          <span className="hidden md:inline">Flow</span>
        </button>

        <button
          type="button"
          onClick={onToggleDensityDemo}
          className={cn(
            'inline-flex items-center gap-1 h-7 rounded-lg px-2 font-mono text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap',
            densityDemo
              ? 'bg-amber-500/20 text-[#FBBF24]'
              : 'text-slate-400 hover:text-slate-200'
          )}
          title="Toggle expanded 36-hub InstancedMesh density view"
        >
          <Layers className="h-3 w-3" />
          <span className="hidden md:inline">
            {densityDemo ? '36 Hubs' : 'Density'}
          </span>
        </button>
      </div>
    </div>
  );
});
