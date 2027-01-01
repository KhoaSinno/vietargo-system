"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  buildActualRowBlocks3D,
  type ActualLoadingRowInput,
} from "@/engine/actual-row-builder";

interface ActualRowLoading3DProps {
  containerType: string;
  charcoalNylonWrap?: boolean;
  rows: ActualLoadingRowInput[];
  /**
   * When true (used on Boss / Internal A4 Print Report), automatically renders
   * a high-DPI snapshot into a static <img> so browser PDF print NEVER outputs
   * a blank canvas and requires ZERO manual capture button.
   */
  autoPrintSnapshot?: boolean;
  heightClass?: string;
}

export function ActualRowLoading3D({
  containerType,
  charcoalNylonWrap = false,
  rows,
  autoPrintSnapshot = false,
  heightClass = "h-[260px]",
}: ActualRowLoading3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [yawDeg, setYawDeg] = useState(-34);
  const [pitchDeg, setPitchDeg] = useState(22);

  const built = useMemo(
    () =>
      buildActualRowBlocks3D({
        containerType,
        charcoalNylonWrap,
        rows,
      }),
    [containerType, charcoalNylonWrap, rows]
  );

  // Build unique SKU legend matching 100% of block colors
  const skuLegend = useMemo(() => {
    const map = new Map<string, { colorHex: string; qty: number; netKg: number }>();
    for (const b of built.blocks) {
      const prev = map.get(b.skuLabel) || { colorHex: b.colorHex, qty: 0, netKg: 0 };
      map.set(b.skuLabel, {
        colorHex: b.colorHex,
        qty: prev.qty + b.qty,
        netKg: prev.netKg + b.netKg,
      });
    }
    return Array.from(map.entries()).map(([label, v]) => ({ label, ...v }));
  }, [built.blocks]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = autoPrintSnapshot ? 1100 : Math.max(320, host.clientWidth || 640);
    const height = autoPrintSnapshot ? 380 : Math.max(220, host.clientHeight || 260);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f8fafc");

    const { lengthMm, widthMm, heightMm } = built.containerDims;
    const scale = 1 / 1000; // meters
    const L = lengthMm * scale;
    const W = widthMm * scale;
    const H = heightMm * scale;
    const usableH = built.usableHeightMm * scale;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    const radius = Math.max(L, W, H) * 1.18;
    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    camera.position.set(
      L * 0.5 + radius * Math.cos(pitch) * Math.sin(yaw),
      H * 0.55 + radius * Math.sin(pitch),
      W * 0.5 + radius * Math.cos(pitch) * Math.cos(yaw)
    );
    camera.lookAt(L * 0.5, H * 0.45, W * 0.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(autoPrintSnapshot ? 2 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.65);
    dirLight.position.set(L * 0.8, H * 2.5, W * 2.2);
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.3);
    fillLight.position.set(-L * 0.5, H * 1.2, -W * 1.5);
    scene.add(fillLight);

    // Container floor
    const floorGeo = new THREE.BoxGeometry(L, 0.04, W);
    const floorMat = new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.9 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(L / 2, -0.02, W / 2);
    scene.add(floorMesh);

    // Container outer wireframe
    const boxGeo = new THREE.BoxGeometry(L, H, W);
    const edges = new THREE.EdgesGeometry(boxGeo);
    const lineMat = new THREE.LineBasicMaterial({ color: "#0d1b2a" });
    const frame = new THREE.LineSegments(edges, lineMat);
    frame.position.set(L / 2, H / 2, W / 2);
    scene.add(frame);

    // Front wall indicator panel (Đầu cont — green tint)
    const frontGeo = new THREE.PlaneGeometry(W, H);
    const frontMat = new THREE.MeshBasicMaterial({
      color: "#217d3d",
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
    });
    const frontWall = new THREE.Mesh(frontGeo, frontMat);
    frontWall.rotation.y = Math.PI / 2;
    frontWall.position.set(0.005, H / 2, W / 2);
    scene.add(frontWall);

    // Charcoal -20cm nylon ceiling guide
    if (charcoalNylonWrap && usableH < H - 0.05) {
      const ceilGeo = new THREE.PlaneGeometry(L, W);
      const ceilMat = new THREE.MeshBasicMaterial({
        color: "#f26b1d",
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
      });
      const ceilPlane = new THREE.Mesh(ceilGeo, ceilMat);
      ceilPlane.rotation.x = Math.PI / 2;
      ceilPlane.position.set(L / 2, usableH, W / 2);
      scene.add(ceilPlane);
    }

    // Actual Row-by-Row Blocks
    const blockGeos: THREE.BufferGeometry[] = [];
    const blockMats: THREE.Material[] = [];

    for (const b of built.blocks) {
      const geo = new THREE.BoxGeometry(
        b.lengthMm * scale,
        b.heightMm * scale,
        b.widthMm * scale
      );
      const mat = new THREE.MeshStandardMaterial({
        color: b.colorHex,
        roughness: 0.55,
        metalness: 0.05,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x * scale, b.y * scale, b.z * scale);
      scene.add(mesh);

      const bEdge = new THREE.EdgesGeometry(geo);
      const bLineMat = new THREE.LineBasicMaterial({ color: "#ffffff" });
      const bLines = new THREE.LineSegments(bEdge, bLineMat);
      bLines.position.copy(mesh.position);
      scene.add(bLines);

      blockGeos.push(geo, bEdge);
      blockMats.push(mat, bLineMat);
    }

    renderer.render(scene, camera);

    if (autoPrintSnapshot) {
      try {
        setSnapshotUrl(renderer.domElement.toDataURL("image/png"));
      } catch {
        // ignore canvas export error
      }
    } else {
      host.innerHTML = "";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      host.appendChild(renderer.domElement);
    }

    return () => {
      floorGeo.dispose();
      floorMat.dispose();
      boxGeo.dispose();
      edges.dispose();
      lineMat.dispose();
      frontGeo.dispose();
      frontMat.dispose();
      blockGeos.forEach((g) => g.dispose());
      blockMats.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [built, charcoalNylonWrap, autoPrintSnapshot, yawDeg, pitchDeg]);

  return (
    <div className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-bold text-[#0d1b2a]">
          Mô hình 3D Thực đóng theo từng Hàng ({containerType} · {built.totalRows} hàng ·{" "}
          {built.totalQty.toLocaleString("vi-VN")} kiện)
        </div>
        {!autoPrintSnapshot && (
          <div className="flex items-center gap-2 text-[11px] text-slate-600">
            <span>Góc nhìn:</span>
            <button
              type="button"
              onClick={() => {
                setYawDeg(-34);
                setPitchDeg(22);
              }}
              className="rounded border border-slate-200 px-2 py-0.5 hover:bg-slate-50"
            >
              3D Chéo
            </button>
            <button
              type="button"
              onClick={() => {
                setYawDeg(0);
                setPitchDeg(4);
              }}
              className="rounded border border-slate-200 px-2 py-0.5 hover:bg-slate-50"
            >
              Nhìn ngang
            </button>
            <button
              type="button"
              onClick={() => {
                setYawDeg(0);
                setPitchDeg(82);
              }}
              className="rounded border border-slate-200 px-2 py-0.5 hover:bg-slate-50"
            >
              Từ trên xuống
            </button>
          </div>
        )}
      </div>

      {/* Canvas / Auto Print Snapshot */}
      <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
        {autoPrintSnapshot && snapshotUrl ? (
          <img
            src={snapshotUrl}
            alt="Mô hình 3D thực đóng theo từng hàng"
            className="h-auto w-full object-contain"
          />
        ) : (
          <div ref={hostRef} className={`w-full ${heightClass}`} />
        )}
        <div className="pointer-events-none absolute bottom-1.5 left-2 rounded bg-[#217d3d]/90 px-2 py-0.5 text-[10px] font-bold text-white">
          ← Đầu cont (Hàng 1)
        </div>
        <div className="pointer-events-none absolute bottom-1.5 right-2 rounded bg-[#0d1b2a]/85 px-2 py-0.5 text-[10px] font-bold text-white">
          Cửa cont (Hàng cuối) →
        </div>
      </div>

      {/* Color-coded SKU Legend */}
      {skuLegend.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
          {skuLegend.map((item) => (
            <div
              key={item.label}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5"
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: item.colorHex }}
              />
              <span className="font-semibold text-slate-800">{item.label}:</span>
              <span className="font-mono font-bold text-[#0d1b2a]">
                {item.qty.toLocaleString("vi-VN")}
              </span>
              <span className="text-slate-500">
                ({Math.round(item.netKg).toLocaleString("vi-VN")} kg)
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
