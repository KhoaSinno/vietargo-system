"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Download, Printer } from "lucide-react";

interface PrintToolbarProps {
  backHref: string;
  excelHref: string;
  title: string;
}

export function PrintToolbar({ backHref, excelHref, title }: PrintToolbarProps) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e9e2d5] bg-white p-3 print:hidden">
      <div className="flex items-center gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] px-3 py-1.5 text-xs font-bold text-[#0d1b2a] hover:bg-stone-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Quay lại hồ sơ CONT
        </Link>
        <span className="text-sm font-bold text-[#0d1b2a]">{title}</span>
      </div>
      <div className="flex items-center gap-2">
        <a
          href={excelHref}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#217d3d] bg-[#eef7f1] px-4 py-1.5 text-xs font-bold text-[#217d3d] hover:bg-[#217d3d] hover:text-white"
        >
          <Download className="h-3.5 w-3.5" /> Tải Excel (.xlsx)
        </a>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#1a6531]"
        >
          <Printer className="h-3.5 w-3.5" /> In / Lưu PDF A4
        </button>
      </div>
    </div>
  );
}
