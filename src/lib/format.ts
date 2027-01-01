/**
 * Shared pure TypeScript formatting utilities for numbers, currency, and dates.
 * Zero React/DOM/Prisma imports so this module is safe in Server Components,
 * Client Components, Route Handlers, and DOCX/PDF builders.
 */

export function fmt(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtInt(n: number): string {
  if (!Number.isFinite(n)) return "0";
  return Math.round(n).toLocaleString("vi-VN");
}

export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) return "0";
  return Math.round(amount).toLocaleString("vi-VN");
}

export function formatUsd(amount: number, decimals = 2): string {
  if (!Number.isFinite(amount)) return "0.00";
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDateVN(d: Date | string | null | undefined): string {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return "";
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${dt.getFullYear()}`;
}
