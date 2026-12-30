"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { PalletPlanInput, PalletPlanResult } from "@/engine/pallet-solver";

interface Pallet3DViewerProps {
  input: PalletPlanInput;
  result: PalletPlanResult;
}

const SCALE = 0.001; // mm -> meters

function createCartonTex(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(15, 23, 42, 0.24)";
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
  return new THREE.CanvasTexture(canvas);
}

function createCorrugatedTex(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#c8cfd8";
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 16) {
    const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, "#b4bcc8");
    grad.addColorStop(0.3, "#dce2ea");
    grad.addColorStop(0.85, "#9ea8b6");
    grad.addColorStop(1, "#b4bcc8");
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 16, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

function buildSlattedPalletGroup(
  pL: number,
  pW: number,
  pH: number,
  isPlastic: boolean
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: isPlastic ? "#3b5978" : "#c79a63",
    roughness: isPlastic ? 0.5 : 0.85,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: isPlastic ? "#2c445c" : "#a87d48",
    roughness: isPlastic ? 0.55 : 0.9,
  });

  const deckH = pH * 0.16;
  const blockH = pH - deckH * 2;

  // Top deck slats (5 planks along L)
  const slats = 5;
  const slatW = (pW / slats) * 0.78;
  for (let i = 0; i < slats; i++) {
    const z = ((i + 0.5) / slats) * pW;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(pL, deckH, slatW), mat);
    plank.position.set(pL / 2, pH - deckH / 2, z);
    group.add(plank);
  }

  // 3 longitudinal bottom runners
  const runnerW = pW * 0.11;
  for (const frac of [0.08, 0.5, 0.92]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(pL, deckH, runnerW), darkMat);
    runner.position.set(pL / 2, deckH / 2, pW * frac);
    group.add(runner);
  }

  // 9 support blocks (3 x 3)
  const bL = pL * 0.12;
  const bW = pW * 0.12;
  for (const fx of [0.08, 0.5, 0.92]) {
    for (const fz of [0.08, 0.5, 0.92]) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(bL, blockH, bW), darkMat);
      blk.position.set(pL * fx, deckH + blockH / 2, pW * fz);
      group.add(blk);
    }
  }

  return group;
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

