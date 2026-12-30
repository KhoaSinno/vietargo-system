"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { sanitizeRedirectPath } from "@/lib/csrf";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState({ email: false, password: false });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const emailError = !EMAIL_RE.test(email.trim()) ? "Email không đúng định dạng" : null;
  const passwordError = password.length < 6 ? "Mật khẩu tối thiểu 6 ký tự" : null;
  const isValid = !emailError && !passwordError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (!isValid) return;

    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại");
        return;
      }
      router.push(sanitizeRedirectPath(nextPath, "/admin"));
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto mt-8 max-w-md rounded-xl border border-[#e9e2d5] bg-white p-6 shadow-xs sm:p-8">
      <div className="mb-6 flex flex-col items-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/logo-vietargo.webp"
          alt="Việt Argo — Your Profit Source"
          className="mb-3 h-20 w-auto"
        />
        <h1 className="text-xl font-extrabold text-[#0d1b2a]">
          Đăng nhập VietArgo CMS
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Dành cho Quản trị và Nhân viên vận hành
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (!touched.email) setTouched((t) => ({ ...t, email: true }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              placeholder="admin@vietargo.com"
              className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm focus:outline-none ${
                touched.email && emailError
                  ? "border-red-400 bg-red-50/40 focus:border-red-500"
                  : "border-[#d6cfc2] focus:border-[#217d3d]"
              }`}
            />
          </div>
          {touched.email && emailError && (
            <p className="mt-1 text-[11px] font-medium text-red-600">{emailError}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Mật khẩu
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (!touched.password) setTouched((t) => ({ ...t, password: true }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              placeholder="••••••••"
              className={`w-full rounded-lg border py-2 pl-9 pr-3 text-sm focus:outline-none ${
                touched.password && passwordError
                  ? "border-red-400 bg-red-50/40 focus:border-red-500"
                  : "border-[#d6cfc2] focus:border-[#217d3d]"
              }`}
            />
          </div>
          {touched.password && passwordError && (
            <p className="mt-1 text-[11px] font-medium text-red-600">{passwordError}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading || !isValid}
          className="w-full rounded-full bg-[#217d3d] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#1a6531] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Đang xác thực..." : "Đăng nhập"}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Đang tải...</div>}>
      <LoginForm />
    </Suspense>
  );
}
