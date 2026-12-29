"use client";

import React, { useEffect, useState } from "react";
import { Plus, UserCheck, UserX } from "lucide-react";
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
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create form
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppRole>("STAFF");
  const [submitting, setSubmitting] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tải danh sách tài khoản");
      } else {
        setUsers(data.users || []);
      }
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, fullName, password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tạo tài khoản");
        return;
      }
      setEmail("");
      setFullName("");
      setPassword("");
      setRole("STAFF");
      await loadUsers();
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (u: UserRow) => {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    if (res.ok) {
      await loadUsers();
    } else {
      const data = await res.json();
      setError(data.error || "Không thể cập nhật trạng thái");
    }
  };

  const handleRoleChange = async (u: UserRow, newRole: AppRole) => {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    });
    if (res.ok) await loadUsers();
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
            <option value="SUPER_ADMIN">{ROLE_LABELS_VI.SUPER_ADMIN}</option>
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
                      <option value="SUPER_ADMIN">Super Admin</option>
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
