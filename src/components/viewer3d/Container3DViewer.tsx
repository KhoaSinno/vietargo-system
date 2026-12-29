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

// Clean-room procedural textures (zero external asset dependencies)
function createCorrugatedWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#c8cfd8";
  ctx.fillRect(0, 0, 512, 256);

  // Vertical corrugated steel ribs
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

  // Subtle top/bottom weld bands
  ctx.fillStyle = "rgba(71, 85, 105, 0.25)";
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 246, 512, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

function createWoodFloorTexture(): THREE.CanvasTexture {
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function createCartonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;

  // White base so InstancedMesh instanceColor tints it cleanly
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 128, 128);

  // Subtle shaded border to give each carton crisp tactile separation
  ctx.strokeStyle = "rgba(15, 23, 42, 0.22)";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 122);

  // Subtle packaging tape seam across center
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.fillRect(0, 58, 128, 12);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(6, 64);
  ctx.lineTo(122, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export function Container3DViewer({ container }: Container3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const backLabelRef = useRef<HTMLDivElement | null>(null);
  const doorLabelRef = useRef<HTMLDivElement | null>(null);
  const gapLabelRef = useRef<HTMLDivElement | null>(null);

  const [visibleCount, setVisibleCount] = useState<number>(container.totalBoxes);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>("iso");

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const instancedMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const edgeLinesRef = useRef<THREE.LineSegments | null>(null);
  const sortedBoxesRef = useRef(
    [...container.boxes].sort((a, b) => a.loadOrder - b.loadOrder)
  );

  useEffect(() => {
    sortedBoxesRef.current = [...container.boxes].sort(
      (a, b) => a.loadOrder - b.loadOrder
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
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(L / 2, H * 0.48, W / 2);
    controls.update();
    controlsRef.current = controls;

    // Studio lighting
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.85);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(L * 0.8, H * 4.5, W * 3.6);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xfff7ed, 0.35);
    fillLight.position.set(-L * 0.4, H * 2.2, -W * 2.5);
    scene.add(fillLight);

    // Procedural textures
    const wallTex = createCorrugatedWallTexture();
    const floorTex = createWoodFloorTexture();
    const cartonTex = createCartonTexture();

    // Wooden plank container floor
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(L + 0.08, 0.08, W + 0.08),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 })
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

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), corrugatedMat);
    backWall.rotation.y = Math.PI / 2;
    backWall.position.set(-0.01, H / 2, W / 2);
    scene.add(backWall);

    const farSideWall = new THREE.Mesh(new THREE.PlaneGeometry(L, H), corrugatedMat);
    farSideWall.position.set(L / 2, H / 2, -0.01);
    scene.add(farSideWall);

    // Structural container steel rails (warm rust-brown / terracotta marine steel)
    const railMat = new THREE.MeshStandardMaterial({
      color: "#7c3f2c",
      roughness: 0.5,
      metalness: 0.35,
    });
    const railThick = 0.07;

    const addBeam = (sx: number, sy: number, sz: number, px: number, py: number, pz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), railMat);
      m.position.set(px, py, pz);
      scene.add(m);
    };

    // 4 longitudinal rails
    addBeam(L + railThick, railThick, railThick, L / 2, H + railThick / 2, 0);
    addBeam(L + railThick, railThick, railThick, L / 2, H + railThick / 2, W);
    addBeam(L + railThick, railThick, railThick, L / 2, -railThick / 2, 0);
    addBeam(L + railThick, railThick, railThick, L / 2, -railThick / 2, W);
    // 4 corner posts
    addBeam(railThick, H + railThick, railThick, 0, H / 2, 0);
    addBeam(railThick, H + railThick, railThick, 0, H / 2, W);
    addBeam(railThick, H + railThick, railThick, L, H / 2, 0);
    addBeam(railThick, H + railThick, railThick, L, H / 2, W);
    // Top crossbars (back & door header)
    addBeam(railThick, railThick, W + railThick, 0, H + railThick / 2, W / 2);
    addBeam(railThick, railThick * 1.4, W + railThick, L, H + railThick / 2, W / 2);

    // Open double container doors hinged outward on the door end (x = L)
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

    // Far door leaf (swung open 115 deg at z = 0)
    const farDoorPivot = new THREE.Group();
    farDoorPivot.position.set(L, 0, 0);
    const farLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, doorPanelH, doorPanelW),
      doorPanelMat
    );
    farLeaf.position.set(0, doorPanelH / 2, doorPanelW / 2);
    farDoorPivot.add(farLeaf);
    const farRod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, doorPanelH * 0.94, 8), lockBarMat);
    farRod.position.set(0.04, doorPanelH / 2, doorPanelW * 0.7);
    farDoorPivot.add(farRod);
    farDoorPivot.rotation.y = Math.PI * 0.68;
    scene.add(farDoorPivot);

    // Near door leaf (swung open -110 deg at z = W)
    const nearDoorPivot = new THREE.Group();
    nearDoorPivot.position.set(L, 0, W);
    const nearLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, doorPanelH, doorPanelW),
      doorPanelMat
    );
    nearLeaf.position.set(0, doorPanelH / 2, -doorPanelW / 2);
    nearDoorPivot.add(nearLeaf);
    const nearRod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, doorPanelH * 0.94, 8), lockBarMat);
    nearRod.position.set(0.04, doorPanelH / 2, -doorPanelW * 0.7);
    nearDoorPivot.add(nearRod);
    nearDoorPivot.rotation.y = -Math.PI * 0.62;
    scene.add(nearDoorPivot);

    // Corner castings at top back corners
    const cc = container.spec.cornerCasting;
    const ccGeo = new THREE.BoxGeometry(cc.l * SCALE, cc.h * SCALE, cc.w * SCALE);
    const ccMat = new THREE.MeshStandardMaterial({
      color: "#475569",
      roughness: 0.4,
      metalness: 0.5,
    });
    const ccPositions: [number, number, number][] = [
      [(cc.l * SCALE) / 2, H - (cc.h * SCALE) / 2, (cc.w * SCALE) / 2],
      [(cc.l * SCALE) / 2, H - (cc.h * SCALE) / 2, W - (cc.w * SCALE) / 2],
    ];
    for (const [cx, cy, cz] of ccPositions) {
      const m = new THREE.Mesh(ccGeo, ccMat);
      m.position.set(cx, cy, cz);
      scene.add(m);
    }

    // Orange lashing straps when door gap > 100 mm
    if (container.doorGapMm > 100 && container.maxUsedL > 0) {
      const strapX = Math.min(L - 0.04, container.maxUsedL * SCALE + 0.025);
      const strapMat = new THREE.MeshStandardMaterial({ color: "#f97316", roughness: 0.45 });
      for (const hFrac of [0.35, 0.68]) {
        const strapY = Math.min(H * 0.82, container.maxUsedH * SCALE * hFrac);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.055, W * 0.99), strapMat);
        strap.position.set(strapX, strapY, W / 2);
        scene.add(strap);
      }
    }

    // InstancedMesh for all boxes with procedural carton texture
    const boxes = sortedBoxesRef.current;
    const count = boxes.length;
    if (count > 0) {
      const unitGeo = new THREE.BoxGeometry(1, 1, 1);
      const boxMat = new THREE.MeshStandardMaterial({
        map: cartonTex,
        roughness: 0.68,
        metalness: 0.02,
      });
      const instanced = new THREE.InstancedMesh(unitGeo, boxMat, count);
      const dummy = new THREE.Object3D();
      const color = new THREE.Color();

      const edgePositions = new Float32Array(count * 24 * 3);
      let ep = 0;

      for (let i = 0; i < count; i++) {
        const b = boxes[i];
        const sx = Math.max(0.005, b.dx * SCALE - 0.004);
        const sy = Math.max(0.005, b.dy * SCALE - 0.004);
        const sz = Math.max(0.005, b.dz * SCALE - 0.004);
        const px = (b.x + b.dx / 2) * SCALE;
        const py = (b.y + b.dy / 2) * SCALE;
        const pz = (b.z + b.dz / 2) * SCALE;

        dummy.position.set(px, py, pz);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);

        color.set(b.color);
        instanced.setColorAt(i, color);

        const x0 = px - sx / 2, x1 = px + sx / 2;
        const y0 = py - sy / 2, y1 = py + sy / 2;
        const z0 = pz - sz / 2, z1 = pz + sz / 2;
        const segs: [number, number, number, number, number, number][] = [
          [x0, y0, z0, x1, y0, z0], [x1, y0, z0, x1, y0, z1],
          [x1, y0, z1, x0, y0, z1], [x0, y0, z1, x0, y0, z0],
          [x0, y1, z0, x1, y1, z0], [x1, y1, z0, x1, y1, z1],
          [x1, y1, z1, x0, y1, z1], [x0, y1, z1, x0, y1, z0],
          [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0],
          [x1, y0, z1, x1, y1, z1], [x0, y0, z1, x0, y1, z1],
        ];
        for (const [ax, ay, az, bx, by, bz] of segs) {
          edgePositions[ep++] = ax; edgePositions[ep++] = ay; edgePositions[ep++] = az;
          edgePositions[ep++] = bx; edgePositions[ep++] = by; edgePositions[ep++] = bz;
        }
      }

      instanced.instanceMatrix.needsUpdate = true;
      if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
      scene.add(instanced);
      instancedMeshRef.current = instanced;

      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute("position", new THREE.BufferAttribute(edgePositions, 3));
      const edges = new THREE.LineSegments(
        edgeGeo,
        new THREE.LineBasicMaterial({ color: "#0f172a", transparent: true, opacity: 0.22 })
      );
      scene.add(edges);
      edgeLinesRef.current = edges;
    } else {
      instancedMeshRef.current = null;
      edgeLinesRef.current = null;
    }

    // 3D anchor points for floating HTML badges
    const backAnchor = new THREE.Vector3(0, H + 0.35, W * 0.2);
    const doorAnchor = new THREE.Vector3(L, H + 0.3, W * 0.5);
    const gapAnchor = new THREE.Vector3(
      Math.min(L - 0.15, (container.maxUsedL * SCALE + L) / 2),
      0.15,
      W * 0.7
    );
    const projVec = new THREE.Vector3();

    const updateBadgePos = (div: HTMLDivElement | null, anchor: THREE.Vector3) => {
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
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
      updateBadgePos(backLabelRef.current, backAnchor);
      updateBadgePos(doorLabelRef.current, doorAnchor);
      updateBadgePos(gapLabelRef.current, gapAnchor);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!el) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(el);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      wallTex.dispose();
      floorTex.dispose();
      cartonTex.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [container]);

  useEffect(() => {
    const inst = instancedMeshRef.current;
    if (inst) {
      inst.count = Math.max(0, Math.min(visibleCount, container.totalBoxes));
    }
    const edges = edgeLinesRef.current;
    if (edges) {
      edges.geometry.setDrawRange(
        0,
        Math.max(0, Math.min(visibleCount, container.totalBoxes)) * 24
      );
    }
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
      {/* 3D Canvas with 3D-projected floating badges */}
      <div className="relative overflow-hidden rounded-lg border border-[#d6dde6] bg-[#dde4ec]">
        <div ref={mountRef} className="h-[360px] w-full sm:h-[420px]" />

        <div
          ref={backLabelRef}
          className="pointer-events-none absolute left-0 top-0 rounded bg-[#0d1b2a]/90 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-xs"
        >
          VÁCH TRONG
        </div>

        <div
          ref={doorLabelRef}
          className="pointer-events-none absolute left-0 top-0 rounded bg-[#8f3222]/90 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white shadow-xs"
        >
          CỬA CONT
        </div>

        {container.doorGapMm > 80 && (
          <div
            ref={gapLabelRef}
            className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded bg-[#f5c842] px-2.5 py-0.5 text-[11px] font-bold text-[#0d1b2a] shadow-xs"
          >
            Hở {Math.round(container.doorGapMm)} mm, phải chặn hàng
          </div>
        )}
      </div>

      {/* Playback Bar matching XNK Academy */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#f26b1d] px-4 py-1.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#d95b14]"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
          {isPlaying ? "Dừng" : "Chạy"}
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPlaying(false);
            setVisibleCount(container.totalBoxes);
          }}
          title="Hiện toàn bộ"
          className="inline-flex items-center rounded-full border border-[#d9d1c3] bg-white p-1.5 text-[#0d1b2a] hover:bg-stone-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <input
          type="range"
          aria-label="Xếp tới thùng thứ mấy"
          min={0}
          max={container.totalBoxes}
          value={visibleCount}
          onChange={(e) => {
            setIsPlaying(false);
            setVisibleCount(Number(e.target.value));
          }}
          className="h-2 min-w-[140px] flex-1 cursor-pointer accent-[#0d1b2a]"
        />

        <span className="text-xs font-semibold text-[#0d1b2a]">
          đã xếp {visibleCount}/{container.totalBoxes} thùng
        </span>
      </div>

      {/* 4 Quick Camera Presets */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["iso", "Nghiêng"],
            ["side", "Từ hông"],
            ["door", "Từ cửa vô"],
            ["top", "Từ trên"],
          ] as [CameraPreset, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => applyCameraPreset(id)}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
              activePreset === id
                ? "bg-[#0d1b2a] text-white"
                : "border border-[#cfd5dd] bg-white text-[#0d1b2a] hover:bg-stone-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="text-xs leading-relaxed text-slate-600">
        Bấm <strong>Chạy</strong> để coi xếp từng thùng: sát vách trong trước, hàng dưới trước, lấn dần ra cửa.
        Hai khối sắt xám ở góc trên vách trong là cục gù, hàng không chen vô đó được. Kéo để xoay, cuộn để phóng to.
      </p>

      {container.doorGapMm > 80 && (
        <div className="rounded-lg border border-[#ebd79c] bg-[#fef7e0] p-3.5 text-xs leading-relaxed text-[#3d2e08]">
          Xếp xong, mặt hàng ngoài cùng còn cách cửa{" "}
          <strong>{Math.round(container.doorGapMm)} mm</strong>. Phải chặn hàng lại: khe vừa thì chèn túi khí,
          khe rộng thì đừng chèn kín mà đóng thanh chặn hoặc chằng ngay sau mặt hàng ngoài cùng. Không chặn thì xe
          chạy hàng xô, mở cửa hàng đổ ra. Hở bên hông cũng phải chèn. Đai cam trong hình là vẽ minh hoạ.
        </div>
      )}
    </div>
  );
}
