"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar } from "lucide-react";

/** Converts ISO YYYY-MM-DD -> Vietnamese dd/mm/yyyy */
export function formatIsoToVN(iso: string | null | undefined): string {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Converts Vietnamese dd/mm/yyyy -> ISO YYYY-MM-DD (or null if invalid/incomplete) */
export function parseVNToIso(vn: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(vn.trim());
  if (!m) return null;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  if (yyyy < 1900 || yyyy > 2100 || mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  const d = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (
    d.getUTCFullYear() !== yyyy ||
    d.getUTCMonth() !== mm - 1 ||
    d.getUTCDate() !== dd
  ) {
    return null;
  }
  return `${String(yyyy).padStart(4, "0")}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

interface DateInputVNProps {
  value: string; // ISO YYYY-MM-DD or ""
  onChange: (isoValue: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Vietnamese dd/mm/yyyy date input with auto-slash typing + native calendar popup button.
 * Always stores & emits standard ISO YYYY-MM-DD for database/API compatibility.
 */
export function DateInputVN({
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
  className = "",
  disabled = false,
}: DateInputVNProps) {
  const [text, setText] = useState<string>(() => formatIsoToVN(value));
  const [invalid, setInvalid] = useState(false);
  const nativeRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setText(formatIsoToVN(value));
    setInvalid(false);
  }, [value]);

  const handleTextChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    setText(formatted);

    if (digits.length === 0) {
      setInvalid(false);
      onChange("");
      return;
    }

    if (digits.length === 8) {
      const iso = parseVNToIso(formatted);
      if (iso) {
        setInvalid(false);
        onChange(iso);
      } else {
        setInvalid(true);
      }
    } else {
      setInvalid(false);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      setInvalid(false);
      onChange("");
      return;
    }
    const iso = parseVNToIso(text);
    if (!iso) {
      setInvalid(true);
    } else {
      setInvalid(false);
      onChange(iso);
    }
  };

  const openPicker = () => {
    if (disabled || !nativeRef.current) return;
    if (typeof nativeRef.current.showPicker === "function") {
      try {
        nativeRef.current.showPicker();
        return;
      } catch {
        // Fallback to focus/click
      }
    }
    nativeRef.current.focus();
    nativeRef.current.click();
  };

  return (
    <div className="relative flex items-center">
      <input
        type="text"
        inputMode="numeric"
        disabled={disabled}
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        maxLength={10}
        className={`w-full rounded-lg border px-2.5 py-1.5 pr-8 text-sm focus:outline-none ${
          invalid
            ? "border-red-400 bg-red-50/40 focus:border-red-500"
            : "border-[#d6cfc2] bg-white focus:border-[#217d3d]"
        } ${className}`}
      />
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ""}
        onChange={(e) => {
          const iso = e.target.value;
          setText(formatIsoToVN(iso));
          setInvalid(false);
          onChange(iso);
        }}
        className="pointer-events-none absolute right-2 h-0 w-0 opacity-0"
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={openPicker}
        title="Chọn ngày trên lịch"
        className="absolute right-2 rounded p-0.5 text-slate-400 hover:text-[#217d3d] disabled:opacity-40"
      >
        <Calendar className="h-4 w-4" />
      </button>
    </div>
  );
}
