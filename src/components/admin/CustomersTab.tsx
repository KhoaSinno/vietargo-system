"use client";

import React, { useEffect, useState } from "react";
import {
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

export interface CustomerRow {
  id: string;
  companyName: string;
  address: string;
  representativeName: string;
  phone: string;
  customerScope: "EXPORT" | "DOMESTIC";
  country: string | null;
  email: string | null;
  website: string | null;
  taxOrRegNumber: string | null;
  repTitle: string | null;
  repIdCardNo: string | null;
  repIdCardDate: string | null;
  repIdCardPlace: string | null;
  businessRegFirstDate: string | null;
  notes: string | null;
  _count?: { documents: number };
}

export function CustomersTab() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [canExportAll, setCanExportAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState<"ALL" | "EXPORT" | "DOMESTIC">(
    "ALL",
  );
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Form fields
  const [companyName, setCompanyName] = useState("");
  const [address, setAddress] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [phone, setPhone] = useState("");
  const [customerScope, setCustomerScope] = useState<"EXPORT" | "DOMESTIC">(
    "EXPORT",
  );
  const [country, setCountry] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [taxOrRegNumber, setTaxOrRegNumber] = useState("");
  const [repTitle, setRepTitle] = useState("");
  const [repIdCardNo, setRepIdCardNo] = useState("");
  const [repIdCardDate, setRepIdCardDate] = useState("");
  const [repIdCardPlace, setRepIdCardPlace] = useState("");
  const [businessRegFirstDate, setBusinessRegFirstDate] = useState("");
  const [notes, setNotes] = useState("");

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        customers: CustomerRow[];
        canExportAll?: boolean;
      }>("/api/admin/customers");
      if (res.ok && res.data) {
        setCustomers(res.data.customers || []);
        setCanExportAll(Boolean(res.data.canExportAll));
      } else {
        setErr(res.error || "Không tải được danh sách khách hàng.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setModalError(null);
    setCompanyName("");
    setAddress("");
    setRepresentativeName("");
    setPhone("");
    setCustomerScope("EXPORT");
    setCountry("");
    setEmail("");
    setWebsite("");
    setTaxOrRegNumber("");
    setRepTitle("");
    setRepIdCardNo("");
    setRepIdCardDate("");
    setRepIdCardPlace("");
    setBusinessRegFirstDate("");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setEditingId(c.id);
    setModalError(null);
    setCompanyName(c.companyName);
    setAddress(c.address);
    setRepresentativeName(c.representativeName);
    setPhone(c.phone);
    setCustomerScope(c.customerScope);
    setCountry(c.country || "");
    setEmail(c.email || "");
    setWebsite(c.website || "");
    setTaxOrRegNumber(c.taxOrRegNumber || "");
    setRepTitle(c.repTitle || "");
    setRepIdCardNo(c.repIdCardNo || "");
    setRepIdCardDate(c.repIdCardDate || "");
    setRepIdCardPlace(c.repIdCardPlace || "");
    setBusinessRegFirstDate(c.businessRegFirstDate || "");
    setNotes(c.notes || "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (
      !companyName.trim() ||
      !address.trim() ||
      !representativeName.trim() ||
      !phone.trim()
    ) {
      setModalError("Vui lòng nhập đầy đủ 4 trường bắt buộc đánh dấu đỏ (*).");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        companyName: companyName.trim(),
        address: address.trim(),
        representativeName: representativeName.trim(),
        phone: phone.trim(),
        customerScope,
        country: country.trim() || null,
        email: email.trim() || null,
        website: website.trim() || null,
        taxOrRegNumber: taxOrRegNumber.trim() || null,
        repTitle: repTitle.trim() || null,
        repIdCardNo: repIdCardNo.trim() || null,
        repIdCardDate: repIdCardDate.trim() || null,
        repIdCardPlace: repIdCardPlace.trim() || null,
        businessRegFirstDate: businessRegFirstDate.trim() || null,
        notes: notes.trim() || null,
      };
      const res = editingId
        ? await apiFetch(`/api/admin/customers/${editingId}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await apiFetch("/api/admin/customers", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      if (!res.ok) {
        setModalError(res.error || "Không thể lưu khách hàng.");
        return;
      }
      setModalOpen(false);
      setMsg(editingId ? "Đã cập nhật khách hàng." : "Đã thêm khách hàng mới.");
      await loadCustomers();
    } finally {
      setSaving(false);
    }
  };

  const [deletingCustomer, setDeletingCustomer] = useState<CustomerRow | null>(
    null,
  );
  const [deletingCustomerBusy, setDeletingCustomerBusy] = useState(false);

  const handleDelete = (c: CustomerRow) => {
    setDeletingCustomer(c);
  };

  const confirmDelete = async () => {
    if (!deletingCustomer) return;
    const c = deletingCustomer;
    setDeletingCustomerBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await apiFetch(`/api/admin/customers/${c.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setErr(res.error || "Không thể xóa khách hàng.");
        return;
      }
      setMsg(`Đã xóa "${c.companyName}".`);
      await loadCustomers();
    } finally {
      setDeletingCustomerBusy(false);
      setDeletingCustomer(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Loại",
      "Tên công ty",
      "Quốc gia",
      "Người đại diện",
      "Điện thoại",
      "Email",
      "MST/ABN/IEC",
      "Địa chỉ",
    ];
    const rows = filtered.map((c) => [
      c.customerScope === "EXPORT" ? "Xuất khẩu" : "Nội địa",
      c.companyName,
      c.country || "",
      c.representativeName,
      c.phone,
      c.email || "",
      c.taxOrRegNumber || "",
      c.address,
    ]);
    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((r) =>
          r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","),
        )
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vietargo-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = customers.filter((c) => {
    if (scopeFilter !== "ALL" && c.customerScope !== scopeFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.companyName.toLowerCase().includes(q) ||
      c.representativeName.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.country || "").toLowerCase().includes(q) ||
      (c.taxOrRegNumber || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên công ty, đại diện, SĐT, MST..."
              className="w-64 rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-[#217d3d] focus:outline-none"
            />
          </div>
          {(["ALL", "EXPORT", "DOMESTIC"] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setScopeFilter(sc)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                scopeFilter === sc
                  ? "border-[#217d3d] bg-[#eef7f1] text-[#217d3d]"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {sc === "ALL"
                ? "Tất cả"
                : sc === "EXPORT"
                  ? "Xuất khẩu"
                  : "Nội địa"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {canExportAll && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất CSV
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#196330]"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm Khách hàng
          </button>
        </div>
      </div>

      {/* <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700" />
        <span>
          <strong>Bảo mật dữ liệu khách hàng:</strong> Chỉ tài khoản <strong>Admin / Super Admin</strong> mới được xem toàn bộ và xuất danh sách khách hàng. Các trường tùy chọn để trống sẽ tự ẩn khi in Báo giá / PI / CI.
        </span>
      </div> */}

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {err}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">
          Đang tải danh mục khách hàng...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500">
          Chưa có khách hàng nào khớp điều kiện lọc.
        </div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="space-y-2.5 md:hidden">
            {filtered.map((c) => (
              <div
                key={c.id}
                className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0d1b2a]">
                      {c.companyName}
                    </div>
                    {c.address && (
                      <div className="mt-0.5 text-xs text-slate-500">
                        {c.address}
                      </div>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      c.customerScope === "EXPORT"
                        ? "bg-[#eef7f1] text-[#217d3d]"
                        : "bg-sky-50 text-sky-700"
                    }`}
                  >
                    {c.customerScope === "EXPORT"
                      ? `XK${c.country ? ` · ${c.country}` : ""}`
                      : "Nội địa"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#faf6ef] px-2.5 py-2 text-xs">
                  <div>
                    <div className="text-[10px] font-semibold text-slate-500">
                      Đại diện
                    </div>
                    <div className="font-semibold text-slate-800">
                      {c.representativeName || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-slate-500">
                      MST / Reg No
                    </div>
                    <div className="font-mono text-slate-700">
                      {c.taxOrRegNumber || "—"}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {c.phone && (
                    <a
                      href={`tel:${c.phone.replace(/\s+/g, "")}`}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#217d3d] bg-[#eef7f1] px-3 py-1.5 text-xs font-bold text-[#217d3d]"
                    >
                      Gọi {c.phone}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(c.companyName).catch(() => {});
                      setMsg(`Đã sao chép "${c.companyName}"`);
                    }}
                    className="inline-flex min-h-[42px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-100"
                    title="Sao chép tên khách hàng"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="inline-flex min-h-[42px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-100"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
                    aria-label="Xóa khách hàng"
                    className="inline-flex min-h-[42px] min-w-[44px] items-center justify-center rounded-lg border border-red-200 bg-red-50/50 text-red-600 active:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden overflow-x-auto rounded-xl border border-[#e9e2d5] md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#faf6ef] text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Khách hàng</th>
                  <th className="px-3 py-2.5 font-semibold">Phân loại</th>
                  <th className="px-3 py-2.5 font-semibold">Đại diện & SĐT</th>
                  <th className="px-3 py-2.5 font-semibold">MST / Reg No</th>
                  <th className="px-3 py-2.5 text-center font-semibold">
                    Chứng từ
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efe8dc] bg-white">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#fffdf9]">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-[#0d1b2a]">
                        {c.companyName}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {c.address}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          c.customerScope === "EXPORT"
                            ? "bg-[#eef7f1] text-[#217d3d]"
                            : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {c.customerScope === "EXPORT"
                          ? `XK${c.country ? ` · ${c.country}` : ""}`
                          : "Nội địa"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-800">
                        {c.representativeName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.phone}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                      {c.taxOrRegNumber || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-slate-700">
                      {c._count?.documents ?? 0}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(c.companyName).catch(() => {});
                            setMsg(`Đã sao chép "${c.companyName}"`);
                          }}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Sao chép tên khách hàng"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Sửa"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                          title="Xóa"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Cập nhật Khách hàng" : "Thêm Khách hàng mới"}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
          {modalError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {modalError}
            </div>
          )}

          <div className="flex gap-2 text-xs">
            {(["EXPORT", "DOMESTIC"] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setCustomerScope(sc)}
                className={`rounded-lg border px-3 py-1.5 font-semibold ${
                  customerScope === sc
                    ? "border-[#217d3d] bg-[#eef7f1] text-[#217d3d]"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                {sc === "EXPORT"
                  ? "Khách Xuất khẩu (Nước ngoài)"
                  : "Khách / Đối tác Nội địa"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên công ty <span className="text-red-600">*</span>
              </label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Địa chỉ <span className="text-red-600">*</span>
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Người đại diện <span className="text-red-600">*</span>
              </label>
              <input
                value={representativeName}
                onChange={(e) => setRepresentativeName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số điện thoại <span className="text-red-600">*</span>
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Chức vụ đại diện
              </label>
              <input
                value={repTitle}
                onChange={(e) => setRepTitle(e.target.value)}
                placeholder="Director / Giám đốc"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Quốc gia
              </label>
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Australia, Japan, Saudi Arabia..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Email (ẩn nếu trống)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Website (ẩn nếu trống)
              </label>
              <input
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                MST / Giấy phép KD / ABN / IEC (ẩn nếu trống)
              </label>
              <input
                value={taxOrRegNumber}
                onChange={(e) => setTaxOrRegNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {customerScope === "DOMESTIC" && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    CCCD đại diện (HKD nội địa)
                  </label>
                  <input
                    value={repIdCardNo}
                    onChange={(e) => setRepIdCardNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Ngày cấp CCCD (dd/mm/yyyy)
                  </label>
                  <input
                    value={repIdCardDate}
                    onChange={(e) => setRepIdCardDate(e.target.value)}
                    placeholder="05/01/2025"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Nơi cấp CCCD
                  </label>
                  <input
                    value={repIdCardPlace}
                    onChange={(e) => setRepIdCardPlace(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Đăng ký lần đầu (HKD)
                  </label>
                  <input
                    value={businessRegFirstDate}
                    onChange={(e) => setBusinessRegFirstDate(e.target.value)}
                    placeholder="dd/mm/yyyy"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Ghi chú nội bộ
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#217d3d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#196330] disabled:opacity-50"
            >
              {saving
                ? "Đang lưu..."
                : editingId
                  ? "Cập nhật"
                  : "Thêm khách hàng"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingCustomer)}
        title="Xóa khách hàng"
        message={`Xác nhận xóa khách hàng "${deletingCustomer?.companyName ?? ""}"?`}
        confirmLabel="Xóa"
        loading={deletingCustomerBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingCustomer(null)}
      />
    </div>
  );
}
