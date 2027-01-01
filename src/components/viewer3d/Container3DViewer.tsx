"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Pause, Play, RotateCcw } from "lucide-react";
import type { PackedContainer } from "@/engine/types";

interface Container3DViewerProps {
  container: PackedContainer;
}

type CameraPreset = "iso" | "side" | "door" | "top";

const SCALE = 0.001; // mm -> meters

// Cache procedural HTML canvases across container switches so we never redraw them on CPU repeatedly
let cachedWallCanvas: HTMLCanvasElement | null = null;
let cachedFloorCanvas: HTMLCanvasElement | null = null;
let cachedCartonCanvas: HTMLCanvasElement | null = null;
let cachedBagCanvas: HTMLCanvasElement | null = null;

function createCorrugatedWallTexture(): THREE.CanvasTexture {
  if (!cachedWallCanvas) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#c8cfd8";
    ctx.fillRect(0, 0, 512, 256);

    const ribWidth = 16;
    for (let x = 0; x < 512; x += ribWidth) {
      const grad = ctx.createLinearGradient(x, 0, x + ribWidth, 0);
      grad.addColorStop(0, "#b4bcc8");
      grad.addColorStop(0.25, "#dce2ea");
      grad.addColorStop(0.55, "#c5cdd7");
      grad.addColorStop(0.85, "#9ea8b6");
      grad.addColorStop(1, "#b4bcc8");
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, ribWidth, 256);
    }

    ctx.fillStyle = "rgba(71, 85, 105, 0.25)";
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillRect(0, 246, 512, 10);
    cachedWallCanvas = canvas;
  }

  const tex = new THREE.CanvasTexture(cachedWallCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

function createWoodFloorTexture(): THREE.CanvasTexture {
  if (!cachedFloorCanvas) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#c8b397";
    ctx.fillRect(0, 0, 512, 256);

    const plankH = 32;
    for (let y = 0; y < 256; y += plankH) {
      const shade = (y / plankH) % 2 === 0 ? "#ccb89d" : "#bfa98c";
      ctx.fillStyle = shade;
      ctx.fillRect(0, y, 512, plankH - 1);
      ctx.fillStyle = "rgba(92, 72, 48, 0.28)";
      ctx.fillRect(0, y + plankH - 1, 512, 1);
    }
    cachedFloorCanvas = canvas;
  }

  const tex = new THREE.CanvasTexture(cachedFloorCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function createCartonTexture(): THREE.CanvasTexture {
  if (!cachedCartonCanvas) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = "rgba(15, 23, 42, 0.22)";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 122, 122);

    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(0, 58, 128, 12);
    ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(6, 64);
    ctx.lineTo(122, 64);
    ctx.stroke();
    cachedCartonCanvas = canvas;
  }

  return new THREE.CanvasTexture(cachedCartonCanvas);
}

function createWovenBagTexture(): THREE.CanvasTexture {
  if (!cachedBagCanvas) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;

    // Woven PP sack base (tinted by instanceColor)
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, 128, 128);

    // Subtle cross-hatch PP weave
    ctx.strokeStyle = "rgba(15, 23, 42, 0.12)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 128; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }

    // Stitched bag top & bottom seams
    ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(8, 12);
    ctx.lineTo(120, 12);
    ctx.moveTo(8, 116);
    ctx.lineTo(120, 116);
    ctx.stroke();
    cachedBagCanvas = canvas;
  }

  return new THREE.CanvasTexture(cachedBagCanvas);
}

function disposeSceneResources(scene: THREE.Scene) {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}

