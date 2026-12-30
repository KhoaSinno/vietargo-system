"use client";

import React from "react";
import type { PackedContainer } from "@/engine/types";

interface Container2DViewsProps {
  container: PackedContainer;
}

export function Container2DViews({ container }: Container2DViewsProps) {
  const { spec, blocks } = container;
  const L = spec.innerL;
  const W = spec.innerW;
  const H = spec.innerH;
  const cc = spec.cornerCasting;

  // Scale factors for crisp SVG viewBoxes
  const topScale = 1000 / L; // length = 1000px
  const topW = Math.round(W * topScale);
  const sideH = Math.round(H * topScale);

  const doorScale = 340 / W;
  const doorSvgW = 340;
  const doorSvgH = Math.round(H * doorScale);

  return (
    <div className="space-y-6">
      {/* 1. Top View (Từ trên xuống) */}
      <div>
        <h4 className="mb-1.5 text-sm font-semibold text-slate-800">
          Nhìn từ trên xuống (Dài {(L / 1000).toFixed(2)} m × Rộng{" "}
          {(W / 1000).toFixed(2)} m)
        </h4>
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white p-3">
          <svg
            viewBox={`-2 -2 1004 ${topW + 4}`}
            className="h-auto w-full max-w-[1000px]"
            role="img"
            aria-label="Sơ đồ 2D nhìn từ trên xuống"
          >
            <rect
              x={0}
              y={0}
              width={1000}
              height={topW}
              fill="#f8fafc"
              stroke="#334155"
              strokeWidth={2}
            />
            {blocks.map((b) => {
              const bx = b.x * topScale;
              const bz = b.z * topScale;
              const bw = b.nx * b.dx * topScale;
              const bh = b.nz * b.dz * topScale;
              const showText = bw > 34 && bh > 22;
              return (
                <g key={`top-${b.blockId}`}>
                  <rect
                    x={bx}
                    y={bz}
                    width={Math.max(2, bw)}
                    height={Math.max(2, bh)}
                    fill={b.color}
                    fillOpacity={0.82}
                    stroke="#0f172a"
                    strokeWidth={1}
                  />
                  {showText && (
                    <text
                      x={bx + bw / 2}
                      y={bz + bh / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize={12}
                      fontWeight={700}
                    >
                      {b.totalBoxes} ({b.ny}↑)
                    </text>
                  )}
                </g>
              );
            })}
            {/* Back wall / Door markers */}
            <line
              x1={1000}
              y1={0}
              x2={1000}
              y2={topW}
              stroke="#dc2626"
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          </svg>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Mỗi ô là một khối hàng, con số là tổng số thùng của cả khối (trong
          ngoặc là số lớp chồng). Vạch đỏ nét đứt bên phải là cửa cont.
        </p>
      </div>

      {/* 2. Side View (Từ hông) */}
      <div>
        <h4 className="mb-1.5 text-sm font-semibold text-slate-800">
          Nhìn từ hông (Dài {(L / 1000).toFixed(2)} m × Cao{" "}
          {(H / 1000).toFixed(2)} m)
        </h4>
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white p-3">
          <svg
            viewBox={`-2 -2 1004 ${sideH + 4}`}
            className="h-auto w-full max-w-[1000px]"
            role="img"
            aria-label="Sơ đồ 2D nhìn từ hông"
          >
            <rect
              x={0}
              y={0}
              width={1000}
              height={sideH}
              fill="#f8fafc"
              stroke="#334155"
              strokeWidth={2}
            />
            {blocks.map((b) => {
              const bx = b.x * topScale;
              const bh = b.ny * b.dy * topScale;
              const by = sideH - (b.y + b.ny * b.dy) * topScale;
              const bw = b.nx * b.dx * topScale;
              const showText = bw > 28 && bh > 18;
              return (
                <g key={`side-${b.blockId}`}>
                  <rect
                    x={bx}
                    y={by}
                    width={Math.max(2, bw)}
                    height={Math.max(2, bh)}
                    fill={b.color}
                    fillOpacity={0.82}
                    stroke="#0f172a"
                    strokeWidth={1}
                  />
                  {showText && (
                    <text
                      x={bx + bw / 2}
                      y={by + bh / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize={12}
                      fontWeight={700}
                    >
                      {b.totalBoxes}
                    </text>
                  )}
                </g>
              );
            })}
            {/* Door height limit line */}
            {spec.doorH < H && (
              <g>
                <line
                  x1={0}
                  y1={sideH - spec.doorH * topScale}
                  x2={1000}
                  y2={sideH - spec.doorH * topScale}
                  stroke="#dc2626"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                <text
                  x={992}
                  y={sideH - spec.doorH * topScale - 4}
                  textAnchor="end"
                  fill="#dc2626"
                  fontSize={11}
                  fontWeight={600}
                >
                  cao cửa ({spec.doorH} mm)
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* 3. Front / Door View (Từ cửa vào) */}
      <div>
        <h4 className="mb-1.5 text-sm font-semibold text-slate-800">
          Nhìn từ cửa vào (Rộng {(W / 1000).toFixed(2)} m × Cao{" "}
          {(H / 1000).toFixed(2)} m)
        </h4>
        <div className="inline-block rounded-lg border border-stone-200 bg-white p-3">
          <svg
            viewBox={`-2 -2 ${doorSvgW + 4} ${doorSvgH + 4}`}
            className="h-auto w-[280px] sm:w-[320px]"
            role="img"
            aria-label="Sơ đồ 2D nhìn từ cửa vào"
          >
            <rect
              x={0}
              y={0}
              width={doorSvgW}
              height={doorSvgH}
              fill="#f8fafc"
              stroke="#334155"
              strokeWidth={2}
            />
            {blocks.map((b) => {
              const bz = b.z * doorScale;
              const bw = b.nz * b.dz * doorScale;
              const bh = b.ny * b.dy * doorScale;
              const by = doorSvgH - (b.y + b.ny * b.dy) * doorScale;
              const showText = bw > 26 && bh > 18;
              return (
                <g key={`door-${b.blockId}`}>
                  <rect
                    x={bz}
                    y={by}
                    width={Math.max(2, bw)}
                    height={Math.max(2, bh)}
                    fill={b.color}
                    fillOpacity={0.72}
                    stroke="#0f172a"
                    strokeWidth={1}
                  />
                  {showText && (
                    <text
                      x={bz + bw / 2}
                      y={by + bh / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize={11}
                      fontWeight={700}
                    >
                      {b.totalBoxes}
                    </text>
                  )}
                </g>
              );
            })}
            {/* Two gray corner castings at top corners */}
            <rect
              x={0}
              y={0}
              width={cc.w * doorScale}
              height={cc.h * doorScale}
              fill="#64748b"
              stroke="#334155"
              strokeWidth={1}
            />
            <rect
              x={doorSvgW - cc.w * doorScale}
              y={0}
              width={cc.w * doorScale}
              height={cc.h * doorScale}
              fill="#64748b"
              stroke="#334155"
              strokeWidth={1}
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
