"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, KeyRound, Plus, UserCheck, UserX } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { ROLE_LABELS_VI, type AppRole } from "@/lib/rbac";
import { Modal } from "@/components/ui/Modal";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  isActive: boolean;
  createdAt: string;
}

export function UsersManager({ initialUsers }: { initialUsers?: UserRow[] } = {}) {
  const router = useRouter();
  const [users, setUsers] = useState<UserRow[]>(initialUsers ?? []);
  const [loading, setLoading] = useState(!initialUsers);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const resetPwChecks = {
    minLen: resetPassword.length >= 10,
    hasLetter: /[A-Za-z]/.test(resetPassword),
    hasDigit: /[0-9]/.test(resetPassword),
  };
  const isResetPwValid =
    resetPwChecks.minLen && resetPwChecks.hasLetter && resetPwChecks.hasDigit;

  // Create modal + form + realtime validation
  const [createOpen, setCreateOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppRole>("STAFF");
  const [touched, setTouched] = useState({ fullName: false, email: false, password: false });
  const [submitting, setSubmitting] = useState(false);

  const nameError =
    fullName.trim().length < 2 ? "Họ và tên tối thiểu 2 ký tự" : null;
  const emailError = !EMAIL_RE.test(email.trim())
    ? "Email không đúng định dạng (vd: ten@vietargo.com)"
    : null;
  const pwChecks = {
    minLen: password.length >= 10,
    hasLetter: /[A-Za-z]/.test(password),
    hasDigit: /[0-9]/.test(password),
  };
  const passwordError = !pwChecks.minLen
    ? "Mật khẩu tối thiểu 10 ký tự"
    : !pwChecks.hasLetter
      ? "Mật khẩu phải có ít nhất 1 chữ cái"
      : !pwChecks.hasDigit
        ? "Mật khẩu phải có ít nhất 1 chữ số"
        : null;
  const isFormValid = !nameError && !emailError && !passwordError;

  const loadUsers = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ users: UserRow[] }>("/api/admin/users");
      if (!res.ok || !res.data) {
        setError(res.error || "Không thể tải danh sách tài khoản");
      } else {
        setUsers(res.data.users || []);
      }
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    if (initialUsers) return;
    loadUsers(true);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ fullName: true, email: true, password: true });
    if (!isFormValid) return;

    setSubmitting(true);
    setModalError(null);
    try {
      const res = await apiFetch<{ user: UserRow }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          fullName: fullName.trim(),
          password,
          role,
        }),
      });
      if (!res.ok || !res.data) {
        setModalError(res.error || "Không thể tạo tài khoản");
        return;
      }
      setUsers((prev) => [res.data!.user, ...prev]);
      setEmail("");
      setFullName("");
      setPassword("");
      setRole("STAFF");
      setTouched({ fullName: false, email: false, password: false });
      setModalError(null);
      setCreateOpen(false);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (u: UserRow) => {
    setError(null);
    const nextActive = !u.isActive;
    // Optimistic update with automatic rollback on failure
    setUsers((prev) =>
      prev.map((row) =>
        row.id === u.id ? { ...row, isActive: nextActive } : row,
      ),
    );
    const res = await apiFetch<{ user: UserRow }>(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: nextActive }),
    });
    if (res.ok && res.data) {
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? res.data!.user : row)),
      );
      router.refresh();
    } else {
      setUsers((prev) =>
        prev.map((row) =>
          row.id === u.id ? { ...row, isActive: u.isActive } : row,
        ),
      );
      setError(res.error || "Không thể cập nhật trạng thái");
    }
  };

  const handleRoleChange = async (u: UserRow, newRole: AppRole) => {
    setError(null);
    const prevRole = u.role;
    setUsers((prev) =>
      prev.map((row) => (row.id === u.id ? { ...row, role: newRole } : row)),
    );
    const res = await apiFetch<{ user: UserRow }>(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok && res.data) {
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? res.data!.user : row)),
      );
      router.refresh();
    } else {
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? { ...row, role: prevRole } : row)),
      );
      setError(res.error || "Không thể cập nhật quyền");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || !isResetPwValid) return;
    setResetSubmitting(true);
    setResetError(null);
    try {
      const res = await apiFetch<{ user: UserRow }>(
        `/api/admin/users/${resetTarget.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ password: resetPassword }),
        },
      );
      if (!res.ok) {
        setResetError(res.error || "Không thể đặt lại mật khẩu");
        return;
      }
      setToast(
        `Đã đặt lại mật khẩu và đăng xuất các phiên cũ của ${resetTarget.fullName}.`,
      );
      setResetTarget(null);
      setResetPassword("");
    } finally {
      setResetSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
            Quản lý Tài khoản
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cấp và quản lý tài khoản Admin / Nhân viên vận hành.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setModalError(null);
            setTouched({ fullName: false, email: false, password: false });
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#1a6531]"
        >
          <Plus className="h-4 w-4" />
          Thêm tài khoản
        </button>
      </div>

      {toast && (
        <div className="rounded-lg border border-[#cbe3d4] bg-[#eef7f1] px-4 py-3 text-xs font-semibold text-[#1f5c3a]">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {/* Create User Modal Overlay */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Thêm tài khoản mới"
        subtitle="Tạo tài khoản Admin hoặc Nhân viên truy cập hệ thống VietArgo CMS"
      >
        <form onSubmit={handleCreate} noValidate className="space-y-3.5">
          {modalError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
              {modalError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Họ và tên
            </label>
            <input
              type="text"
              placeholder="VD: Nguyễn Văn A"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (!touched.fullName) setTouched((t) => ({ ...t, fullName: true }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                touched.fullName && nameError
                  ? "border-red-400 bg-red-50/40 focus:border-red-500"
                  : "border-[#d6cfc2] focus:border-[#217d3d]"
              }`}
            />
            {touched.fullName && nameError && (
              <p className="mt-1 text-[11px] font-medium text-red-600">{nameError}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Email đăng nhập
            </label>
            <input
              type="email"
              placeholder="email@vietargo.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (!touched.email) setTouched((t) => ({ ...t, email: true }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                touched.email && emailError
                  ? "border-red-400 bg-red-50/40 focus:border-red-500"
                  : "border-[#d6cfc2] focus:border-[#217d3d]"
              }`}
            />
            {touched.email && emailError && (
              <p className="mt-1 text-[11px] font-medium text-red-600">{emailError}</p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Mật khẩu (tối thiểu 10 ký tự, gồm chữ &amp; số)
            </label>
            <input
              type="password"
              placeholder="VD: VietArgo2026"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (!touched.password) setTouched((t) => ({ ...t, password: true }));
              }}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none ${
                touched.password && passwordError
                  ? "border-red-400 bg-red-50/40 focus:border-red-500"
                  : "border-[#d6cfc2] focus:border-[#217d3d]"
              }`}
            />
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              {[
                { ok: pwChecks.minLen, label: "≥ 10 ký tự" },
                { ok: pwChecks.hasLetter, label: "Có chữ cái (A-Z)" },
                { ok: pwChecks.hasDigit, label: "Có chữ số (0-9)" },
              ].map((rule) => (
                <span
                  key={rule.label}
                  className={`inline-flex items-center gap-1 font-semibold ${
                    rule.ok ? "text-[#217d3d]" : "text-slate-400"
                  }`}
                >
                  {rule.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-3.5 w-3.5" />
                  )}
                  {rule.label}
                </span>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Vai trò
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AppRole)}
              className="w-full rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm font-medium focus:border-[#217d3d] focus:outline-none"
            >
              <option value="STAFF">{ROLE_LABELS_VI.STAFF}</option>
              <option value="ACCOUNTANT">{ROLE_LABELS_VI.ACCOUNTANT}</option>
              <option value="ADMIN">{ROLE_LABELS_VI.ADMIN}</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#e9e2d5] pt-3.5">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-full border border-[#d6cfc2] px-4 py-2 text-xs font-bold text-slate-600 hover:bg-stone-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || !isFormValid}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white hover:bg-[#1a6531] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {submitting ? "Đang tạo..." : "Tạo tài khoản"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Users List (Mobile Cards + Desktop Table) */}
      <div className="rounded-xl border border-[#e9e2d5] bg-white p-4 sm:p-5">
        {loading ? (
          <p className="text-sm text-slate-500">Đang tải danh sách...</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-slate-500">
            Chưa có tài khoản nào trong cơ sở dữ liệu.
          </p>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="space-y-2.5 md:hidden">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="space-y-2.5 rounded-lg border border-[#e9e2d5] bg-[#fffbf6]/60 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-[#0d1b2a]">
                        {u.fullName}
                      </div>
                      <div className="truncate text-slate-500">{u.email}</div>
                    </div>
                    {u.isActive ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#eef7f1] px-2 py-0.5 text-[11px] font-bold text-[#217d3d]">
                        <UserCheck className="h-3 w-3" /> Hoạt động
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                        <UserX className="h-3 w-3" /> Đã khóa
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#e9e2d5] pt-2">
                    <select
                      value={u.role}
                      onChange={(e) =>
                        handleRoleChange(u, e.target.value as AppRole)
                      }
                      className="rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs font-semibold"
                    >
                      <option value="STAFF">Nhân viên</option>
                      <option value="ACCOUNTANT">Kế toán</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(u);
                          setResetPassword("");
                          setResetError(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-stone-100"
                      >
                        <KeyRound className="h-3 w-3" /> Đổi MK
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className="rounded-lg border border-[#d6cfc2] bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-stone-100"
                      >
                        {u.isActive ? "Khóa" : "Mở khóa"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e9e2d5] text-xs font-semibold text-slate-500">
                    <th className="py-2 pr-3">Họ tên</th>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Vai trò</th>
                    <th className="px-3 py-2">Trạng thái</th>
                    <th className="py-2 pl-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#0d1b2a]">
                        {u.fullName}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{u.email}</td>
                      <td className="px-3 py-2.5">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(u, e.target.value as AppRole)
                          }
                          className="rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs font-semibold"
                        >
                          <option value="STAFF">Nhân viên</option>
                          <option value="ACCOUNTANT">Kế toán</option>
                          <option value="ADMIN">Admin</option>
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {u.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-xs font-bold text-[#217d3d]">
                            <UserCheck className="h-3 w-3" /> Hoạt động
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                            <UserX className="h-3 w-3" /> Đã khóa
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTarget(u);
                              setResetPassword("");
                              setResetError(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-stone-100"
                          >
                            <KeyRound className="h-3 w-3" /> Đổi MK
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(u)}
                            className="rounded-lg border border-[#d6cfc2] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-stone-100"
                          >
                            {u.isActive ? "Khóa" : "Mở khóa"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => !resetSubmitting && setResetTarget(null)}
        title={`Đặt lại mật khẩu · ${resetTarget?.fullName || ""}`}
        subtitle="Mật khẩu mới sẽ tự động đăng xuất các phiên đăng nhập cũ của tài khoản này"
      >
        <form onSubmit={handleResetPassword} noValidate className="space-y-3.5">
          {resetError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
              {resetError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Mật khẩu mới
            </label>
            <input
              type="password"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              placeholder="VD: VietArgo2026"
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              {[
                { ok: resetPwChecks.minLen, label: "≥ 10 ký tự" },
                { ok: resetPwChecks.hasLetter, label: "Có chữ cái (A-Z)" },
                { ok: resetPwChecks.hasDigit, label: "Có chữ số (0-9)" },
              ].map((rule) => (
                <span
                  key={rule.label}
                  className={`inline-flex items-center gap-1 font-semibold ${
                    rule.ok ? "text-[#217d3d]" : "text-slate-400"
                  }`}
                >
                  {rule.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-3.5 w-3.5" />
                  )}
                  {rule.label}
                </span>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
            <button
              type="button"
              disabled={resetSubmitting}
              onClick={() => setResetTarget(null)}
              className="rounded-full border border-[#d6cfc2] px-4 py-2 text-xs font-bold text-slate-600"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={resetSubmitting || !isResetPwValid}
              className="rounded-full bg-[#217d3d] px-5 py-2 text-xs font-bold text-white hover:bg-[#1a6531] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resetSubmitting ? "Đang lưu..." : "Xác nhận đổi MK"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