export const Container3DViewer = React.memo(function Container3DViewer({
  container,
}: Container3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const backLabelRef = useRef<HTMLDivElement | null>(null);
  const doorLabelRef = useRef<HTMLDivElement | null>(null);
  const gapLabelRef = useRef<HTMLDivElement | null>(null);

  const [visibleCount, setVisibleCount] = useState<number>(
    container.totalBoxes,
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>("iso");

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const cartonMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const bagMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const cartonOrderRef = useRef<number[]>([]);
  const bagOrderRef = useRef<number[]>([]);
  const edgeLinesRef = useRef<THREE.LineSegments | null>(null);
  const sortedBoxesRef = useRef(
    [...container.boxes].sort((a, b) => a.loadOrder - b.loadOrder),
  );

  useEffect(() => {
    sortedBoxesRef.current = [...container.boxes].sort(
      (a, b) => a.loadOrder - b.loadOrder,
    );
    setVisibleCount(container.totalBoxes);
    setIsPlaying(false);
  }, [container]);

  useEffect(() => {
    if (!isPlaying) return;
    if (visibleCount >= container.totalBoxes) {
      setIsPlaying(false);
      return;
    }
    const step = Math.max(1, Math.ceil(container.totalBoxes / 140));
    const timer = window.setInterval(() => {
      setVisibleCount((prev) => {
        const next = Math.min(container.totalBoxes, prev + step);
        if (next >= container.totalBoxes) setIsPlaying(false);
        return next;
      });
    }, 35);
    return () => window.clearInterval(timer);
  }, [isPlaying, visibleCount, container.totalBoxes]);

  const applyCameraPreset = (preset: CameraPreset) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    const L = container.spec.innerL * SCALE;
    const H = container.spec.innerH * SCALE;
    const W = container.spec.innerW * SCALE;
    const cx = L / 2;
    const cy = H * 0.48;
    const cz = W / 2;

    ctrl.target.set(cx, cy, cz);

    if (preset === "iso") {
      cam.position.set(L * 1.08, H * 1.75, W * 3.0);
    } else if (preset === "side") {
      cam.position.set(cx, cy, W * 4.5 + L * 0.42);
    } else if (preset === "door") {
      cam.position.set(L + 5.2, cy + 0.25, cz);
    } else if (preset === "top") {
      cam.position.set(cx, L * 1.02 + 3.2, cz + 0.01);
    }

    cam.updateProjectionMatrix();
    ctrl.update();
    requestRenderRef.current?.();
    setActivePreset(preset);
  };

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const width = el.clientWidth || 760;
    const height = el.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#dde4ec");

    const L = container.spec.innerL * SCALE;
    const H = container.spec.innerH * SCALE;
    const W = container.spec.innerW * SCALE;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 120);
    camera.position.set(L * 1.08, H * 1.75, W * 3.0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.target.set(L / 2, H * 0.48, W / 2);
    controls.update();
    controlsRef.current = controls;

    // Lighting
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.85));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(L * 0.8, H * 4.5, W * 3.6);
    dirLight.castShadow = true;
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xfff7ed, 0.35);
    fillLight.position.set(-L * 0.4, H * 2.2, -W * 2.5);
    scene.add(fillLight);

    const wallTex = createCorrugatedWallTexture();
    const floorTex = createWoodFloorTexture();
    const cartonTex = createCartonTexture();
    const bagTex = createWovenBagTexture();

    // Wooden plank container floor
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(L + 0.08, 0.08, W + 0.08),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 }),
    );
    floorMesh.position.set(L / 2, -0.04, W / 2);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Corrugated back wall (x = 0) and far side wall (z = 0)
    const corrugatedMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.58,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });

    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      corrugatedMat,
    );
    backWall.rotation.y = Math.PI / 2;
    backWall.position.set(-0.01, H / 2, W / 2);
    scene.add(backWall);

    const farSideWall = new THREE.Mesh(
      new THREE.PlaneGeometry(L, H),
      corrugatedMat,
    );
    farSideWall.position.set(L / 2, H / 2, -0.01);
    scene.add(farSideWall);

    // Structural container steel rails
    const railMat = new THREE.MeshStandardMaterial({
      color: "#7c3f2c",
      roughness: 0.5,
      metalness: 0.35,
    });
    const railThick = 0.07;

    const addBeam = (
      sx: number,
      sy: number,
      sz: number,
      px: number,
      py: number,
      pz: number,
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), railMat);
      m.position.set(px, py, pz);
      scene.add(m);
    };

    addBeam(L + railThick, railThick, railThick, L / 2, H + railThick / 2, 0);
    addBeam(L + railThick, railThick, railThick, L / 2, H + railThick / 2, W);
    addBeam(L + railThick, railThick, railThick, L / 2, -railThick / 2, 0);
    addBeam(L + railThick, railThick, railThick, L / 2, -railThick / 2, W);
    addBeam(railThick, H + railThick, railThick, 0, H / 2, 0);
    addBeam(railThick, H + railThick, railThick, 0, H / 2, W);
    addBeam(railThick, H + railThick, railThick, L, H / 2, 0);
    addBeam(railThick, H + railThick, railThick, L, H / 2, W);
    addBeam(railThick, railThick, W + railThick, 0, H + railThick / 2, W / 2);
    addBeam(
      railThick,
      railThick * 1.4,
      W + railThick,
      L,
      H + railThick / 2,
      W / 2,
    );

    // Charcoal mode: translucent nylon liner ceiling plane (-20 cm)
    if (container.cargoMode === "charcoal" && container.nylonDeductHMm > 0) {
      const linerY = (container.spec.innerH - container.nylonDeductHMm) * SCALE;
      const linerPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(L, W),
        new THREE.MeshBasicMaterial({
          color: "#217d3d",
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
        }),
      );
      linerPlane.rotation.x = Math.PI / 2;
      linerPlane.position.set(L / 2, linerY, W / 2);
      scene.add(linerPlane);
    }

    // Open double container doors
    const doorPanelMat = new THREE.MeshStandardMaterial({
      color: "#8f4933",
      roughness: 0.55,
      metalness: 0.28,
    });
    const lockBarMat = new THREE.MeshStandardMaterial({
      color: "#cbd5e1",
      roughness: 0.3,
      metalness: 0.75,
    });

    const doorPanelW = W / 2 - 0.04;
    const doorPanelH = container.spec.doorH * SCALE;

    const farDoorPivot = new THREE.Group();
    farDoorPivot.position.set(L, 0, 0);
    const farLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, doorPanelH, doorPanelW),
      doorPanelMat,
    );
    farLeaf.position.set(0, doorPanelH / 2, doorPanelW / 2);
    farDoorPivot.add(farLeaf);
    const farRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, doorPanelH * 0.94, 8),
      lockBarMat,
    );
    farRod.position.set(0.04, doorPanelH / 2, doorPanelW * 0.7);
    farDoorPivot.add(farRod);
    farDoorPivot.rotation.y = Math.PI * 0.68;
    scene.add(farDoorPivot);

    const nearDoorPivot = new THREE.Group();
    nearDoorPivot.position.set(L, 0, W);
    const nearLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, doorPanelH, doorPanelW),
      doorPanelMat,
    );
    nearLeaf.position.set(0, doorPanelH / 2, -doorPanelW / 2);
    nearDoorPivot.add(nearLeaf);
    const nearRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, doorPanelH * 0.94, 8),
      lockBarMat,
    );
    nearRod.position.set(0.04, doorPanelH / 2, -doorPanelW * 0.7);
    nearDoorPivot.add(nearRod);
    nearDoorPivot.rotation.y = -Math.PI * 0.62;
    scene.add(nearDoorPivot);

    // Top interior corner castings
    const cc = container.spec.cornerCasting;
    const ccGeo = new THREE.BoxGeometry(
      cc.l * SCALE,
      cc.h * SCALE,
      cc.w * SCALE,
    );
    const ccMat = new THREE.MeshStandardMaterial({
      color: "#475569",
      roughness: 0.4,
      metalness: 0.5,
    });
    const ccPositions: [number, number, number][] = [
      [(cc.l * SCALE) / 2, H - (cc.h * SCALE) / 2, (cc.w * SCALE) / 2],
      [(cc.l * SCALE) / 2, H - (cc.h * SCALE) / 2, W - (cc.w * SCALE) / 2],
      [L - (cc.l * SCALE) / 2, H - (cc.h * SCALE) / 2, (cc.w * SCALE) / 2],
      [L - (cc.l * SCALE) / 2, H - (cc.h * SCALE) / 2, W - (cc.w * SCALE) / 2],
    ];
    for (const [cx, cy, cz] of ccPositions) {
      const m = new THREE.Mesh(ccGeo, ccMat);
      m.position.set(cx, cy, cz);
      scene.add(m);
    }

    // Orange lashing straps when door gap > 100 mm
    if (container.doorGapMm > 100 && container.maxUsedL > 0) {
      const strapX = Math.min(L - 0.04, container.maxUsedL * SCALE + 0.025);
      const strapMat = new THREE.MeshStandardMaterial({
        color: "#f97316",
        roughness: 0.45,
      });
      for (const hFrac of [0.35, 0.68]) {
        const strapY = Math.min(H * 0.82, container.maxUsedH * SCALE * hFrac);
        const strap = new THREE.Mesh(
          new THREE.BoxGeometry(0.025, 0.055, W * 0.99),
          strapMat,
        );
        strap.position.set(strapX, strapY, W / 2);
        scene.add(strap);
      }
    }

    // Split InstancedMeshes for Cartons vs Woven PP Bags
    const boxes = sortedBoxesRef.current;
    const cartonIndices: number[] = [];
    const bagIndices: number[] = [];
    boxes.forEach((b, idx) => {
      if (b.cargoType === "bag") bagIndices.push(idx);
      else cartonIndices.push(idx);
    });
    cartonOrderRef.current = cartonIndices.map((i) => i + 1);
    bagOrderRef.current = bagIndices.map((i) => i + 1);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (cartonIndices.length > 0) {
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({
          map: cartonTex,
          roughness: 0.68,
          metalness: 0.02,
        }),
        cartonIndices.length,
      );
      cartonIndices.forEach((boxIdx, i) => {
        const b = boxes[boxIdx];
        dummy.position.set(
          (b.x + b.dx / 2) * SCALE,
          (b.y + b.dy / 2) * SCALE,
          (b.z + b.dz / 2) * SCALE,
        );
        dummy.scale.set(
          Math.max(0.005, b.dx * SCALE - 0.004),
          Math.max(0.005, b.dy * SCALE - 0.004),
          Math.max(0.005, b.dz * SCALE - 0.004),
        );
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        mesh.setColorAt(i, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
      cartonMeshRef.current = mesh;
    } else {
      cartonMeshRef.current = null;
    }

    if (bagIndices.length > 0) {
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({
          map: bagTex,
          roughness: 0.85,
          metalness: 0.0,
        }),
        bagIndices.length,
      );
      bagIndices.forEach((boxIdx, i) => {
        const b = boxes[boxIdx];
        dummy.position.set(
          (b.x + b.dx / 2) * SCALE,
          (b.y + b.dy / 2) * SCALE,
          (b.z + b.dz / 2) * SCALE,
        );
        dummy.scale.set(
          Math.max(0.005, b.dx * SCALE - 0.006),
          Math.max(0.005, b.dy * SCALE - 0.006),
          Math.max(0.005, b.dz * SCALE - 0.006),
        );
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        color.set(b.color);
        mesh.setColorAt(i, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
      bagMeshRef.current = mesh;
    } else {
      bagMeshRef.current = null;
    }

    // Edges for all boxes in load order
    if (boxes.length > 0) {
      const edgePositions = new Float32Array(boxes.length * 24 * 3);
      let ep = 0;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        const sx = Math.max(0.005, b.dx * SCALE - 0.004);
        const sy = Math.max(0.005, b.dy * SCALE - 0.004);
        const sz = Math.max(0.005, b.dz * SCALE - 0.004);
        const px = (b.x + b.dx / 2) * SCALE;
        const py = (b.y + b.dy / 2) * SCALE;
        const pz = (b.z + b.dz / 2) * SCALE;
        const x0 = px - sx / 2,
          x1 = px + sx / 2;
        const y0 = py - sy / 2,
          y1 = py + sy / 2;
        const z0 = pz - sz / 2,
          z1 = pz + sz / 2;
        const segs: [number, number, number, number, number, number][] = [
          [x0, y0, z0, x1, y0, z0],
          [x1, y0, z0, x1, y0, z1],
          [x1, y0, z1, x0, y0, z1],
          [x0, y0, z1, x0, y0, z0],
          [x0, y1, z0, x1, y1, z0],
          [x1, y1, z0, x1, y1, z1],
          [x1, y1, z1, x0, y1, z1],
          [x0, y1, z1, x0, y1, z0],
          [x0, y0, z0, x0, y1, z0],
          [x1, y0, z0, x1, y1, z0],
          [x1, y0, z1, x1, y1, z1],
          [x0, y0, z1, x0, y1, z1],
        ];
        for (const [ax, ay, az, bx, by, bz] of segs) {
          edgePositions[ep++] = ax;
          edgePositions[ep++] = ay;
          edgePositions[ep++] = az;
          edgePositions[ep++] = bx;
          edgePositions[ep++] = by;
          edgePositions[ep++] = bz;
        }
      }
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute(
        "position",
        new THREE.BufferAttribute(edgePositions, 3),
      );
      const edges = new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({
          color: "#0f172a",
          transparent: true,
          opacity: 0.2,
        }),
      );
      scene.add(edges);
      edgeLinesRef.current = edges;
    } else {
      edgeLinesRef.current = null;
    }

    const backAnchor = new THREE.Vector3(0, H + 0.35, W * 0.2);
    const doorAnchor = new THREE.Vector3(L, H + 0.3, W * 0.5);
    const gapAnchor = new THREE.Vector3(
      Math.min(L - 0.15, (container.maxUsedL * SCALE + L) / 2),
      0.15,
      W * 0.7,
    );
    const projVec = new THREE.Vector3();

    const updateBadgePos = (
      div: HTMLDivElement | null,
      anchor: THREE.Vector3,
    ) => {
      if (!div) return;
      projVec.copy(anchor).project(camera);
      const cw = renderer.domElement.clientWidth;
      const ch = renderer.domElement.clientHeight;
      const sx = (projVec.x * 0.5 + 0.5) * cw;
      const sy = (-projVec.y * 0.5 + 0.5) * ch;
      const clampedX = Math.max(54, Math.min(cw - 80, sx));
      const clampedY = Math.max(18, Math.min(ch - 22, sy));
      div.style.transform = `translate(-50%, -50%) translate(${clampedX}px, ${clampedY}px)`;
      div.style.opacity = projVec.z < 1 ? "1" : "0";
    };

    let animId = 0;
    let renderRequested = false;

    const renderFrame = () => {
      renderRequested = false;
      renderer.render(scene, camera);
      updateBadgePos(backLabelRef.current, backAnchor);
      updateBadgePos(doorLabelRef.current, doorAnchor);
      updateBadgePos(gapLabelRef.current, gapAnchor);
    };

    const requestRender = () => {
      if (!renderRequested) {
        renderRequested = true;
        animId = requestAnimationFrame(renderFrame);
      }
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener("change", requestRender);
    requestRender();

    const resizeObserver = new ResizeObserver(() => {
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    resizeObserver.observe(el);

    return () => {
      requestRenderRef.current = null;
      cancelAnimationFrame(animId);
      controls.removeEventListener("change", requestRender);
      resizeObserver.disconnect();
      controls.dispose();
      disposeSceneResources(scene);
      wallTex.dispose();
      floorTex.dispose();
      cartonTex.dispose();
      bagTex.dispose();
      renderer.dispose();
    };
  }, [container]);

  useEffect(() => {
    const v = Math.max(0, Math.min(visibleCount, container.totalBoxes));
    if (cartonMeshRef.current) {
      let cVis = 0;
      for (const ord of cartonOrderRef.current) {
        if (ord <= v) cVis++;
      }
      cartonMeshRef.current.count = cVis;
    }
    if (bagMeshRef.current) {
      let bVis = 0;
      for (const ord of bagOrderRef.current) {
        if (ord <= v) bVis++;
      }
      bagMeshRef.current.count = bVis;
    }
    if (edgeLinesRef.current) {
      edgeLinesRef.current.geometry.setDrawRange(0, v * 24);
    }
    requestRenderRef.current?.();
  }, [visibleCount, container.totalBoxes]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (visibleCount >= container.totalBoxes) {
        setVisibleCount(0);
      }
      setIsPlaying(true);
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-lg border border-[#d6dde6] bg-[#dde4ec]">
        <div ref={mountRef} className="h-[270px] w-full sm:h-[380px] md:h-[420px]" />

        <div
          ref={backLabelRef}
          className="pointer-events-none absolute left-0 top-0 rounded bg-[#0d1b2a]/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-xs sm:text-[11px]"
        >
          VÁCH TRONG
        </div>

        <div
          ref={doorLabelRef}
          className="pointer-events-none absolute left-0 top-0 rounded bg-[#8f3222]/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-xs sm:text-[11px]"
        >
          CỬA CONT
        </div>

        {container.cargoMode === "charcoal" && container.nylonDeductHMm > 0 && (
          <div className="pointer-events-none absolute right-2 top-2 rounded bg-[#217d3d]/90 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs sm:right-3 sm:top-3 sm:px-2.5 sm:py-1 sm:text-[11px]">
            Hàng than · Trừ {Math.round(container.nylonDeductHMm / 10)} cm trần
          </div>
        )}

        {container.doorGapMm > 80 && (
          <div
            ref={gapLabelRef}
            className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded bg-[#f5c842] px-2 py-0.5 text-[10px] font-bold text-[#0d1b2a] shadow-xs sm:px-2.5 sm:text-[11px]"
          >
            Hở {Math.round(container.doorGapMm)} mm, cần chặn hàng
          </div>
        )}
      </div>

      {/* Playback Bar */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#f26b1d] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#d95b14] sm:text-sm"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4 fill-current" />
          )}
          {isPlaying ? "Dừng" : "Chạy"}
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setVisibleCount(container.totalBoxes);
          }}
          title="Hiện toàn bộ"
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full border border-[#d9d1c3] bg-white p-1.5 text-[#0d1b2a] hover:bg-stone-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <input
          type="range"
          aria-label="Xếp tới đơn vị thứ mấy"
          min={0}
          max={container.totalBoxes}
          value={visibleCount}
          onChange={(e) => {
            setIsPlaying(false);
            setVisibleCount(Number(e.target.value));
          }}
          className="h-2 min-w-[120px] flex-1 cursor-pointer accent-[#0d1b2a]"
        />

        <span className="text-xs font-semibold text-[#0d1b2a]">
          {visibleCount}/{container.totalBoxes}
        </span>
      </div>

      {/* 4 Quick Camera Presets */}
      <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
        {(
          [
            ["iso", "Nghiêng"],
            ["side", "Từ hông"],
            ["door", "Từ cửa"],
            ["top", "Từ trên"],
          ] as [CameraPreset, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => applyCameraPreset(id)}
            className={`min-h-[34px] rounded-full px-2.5 py-1 text-center text-xs font-semibold transition sm:px-3.5 ${
              activePreset === id
                ? "bg-[#0d1b2a] text-white"
                : "border border-[#cfd5dd] bg-white text-[#0d1b2a] hover:bg-stone-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {container.doorGapMm > 80 && (
        <div className="rounded-lg border border-[#ebd79c] bg-[#fef7e0] p-3 text-xs leading-relaxed text-[#3d2e08]">
          Còn hở cửa <strong>{Math.round(container.doorGapMm)} mm</strong> — nên chèn túi khí hoặc thanh chặn gỗ để tránh xô hàng khi mở cửa.
        </div>
      )}
    </div>
  );
});
