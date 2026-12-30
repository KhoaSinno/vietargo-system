"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, UserCheck, UserX } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { ROLE_LABELS_VI, type AppRole } from "@/lib/rbac";

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  isActive: boolean;
  createdAt: string;
}

export function UsersManager() {
  const router = useRouter();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create form
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppRole>("STAFF");
  const [submitting, setSubmitting] = useState(false);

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
    loadUsers(true);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: UserRow }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ email, fullName, password, role }),
      });
      if (!res.ok || !res.data) {
        setError(res.error || "Không thể tạo tài khoản");
        return;
      }
      setUsers((prev) => [res.data!.user, ...prev]);
      setEmail("");
      setFullName("");
      setPassword("");
      setRole("STAFF");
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
      prev.map((row) => (row.id === u.id ? { ...row, isActive: nextActive } : row))
    );
    const res = await apiFetch<{ user: UserRow }>(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ isActive: nextActive }),
    });
    if (res.ok && res.data) {
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? res.data!.user : row))
      );
      router.refresh();
    } else {
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? { ...row, isActive: u.isActive } : row))
      );
      setError(res.error || "Không thể cập nhật trạng thái");
    }
  };

  const handleRoleChange = async (u: UserRow, newRole: AppRole) => {
    setError(null);
    const prevRole = u.role;
    setUsers((prev) =>
      prev.map((row) => (row.id === u.id ? { ...row, role: newRole } : row))
    );
    const res = await apiFetch<{ user: UserRow }>(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok && res.data) {
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? res.data!.user : row))
      );
      router.refresh();
    } else {
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? { ...row, role: prevRole } : row))
      );
      setError(res.error || "Không thể cập nhật quyền");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
          Quản lý Tài khoản &amp; Phân quyền (RBAC)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Chỉ <strong>Super Admin</strong> mới có quyền tạo tài khoản và phân quyền 3 cấp (Super Admin / Admin / Nhân viên).
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {/* Create User Form */}
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-[#e9e2d5] bg-white p-5"
      >
        <h2 className="mb-3 text-sm font-bold text-[#0d1b2a]">Thêm tài khoản mới</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Họ và tên"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            placeholder="email@vietargo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Mật khẩu (≥ 8 ký tự)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AppRole)}
            className="rounded-lg border border-[#d6cfc2] bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="STAFF">{ROLE_LABELS_VI.STAFF}</option>
            <option value="ADMIN">{ROLE_LABELS_VI.ADMIN}</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white hover:bg-[#1a6531] disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {submitting ? "Đang tạo..." : "Tạo tài khoản"}
        </button>
      </form>

      {/* Users Table */}
      <div className="overflow-x-auto rounded-xl border border-[#e9e2d5] bg-white p-5">
        {loading ? (
          <p className="text-sm text-slate-500">Đang tải danh sách...</p>
        ) : users.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có tài khoản nào trong cơ sở dữ liệu.</p>
        ) : (
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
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
                  <td className="py-2.5 pr-3 font-semibold text-[#0d1b2a]">{u.fullName}</td>
                  <td className="px-3 py-2.5 text-slate-600">{u.email}</td>
                  <td className="px-3 py-2.5">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u, e.target.value as AppRole)}
                      className="rounded border border-[#d6cfc2] bg-white px-2 py-1 text-xs font-semibold"
                    >
                      <option value="STAFF">Nhân viên</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </td>
                  <td className="px-3 py-2.5">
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
                  <td className="py-2.5 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(u)}
                      className="rounded-lg border border-[#d6cfc2] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-stone-100"
                    >
                      {u.isActive ? "Khóa" : "Mở khóa"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