export const Pallet3DViewer = React.memo(function Pallet3DViewer({
  input,
  result,
}: Pallet3DViewerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<"pallet" | "container">("pallet");

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const width = el.clientWidth || 720;
    const height = el.clientHeight || 390;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#dde4ec");

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;

    // Lighting
    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.85));
    const dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(6, 10, 7);
    scene.add(dir);

    const cartonTex = createCartonTex();
    const wallTex = createCorrugatedTex();
    const isPlastic = input.palletMaterial === "plastic";

    const pL = result.palletSpec.lengthMm * SCALE;
    const pW = result.palletSpec.widthMm * SCALE;
    const pH = input.palletThicknessMm * SCALE;
    const boxH = result.layerBoxH * SCALE;
    const interH = input.interlayerMm * SCALE;

    if (viewMode === "pallet") {
      // Studio floor plane
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.MeshStandardMaterial({ color: "#d5dce4", roughness: 0.95 })
      );
      ground.rotation.x = -Math.PI / 2;
      scene.add(ground);

      const hasPartial =
        result.totalPallets > 0 && result.lastPalletBoxes < result.boxesPerPallet;

      const buildLoadedPallet = (boxCount: number, offsetX: number, offsetZ: number) => {
        const g = new THREE.Group();
        g.position.set(offsetX, 0, offsetZ);
        g.add(buildSlattedPalletGroup(pL, pW, pH, isPlastic));

        const perLayer = result.layerBoxes.length;
        if (perLayer > 0 && boxCount > 0) {
          const unitGeo = new THREE.BoxGeometry(1, 1, 1);
          const boxMat = new THREE.MeshStandardMaterial({
            map: cartonTex,
            roughness: 0.68,
          });
          const inst = new THREE.InstancedMesh(unitGeo, boxMat, boxCount);
          const dummy = new THREE.Object3D();
          const col = new THREE.Color();

          for (let i = 0; i < boxCount; i++) {
            const layerIdx = Math.floor(i / perLayer);
            const lb = result.layerBoxes[i % perLayer];
            const sx = Math.max(0.01, lb.dx * SCALE - 0.004);
            const sy = Math.max(0.01, boxH - 0.004);
            const sz = Math.max(0.01, lb.dz * SCALE - 0.004);
            const px = (lb.x + lb.dx / 2) * SCALE;
            const py = pH + layerIdx * (boxH + interH) + boxH / 2;
            const pz = (lb.z + lb.dz / 2) * SCALE;

            dummy.position.set(px, py, pz);
            dummy.scale.set(sx, sy, sz);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
            col.set(lb.color);
            inst.setColorAt(i, col);
          }
          inst.instanceMatrix.needsUpdate = true;
          if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
          g.add(inst);
        }
        scene.add(g);
      };

      if (hasPartial) {
        buildLoadedPallet(result.boxesPerPallet, 0.25, -pW / 2);
        buildLoadedPallet(result.lastPalletBoxes, -pL - 0.25, -pW / 2);
      } else {
        buildLoadedPallet(result.boxesPerPallet, -pL / 2, -pW / 2);
      }

      const fullH = result.fullPalletHeightMm * SCALE;
      camera.position.set(2.4, Math.max(2.1, fullH * 1.25), 3.0);
      controls.target.set(0, fullH * 0.42, 0);
      controls.update();
    } else {
      // Container view with all placed pallets in Container 1
      const cL = result.containerSpec.innerL * SCALE;
      const cH = result.containerSpec.innerH * SCALE;
      const cW = result.containerSpec.innerW * SCALE;

      // Floor
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(cL + 0.08, 0.08, cW + 0.08),
        new THREE.MeshStandardMaterial({ color: "#c4b092", roughness: 0.88 })
      );
      floor.position.set(cL / 2, -0.04, cW / 2);
      scene.add(floor);

      // Corrugated back & far wall
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTex,
        roughness: 0.6,
        side: THREE.DoubleSide,
      });
      const backW = new THREE.Mesh(new THREE.PlaneGeometry(cW, cH), wallMat);
      backW.rotation.y = Math.PI / 2;
      backW.position.set(-0.01, cH / 2, cW / 2);
      scene.add(backW);

      const farW = new THREE.Mesh(new THREE.PlaneGeometry(cL, cH), wallMat);
      farW.position.set(cL / 2, cH / 2, -0.01);
      scene.add(farW);

      // Container wireframe
      const cage = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(cL, cH, cW)),
        new THREE.LineBasicMaterial({ color: "#7c3f2c" })
      );
      cage.position.set(cL / 2, cH / 2, cW / 2);
      scene.add(cage);

      // Render each pallet in Container 1
      const palletBaseMat = new THREE.MeshStandardMaterial({
        color: isPlastic ? "#3b5978" : "#c79a63",
        roughness: 0.8,
      });
      const cargoMat = new THREE.MeshStandardMaterial({
        map: cartonTex,
        color: "#d18456",
        roughness: 0.65,
      });
      const partialCargoMat = new THREE.MeshStandardMaterial({
        map: cartonTex,
        color: "#5a92b8",
        roughness: 0.65,
      });

      const fullH = result.fullPalletHeightMm * SCALE;
      const cargoHFull = Math.max(0.05, fullH - pH);
      const cargoHPartial = Math.max(0.05, result.lastPalletHeightMm * SCALE - pH);

      for (const pl of result.floorPalletsLayout) {
        const dx = pl.dx * SCALE - 0.01;
        const dz = pl.dz * SCALE - 0.01;
        const baseY = pl.tier * fullH;
        const cx = (pl.x + pl.dx / 2) * SCALE;
        const cz = (pl.z + pl.dz / 2) * SCALE;

        // Pallet base
        const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(dx, pH, dz), palletBaseMat);
        baseMesh.position.set(cx, baseY + pH / 2, cz);
        scene.add(baseMesh);

        // Cargo block on pallet
        const ch = pl.isPartial ? cargoHPartial : cargoHFull;
        const cargoMesh = new THREE.Mesh(
          new THREE.BoxGeometry(dx * 0.98, ch, dz * 0.98),
          pl.isPartial ? partialCargoMat : cargoMat
        );
        cargoMesh.position.set(cx, baseY + pH + ch / 2, cz);
        scene.add(cargoMesh);

        // Crisp outline
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(dx * 0.98, ch, dz * 0.98)),
          new THREE.LineBasicMaterial({ color: "#0f172a", transparent: true, opacity: 0.3 })
        );
        edges.position.copy(cargoMesh.position);
        scene.add(edges);
      }

      camera.position.set(cL * 1.05, cH * 1.85, cW * 3.1);
      controls.target.set(cL / 2, cH * 0.45, cW / 2);
      controls.update();
    }

    let animId = 0;
    let renderRequested = false;

    const renderFrame = () => {
      renderRequested = false;
      renderer.render(scene, camera);
    };

    const requestRender = () => {
      if (!renderRequested) {
        renderRequested = true;
        animId = requestAnimationFrame(renderFrame);
      }
    };

    controls.addEventListener("change", requestRender);
    requestRender();

    const ro = new ResizeObserver(() => {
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
    ro.observe(el);

    return () => {
      cancelAnimationFrame(animId);
      controls.removeEventListener("change", requestRender);
      ro.disconnect();
      controls.dispose();
      disposeSceneResources(scene);
      cartonTex.dispose();
      wallTex.dispose();
      renderer.dispose();
    };
  }, [viewMode, input, result]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setViewMode("pallet")}
          className={`rounded-full px-4 py-1 text-xs font-bold transition ${
            viewMode === "pallet"
              ? "bg-[#0d1b2a] text-white"
              : "border border-[#cfd5dd] bg-white text-[#0d1b2a] hover:bg-stone-100"
          }`}
        >
          Pallet
        </button>
        <button
          type="button"
          onClick={() => setViewMode("container")}
          className={`rounded-full px-4 py-1 text-xs font-bold transition ${
            viewMode === "container"
              ? "bg-[#0d1b2a] text-white"
              : "border border-[#cfd5dd] bg-white text-[#0d1b2a] hover:bg-stone-100"
          }`}
        >
          Cả container
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-[#d6dde6] bg-[#dde4ec]">
        <div ref={mountRef} className="h-[350px] w-full sm:h-[400px]" />
      </div>

      <div className="space-y-0.5 text-xs text-slate-600">
        <p>Kéo để xoay, cuộn chuột hoặc chụm hai ngón để phóng to.</p>
        <p>
          Hình <strong>Pallet</strong> vẽ hai cái: một pallet đầy ({result.boxesPerPallet} thùng) và pallet cuối chưa đầy ({result.lastPalletBoxes} thùng).
        </p>
        <p>
          Hình <strong>Cả container</strong> vẽ cont đầu của đơn: {result.floorPalletsLayout.length} pallet trên sàn {result.containerSpec.shortName}.
        </p>
      </div>
    </div>
  );
});
