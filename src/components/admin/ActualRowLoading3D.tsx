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

/**
 * Reuses the realistic industrial 3D container styling (wooden floor deck,
 * corrugated steel front/side walls, open rear doors with locking bars, studio
 * lighting) from Container3DViewer — without redundant text overlays since the
 * open rear doors make Front vs. Door orientation immediately obvious.
 */
export function ActualRowLoading3D({
  containerType,
  charcoalNylonWrap = false,
  rows,
  autoPrintSnapshot = false,
  heightClass = "h-[280px]",
}: ActualRowLoading3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [yawDeg, setYawDeg] = useState(-38);
  const [pitchDeg, setPitchDeg] = useState(21);

  const built = useMemo(
    () =>
      buildActualRowBlocks3D({
        containerType,
        charcoalNylonWrap,
        rows,
      }),
    [containerType, charcoalNylonWrap, rows]
  );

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

    const width = autoPrintSnapshot ? 1200 : Math.max(320, host.clientWidth || 680);
    const height = autoPrintSnapshot ? 420 : Math.max(240, host.clientHeight || 280);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f6f4ef");

    const { lengthMm, widthMm, heightMm } = built.containerDims;
    const scale = 1 / 1000;
    const L = lengthMm * scale;
    const W = widthMm * scale;
    const H = heightMm * scale;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    const radius = Math.max(L, W, H) * 1.15;
    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    camera.position.set(
      L * 0.52 + radius * Math.cos(pitch) * Math.sin(yaw),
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

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(obj: T): T => {
      disposables.push(obj);
      return obj;
    };

    // Studio lighting matching Container3DViewer
    scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.8);
    keyLight.position.set(L * 0.9, H * 2.8, W * 2.4);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.35);
    rimLight.position.set(-L * 0.6, H * 1.5, -W * 1.6);
    scene.add(rimLight);

    // 1. Industrial Wooden Container Floor Deck
    const floorGeo = track(new THREE.BoxGeometry(L + 0.08, 0.08, W + 0.08));
    const floorMat = track(
      new THREE.MeshStandardMaterial({ color: "#b68b5d", roughness: 0.88 })
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(L / 2, -0.04, W / 2);
    scene.add(floorMesh);

    // 2. Corrugated Steel Shell (Front closed wall + Back side wall translucent green-slate)
    const wallMat = track(
      new THREE.MeshStandardMaterial({
        color: "#1f5e28",
        roughness: 0.65,
        metalness: 0.25,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      })
    );

    // Closed Front Wall (x = 0)
    const frontGeo = track(new THREE.BoxGeometry(0.05, H, W + 0.06));
    const frontSolidMat = track(
      new THREE.MeshStandardMaterial({
        color: "#1f5e28",
        roughness: 0.6,
        metalness: 0.3,
        transparent: true,
        opacity: 0.72,
      })
    );
    const frontMesh = new THREE.Mesh(frontGeo, frontSolidMat);
    frontMesh.position.set(-0.025, H / 2, W / 2);
    scene.add(frontMesh);

    // Back Side Wall (z = 0) with vertical ribs for corrugated steel realism
    const backWallGeo = track(new THREE.PlaneGeometry(L, H));
    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(L / 2, H / 2, -0.01);
    scene.add(backWall);

    const ribGeo = track(new THREE.BoxGeometry(0.04, H, 0.03));
    const ribMat = track(
      new THREE.MeshStandardMaterial({
        color: "#184c20",
        transparent: true,
        opacity: 0.35,
      })
    );
    const ribCount = Math.max(8, Math.floor(L * 2));
    for (let i = 1; i < ribCount; i++) {
      const rib = new THREE.Mesh(ribGeo, ribMat);
      rib.position.set((L / ribCount) * i, H / 2, -0.02);
      scene.add(rib);
    }

    // Steel structural corner posts & top rails (frame)
    const frameGeo = track(new THREE.BoxGeometry(L + 0.06, H + 0.04, W + 0.06));
    const frameEdges = track(new THREE.EdgesGeometry(frameGeo));
    const frameMat = track(new THREE.LineBasicMaterial({ color: "#143d1a" }));
    const frameLines = new THREE.LineSegments(frameEdges, frameMat);
    frameLines.position.set(L / 2, H / 2, W / 2);
    scene.add(frameLines);

    // 3. Open Rear Container Doors at x = L (makes Door End unmistakably obvious!)
    const doorW = W / 2 - 0.02;
    const doorGeo = track(new THREE.BoxGeometry(0.04, H, doorW));
    const doorMat = track(
      new THREE.MeshStandardMaterial({
        color: "#1f5e28",
        roughness: 0.55,
        metalness: 0.3,
        transparent: true,
        opacity: 0.78,
      })
    );
    const lockBarGeo = track(new THREE.CylinderGeometry(0.018, 0.018, H * 0.92, 8));
    const lockBarMat = track(
      new THREE.MeshStandardMaterial({ color: "#cbd5e1", metalness: 0.8, roughness: 0.25 })
    );

    // Left rear door swung open outward
    const leftDoorGroup = new THREE.Group();
    leftDoorGroup.position.set(L, H / 2, 0);
    leftDoorGroup.rotation.y = -Math.PI * 0.62;
    const leftDoor = new THREE.Mesh(doorGeo, doorMat);
    leftDoor.position.set(0, 0, doorW / 2);
    leftDoorGroup.add(leftDoor);
    const leftBar = new THREE.Mesh(lockBarGeo, lockBarMat);
    leftBar.position.set(0.03, 0, doorW * 0.72);
    leftDoorGroup.add(leftBar);
    scene.add(leftDoorGroup);

    // Right rear door swung open outward
    const rightDoorGroup = new THREE.Group();
    rightDoorGroup.position.set(L, H / 2, W);
    rightDoorGroup.rotation.y = Math.PI * 0.62;
    const rightDoor = new THREE.Mesh(doorGeo, doorMat);
    rightDoor.position.set(0, 0, -doorW / 2);
    rightDoorGroup.add(rightDoor);
    const rightBar = new THREE.Mesh(lockBarGeo, lockBarMat);
    rightBar.position.set(0.03, 0, -doorW * 0.72);
    rightDoorGroup.add(rightBar);
    scene.add(rightDoorGroup);

    // 4. Actual Row-by-Row Cargo Blocks (matching 100% of SKU colors)
    for (const b of built.blocks) {
      const geo = track(
        new THREE.BoxGeometry(b.lengthMm * scale, b.heightMm * scale, b.widthMm * scale)
      );
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: b.colorHex,
          roughness: 0.58,
          metalness: 0.04,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x * scale, b.y * scale, b.z * scale);
      scene.add(mesh);

      const bEdge = track(new THREE.EdgesGeometry(geo));
      const bLineMat = track(new THREE.LineBasicMaterial({ color: "#ffffff" }));
      const bLines = new THREE.LineSegments(bEdge, bLineMat);
      bLines.position.copy(mesh.position);
      scene.add(bLines);
    }

    renderer.render(scene, camera);

    if (autoPrintSnapshot) {
      try {
        setSnapshotUrl(renderer.domElement.toDataURL("image/png"));
      } catch {
        // ignore
      }
    } else {
      host.innerHTML = "";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      host.appendChild(renderer.domElement);
    }

    return () => {
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [built, autoPrintSnapshot, yawDeg, pitchDeg]);

  return (
    <div className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-bold text-[#0d1b2a]">
          Mô hình 3D Thực đóng ({containerType} · {built.totalRows} hàng ·{" "}
          {built.totalQty.toLocaleString("vi-VN")} kiện)
        </div>
        {!autoPrintSnapshot && (
          <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
            <button
              type="button"
              onClick={() => {
                setYawDeg(-38);
                setPitchDeg(21);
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

      {/* Clean 3D Canvas / Auto Print Snapshot (NO redundant Đầu/Cửa overlay text) */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-[#f6f4ef]">
        {autoPrintSnapshot && snapshotUrl ? (
          <img
            src={snapshotUrl}
            alt="Mô hình 3D thực đóng container"
            className="h-auto w-full object-contain"
          />
        ) : (
          <div ref={hostRef} className={`w-full ${heightClass}`} />
        )}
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
