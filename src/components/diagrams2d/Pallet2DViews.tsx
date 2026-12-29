"use client";

import React from "react";
import type { PalletPlanResult } from "@/engine/pallet-solver";

export function PalletLayerSVG({ result }: { result: PalletPlanResult }) {
  const pL = result.palletSpec.lengthMm;
  const pW = result.palletSpec.widthMm;
  const scale = 320 / Math.max(pL, pW);
  const svgW = Math.round(pL * scale);
  const svgH = Math.round(pW * scale);

  return (
    <div>
      <h3 className="mb-2 text-sm font-bold text-[#0d1b2a]">
        Một lớp trên mặt pallet, nhìn từ trên
      </h3>
      <div className="inline-block rounded-lg border border-[#e9e2d5] bg-white p-3">
        <svg
          viewBox={`-6 -6 ${svgW + 12} ${svgH + 12}`}
          className="h-auto w-[260px] sm:w-[320px]"
          role="img"
          aria-label="Sơ đồ một lớp thùng trên mặt pallet"
        >
          {/* Dashed pallet boundary */}
          <rect
            x={0}
            y={0}
            width={svgW}
            height={svgH}
            fill="#f8fafc"
            stroke="#475569"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
          {result.layerBoxes.map((b) => {
            const x = b.x * scale;
            const y = b.z * scale;
            const w = b.dx * scale;
            const h = b.dz * scale;
            return (
              <g key={b.index}>
                <rect
                  x={x + 1}
                  y={y + 1}
                  width={Math.max(2, w - 2)}
                  height={Math.max(2, h - 2)}
                  fill={b.color}
                  fillOpacity={0.85}
                  stroke="#0f172a"
                  strokeWidth={1.2}
                  rx={2}
                />
                <text
                  x={x + w / 2}
                  y={y + h / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#ffffff"
                  fontSize={14}
                  fontWeight={700}
                >
                  {b.index}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        Nét đứt là mép pallet ({pL.toLocaleString("vi-VN")} × {pW.toLocaleString("vi-VN")} mm). Các lớp giống hệt nhau, chồng{" "}
        <strong>{result.layersPerPallet} lớp</strong>.
      </p>
    </div>
  );
}

export function ContainerFloorPalletsSVG({ result }: { result: PalletPlanResult }) {
  const cL = result.containerSpec.innerL;
  const cW = result.containerSpec.innerW;
  const scale = 900 / cL;
  const svgW = 900;
  const svgH = Math.round(cW * scale);

  const floorOnly = result.floorPalletsLayout.filter((p) => p.tier === 0);

  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-[#e9e2d5] bg-white p-3">
        <svg
          viewBox={`-3 -3 ${svgW + 6} ${svgH + 6}`}
          className="h-auto w-full max-w-[900px]"
          role="img"
          aria-label="Sơ đồ xếp pallet trên sàn container"
        >
          <rect
            x={0}
            y={0}
            width={svgW}
            height={svgH}
            fill="#f8fafc"
            stroke="#334155"
            strokeWidth={2}
          />
          {floorOnly.map((p) => {
            const x = p.x * scale;
            const y = p.z * scale;
            const w = p.dx * scale;
            const h = p.dz * scale;
            return (
              <g key={p.index}>
                <rect
                  x={x}
                  y={y}
                  width={Math.max(4, w)}
                  height={Math.max(4, h)}
                  fill={p.isPartial ? "#5a92b8" : "#d18456"}
                  fillOpacity={0.85}
                  stroke="#0f172a"
                  strokeWidth={1.2}
                  rx={2}
                />
                <text
                  x={x + w / 2}
                  y={y + h / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#ffffff"
                  fontSize={13}
                  fontWeight={700}
                >
                  {p.index}
                </text>
              </g>
            );
          })}
          {/* Door line on right */}
          <line
            x1={svgW}
            y1={0}
            x2={svgW}
            y2={svgH}
            stroke="#dc2626"
            strokeWidth={3}
            strokeDasharray="6 4"
          />
        </svg>
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        Sàn cont {cL.toLocaleString("vi-VN")} × {cW.toLocaleString("vi-VN")} mm nhìn từ trên, vẽ{" "}
        <strong>{floorOnly.length} pallet</strong> trên sàn (vạch đỏ bên phải là cửa cont).
      </p>
    </div>
  );
}
