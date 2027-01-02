"use client";

import React, { useEffect, useState } from "react";
import {
  Download,
  Eye,
  FileText,
  Lock,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

interface VaultDocRow {
  id: string;
  title: string;
  docNumber: string | null;
  scope: "EXPORT" | "DOMESTIC";
  docCategory: string;
  counterpartyName: string;
  docDate: string;
  expiryDate: string | null;
  isSensitive: boolean;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  notes: string | null;
}

const CATEGORIES = [
  ["CONTRACT", "Hợp đồng đã ký"],
  ["QUOTATION", "Báo giá"],
  ["PI", "Proforma Invoice (PI)"],
  ["CI", "Commercial Invoice (CI)"],
  ["BL", "Bill of Lading (B/L)"],
  ["CO", "Certificate of Origin (C/O)"],
  ["PHYTO", "Phytosanitary"],
  ["FUMI", "Fumigation"],
  ["CUSTOMS", "Tờ khai Hải quan"],
  ["MSDS", "MSDS / Giám định"],
  ["OTHER", "Chứng từ khác"],
] as const;

export function DocumentsVaultClient() {
  const [docs, setDocs] = useState<VaultDocRow[]>([]);
  const [canWrite, setCanWrite] = useState(false);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [scopeFilter, setScopeFilter] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [counterpartyName, setCounterpartyName] = useState("");
  const [docNumber, setDocNumber] = useState("");
  const [docCategory, setDocCategory] = useState("CONTRACT");
  const [scope, setScope] = useState<"EXPORT" | "DOMESTIC">("EXPORT");
  const [docDate, setDocDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [isSensitive, setIsSensitive] = useState(false);
  const [notes, setNotes] = useState("");

  // Preview modal
  const [previewDoc, setPreviewDoc] = useState<VaultDocRow | null>(null);

  const load = async (
    searchStr = q,
    cat = categoryFilter,
    sc = scopeFilter,
  ) => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (searchStr.trim()) sp.set("q", searchStr.trim());
      if (cat) sp.set("docCategory", cat);
      if (sc) sp.set("scope", sc);
      const res = await apiFetch<{
        documents: VaultDocRow[];
        canWrite: boolean;
      }>(`/api/admin/vault?${sp.toString()}`);
      if (res.ok && res.data) {
        setDocs(res.data.documents || []);
        setCanWrite(res.data.canWrite);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setErr("Vui lòng chọn tệp PDF / ảnh scan / Word / Excel.");
      return;
    }
    setUploading(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("title", title.trim());
      fd.set("counterpartyName", counterpartyName.trim());
      fd.set("docNumber", docNumber.trim());
      fd.set("docCategory", docCategory);
      fd.set("scope", scope);
      fd.set("docDate", docDate);
      fd.set("isSensitive", String(isSensitive));
      fd.set("notes", notes.trim());

      const res = await apiFetch("/api/admin/vault", {
        method: "POST",
        body: fd,
        timeoutMs: 45_000,
      });
      if (!res.ok) {
        setErr(res.error || "Không thể tải chứng từ lên hệ thống.");
        return;
      }
      setUploadOpen(false);
      setFile(null);
      setTitle("");
      setCounterpartyName("");
      setDocNumber("");
      setNotes("");
      setMsg("Đã lưu chứng từ vào Kho chứng từ.");
      await load();
    } finally {
      setUploading(false);
    }
  };

  const [deletingDoc, setDeletingDoc] = useState<VaultDocRow | null>(null);
  const [deletingDocBusy, setDeletingDocBusy] = useState(false);

  const handleDelete = (d: VaultDocRow) => {
    setDeletingDoc(d);
  };

  const confirmDelete = async () => {
    if (!deletingDoc) return;
    const d = deletingDoc;
    setDeletingDocBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ pendingApproval?: boolean; message?: string }>(
        `/api/admin/vault/${d.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        setErr(res.error || "Không thể xóa chứng từ.");
        return;
      }
      if (res.data?.pendingApproval) {
        setMsg(res.data.message || "Đã gửi yêu cầu duyệt xóa cho Admin.");
        return;
      }
      setMsg(`Đã xóa "${d.title}".`);
      await load();
    } finally {
      setDeletingDocBusy(false);
      setDeletingDoc(null);
    }
  };

  const catLabel = (code: string) =>
    CATEGORIES.find(([k]) => k === code)?.[1] || code;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#0d1b2a]">
            Kho Chứng từ Số hóa
          </h1>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#196330]"
          >
            <Upload className="h-3.5 w-3.5" />
            Tải chứng từ lên Kho
          </button>
        )}
      </div>

      {/* Fast Multi-Field Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          load(q, categoryFilter, scopeFilter);
        }}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d5cfc4] bg-white p-3"
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm nhanh theo Tên KH / NCC, Số HĐ, Tiêu đề..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-[#217d3d] focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            load(q, e.target.value, scopeFilter);
          }}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
        >
          <option value="">Tất cả loại chứng từ</option>
          {CATEGORIES.map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
        <select
          value={scopeFilter}
          onChange={(e) => {
            setScopeFilter(e.target.value);
            load(q, categoryFilter, e.target.value);
          }}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
        >
          <option value="">XK & Nội địa</option>
          <option value="EXPORT">Xuất khẩu</option>
          <option value="DOMESTIC">Nội địa</option>
        </select>
        <button
          type="submit"
          className="rounded-lg bg-[#217d3d] px-3.5 py-1.5 text-xs font-semibold text-white"
        >
          Tìm kiếm
        </button>
      </form>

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
          Đang tải Kho chứng từ...
        </div>
      ) : docs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
          Chưa có tệp chứng từ nào khớp bộ lọc.
        </div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="space-y-2.5 md:hidden">
            {docs.map((d) => (
              <div
                key={d.id}
                className="space-y-2.5 rounded-xl border border-[#d5cfc4] bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#217d3d]" />
                    <div className="min-w-0">
                      <div className="line-clamp-2 text-sm font-bold text-[#0d1b2a]">
                        {d.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {d.docNumber ? `Số: ${d.docNumber} · ` : ""}
                        {(d.fileSizeBytes / 1024).toFixed(0)} KB ·{" "}
                        {new Date(d.docDate).toLocaleDateString("vi-VN")}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#eef7f1] px-2 py-0.5 text-[11px] font-semibold text-[#217d3d]">
                    {catLabel(d.docCategory)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-slate-800">
                    {d.counterpartyName}
                  </span>
                  {d.isSensitive && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      <Lock className="h-2.5 w-2.5" /> Bảo mật
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(d)}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 active:bg-slate-100"
                  >
                    <Eye className="h-3.5 w-3.5" /> Xem trước
                  </button>
                  <a
                    href={`/api/admin/vault/${d.id}/file?download=1`}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#217d3d] bg-[#eef7f1] px-3 py-1.5 text-xs font-bold text-[#217d3d]"
                  >
                    <Download className="h-3.5 w-3.5" /> Tải về
                  </a>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => handleDelete(d)}
                      aria-label="Xóa chứng từ"
                      className="inline-flex min-h-[42px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50/50 text-red-600 active:bg-red-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden overflow-x-auto rounded-xl border border-[#d5cfc4] bg-white md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#f5f2ec] text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Chứng từ</th>
                  <th className="px-3 py-2.5 font-semibold">
                    Khách hàng / NCC
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Loại</th>
                  <th className="px-3 py-2.5 font-semibold">Ngày</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e6e1d7]">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-[#fffdf9]">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5 font-bold text-[#0d1b2a]">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#217d3d]" />
                        <span>{d.title}</span>
                        {d.isSensitive && (
                          <span
                            title="Chứng từ bảo mật (ẩn với STAFF)"
                            className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                          >
                            <Lock className="h-2.5 w-2.5" /> Bảo mật
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {d.docNumber ? `Số: ${d.docNumber} · ` : ""}
                        {(d.fileSizeBytes / 1024).toFixed(0)} KB
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-800">
                      {d.counterpartyName}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-[11px] font-semibold text-[#217d3d]">
                        {catLabel(d.docCategory)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                      {new Date(d.docDate).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                          title="Xem trước"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <a
                          href={`/api/admin/vault/${d.id}/file?download=1`}
                          className="rounded border border-[#217d3d] p-1.5 text-[#217d3d] hover:bg-[#eef7f1]"
                          title="Tải về"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            title="Xóa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Tải chứng từ lên"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleUpload} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Chọn tệp (PDF, ảnh scan JPG/PNG/WebP, DOCX, XLSX — tối đa 25 MB) *
            </label>
            <input
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setFile(f);
                if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
              }}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tiêu đề chứng từ *
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="VD: Hợp đồng nguyên tắc 2026 - Lò than Hậu Giang (đã ký)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tên Khách hàng / Nhà cung cấp (dùng để tìm nhanh) *
            </label>
            <input
              value={counterpartyName}
              onChange={(e) => setCounterpartyName(e.target.value)}
              required
              placeholder="VD: Riyadh Shisha & Grill Co."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại chứng từ
              </label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {CATEGORIES.map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phạm vi
              </label>
              <select
                value={scope}
                onChange={(e) =>
                  setScope(e.target.value as "EXPORT" | "DOMESTIC")
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                <option value="EXPORT">Xuất khẩu</option>
                <option value="DOMESTIC">Nội địa</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Số HĐ / B/L / Invoice
              </label>
              <input
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder="VIAG001/2026"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Ngày chứng từ
              </label>
              <input
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isSensitive}
              onChange={(e) => setIsSensitive(e.target.checked)}
            />
            Đánh dấu bảo mật (ẩn khỏi tài khoản Nhân viên STAFF)
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-[#217d3d] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {uploading ? "Đang tải lên..." : "Lưu vào Kho"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Inline Preview Modal (Same-Origin Authenticated Stream) */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || "Xem trước chứng từ"}
        maxWidthClass="max-w-4xl"
      >
        {previewDoc && (
          <div className="space-y-3">
            {previewDoc.mimeType.startsWith("image/") ? (
              <img
                src={`/api/admin/vault/${previewDoc.id}/file`}
                alt={previewDoc.title}
                className="mx-auto max-h-[70vh] rounded-lg object-contain"
              />
            ) : previewDoc.mimeType === "application/pdf" ? (
              <iframe
                src={`/api/admin/vault/${previewDoc.id}/file`}
                title={previewDoc.title}
                className="h-[70vh] w-full rounded-lg border border-slate-200"
              />
            ) : (
              <div className="py-10 text-center text-sm text-slate-600">
                Tệp định dạng Office ({previewDoc.originalFileName}). Bấm nút
                bên dưới để tải về xem.
              </div>
            )}
            <div className="flex justify-end">
              <a
                href={`/api/admin/vault/${previewDoc.id}/file?download=1`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-4 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                Tải về máy
              </a>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deletingDoc)}
        title="Xóa chứng từ"
        message={`Xóa chứng từ "${deletingDoc?.title ?? ""}" khỏi Kho chứng từ?`}
        confirmLabel="Xóa"
        loading={deletingDocBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingDoc(null)}
      />
    </div>
  );
}
