"use client";

import React, { useEffect, useState } from "react";

/** Removes leading zeros like "060" -> "60", "000" -> "0", preserving "0.5" */
export function stripLeadingZeros(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  return s.replace(/^0+(?=\d)/, "");
}

function formatWithThousands(intPart: string, sep: string): string {
  const clean = stripLeadingZeros(intPart);
  if (!clean) return "";
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** Formats numeric value for live display in VND (1.500.000) or USD (1,250.5) */
export function formatCurrencyInput(value: number, currency: "VND" | "USD"): string {
  if (!Number.isFinite(value) || value === 0) return "";
  if (currency === "VND") {
    return formatWithThousands(String(Math.round(Math.abs(value))), ".");
  }
  const fixed = Number(Math.abs(value).toFixed(2)).toString();
  const [intPart, decPart] = fixed.split(".");
  const formattedInt = formatWithThousands(intPart || "0", ",");
  return decPart !== undefined ? `${formattedInt || "0"}.${decPart}` : formattedInt;
}

interface CurrencyInputProps {
  value: number;
  currency: "VND" | "USD";
  onChange: (value: number) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Real-time formatted VND / USD money input:
 * - Cleans leading zeros ("060" -> "60")
 * - Formats live while typing: VND uses "." thousands (1.500.000), USD uses "," thousands & "." decimal (1,250.50)
 */
export function CurrencyInput({
  value,
  currency,
  onChange,
  placeholder,
  className = "",
  disabled = false,
}: CurrencyInputProps) {
  const [text, setText] = useState<string>(() => formatCurrencyInput(value, currency));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatCurrencyInput(value, currency));
    }
  }, [value, currency, focused]);

  const handleChange = (raw: string) => {
    if (currency === "VND") {
      const digits = stripLeadingZeros(raw.replace(/\D/g, ""));
      if (!digits) {
        setText("");
        onChange(0);
        return;
      }
      const num = parseInt(digits, 10);
      setText(formatWithThousands(digits, "."));
      onChange(Number.isFinite(num) ? num : 0);
      return;
    }

    // USD: allow digits and single decimal dot (up to 2 decimals)
    const stripped = raw.replace(/,/g, "").replace(/[^0-9.]/g, "");
    const parts = stripped.split(".");
    const intRaw = stripLeadingZeros(parts[0] || "");
    const hasDot = parts.length > 1;
    const decRaw = hasDot ? parts.slice(1).join("").slice(0, 2) : "";

    if (!intRaw && !hasDot) {
      setText("");
      onChange(0);
      return;
    }

    const formattedInt = intRaw ? formatWithThousands(intRaw, ",") : "0";
    const nextText = hasDot ? `${formattedInt}.${decRaw}` : formattedInt;
    setText(nextText);

    const parsed = parseFloat(`${intRaw || "0"}${hasDot ? `.${decRaw}` : ""}`);
    onChange(Number.isFinite(parsed) ? parsed : 0);
  };

  return (
    <input
      type="text"
      inputMode={currency === "VND" ? "numeric" : "decimal"}
      disabled={disabled}
      value={text}
      placeholder={placeholder ?? (currency === "VND" ? "0" : "0.00")}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(formatCurrencyInput(value, currency));
      }}
      onChange={(e) => handleChange(e.target.value)}
      className={className}
    />
  );
}

interface CleanNumberInputProps {
  value: number;
  onChange: (value: number) => void;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Clean numeric input that never leaves ugly leading zeros like "060"
 * and lets users clear & type smoothly without getting stuck on "0".
 */
export function CleanNumberInput({
  value,
  onChange,
  allowDecimal = false,
  min = 0,
  max,
  placeholder = "0",
  className = "",
  disabled = false,
}: CleanNumberInputProps) {
  const [text, setText] = useState<string>(() => (value === 0 ? "" : String(value)));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(value === 0 ? "" : String(value));
    }
  }, [value, focused]);

  const handleChange = (raw: string) => {
    if (!allowDecimal) {
      const digits = stripLeadingZeros(raw.replace(/\D/g, ""));
      if (!digits) {
        setText("");
        onChange(0);
        return;
      }
      let num = parseInt(digits, 10);
      if (max !== undefined && num > max) num = max;
      if (num < min) num = min;
      setText(String(num));
      onChange(num);
      return;
    }

    const cleaned = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
    const parts = cleaned.split(".");
    const intRaw = stripLeadingZeros(parts[0] || "");
    const hasDot = parts.length > 1;
    const decRaw = hasDot ? parts.slice(1).join("").slice(0, 3) : "";

    if (!intRaw && !hasDot) {
      setText("");
      onChange(0);
      return;
    }

    const nextText = hasDot ? `${intRaw || "0"}.${decRaw}` : intRaw;
    let num = parseFloat(nextText);
    if (!Number.isFinite(num)) num = 0;
    if (max !== undefined && num > max) {
      num = max;
      setText(String(num));
    } else {
      setText(nextText);
    }
    onChange(num < min ? min : num);
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? "decimal" : "numeric"}
      disabled={disabled}
      value={text}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        setText(value === 0 ? "" : String(value));
      }}
      onChange={(e) => handleChange(e.target.value)}
      className={className}
    />
  );
}
