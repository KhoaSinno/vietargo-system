"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Eye,
  FileCheck2,
  FileText,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import {
  INITIAL_VAULT_DOCUMENTS,
  VAULT_CATEGORY_LABELS,
  type VaultCategory,
  type VaultDocumentDemo,
} from "@/lib/phase9-demo-data";

const STORAGE_KEY = "vietargo_phase9_vault_v1";

function formatFileSize(kb: number): string {
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

export function DocumentsVaultDemo({
  canManageSensitive,
  uploaderName,
}: {
  canManageSensitive: boolean;
  uploaderName: string;
}) {
  const [docs, setDocs] = useState<VaultDocumentDemo[]>(
    INITIAL_VAULT_DOCUMENTS,
  );
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState<"ALL" | VaultCategory>("ALL");
  const [scopeFilter, setScopeFilter] = useState<
    "ALL" | "SHIPMENT" | "COMPANY"
  >("ALL");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<VaultDocumentDemo | null>(null);

  // Upload form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<VaultCategory>("BILL_OF_LADING");
  const [shipmentCode, setShipmentCode] = useState("VA-2026-DEMO-01");
  const [partnerName, setPartnerName] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileSizeKb, setFileSizeKb] = useState(420);
  const [expiresAt, setExpiresAt] = useState("");
  const [isSensitive, setIsSensitive] = useState(false);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) setDocs(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const persist = (next: VaultDocumentDemo[]) => {
    setDocs(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const visibleDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((d) => {
      if (d.isSensitive && !canManageSensitive) return false;
      if (catFilter !== "ALL" && d.category !== catFilter) return false;
      if (scopeFilter === "SHIPMENT" && !d.shipmentCode) return false;
      if (scopeFilter === "COMPANY" && d.shipmentCode) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.partnerName.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        (d.shipmentCode || "").toLowerCase().includes(q)
      );
    });
  }, [docs, canManageSensitive, catFilter, scopeFilter, query]);

  const expiringDocs = useMemo(
    () =>
      docs.filter((d) => d.expiresAt && (!d.isSensitive || canManageSensitive)),
    [docs, canManageSensitive],
  );

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, "0");
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const yyyy = today.getFullYear();

    const newDoc: VaultDocumentDemo = {
      id: `doc-${Date.now()}`,
      title: title.trim(),
      category,
      shipmentCode: shipmentCode.trim() || null,
      partnerName: partnerName.trim() || "VietArgo",
      fileName: fileName.trim() || `${category.toLowerCase()}-${dd}${mm}.pdf`,
      fileSizeKb,
      uploadedAt: `${dd}/${mm}/${yyyy}`,
      uploadedBy: uploaderName,
      expiresAt: expiresAt.trim() || null,
      isSensitive: canManageSensitive ? isSensitive : false,
      notes: notes.trim(),
    };
    persist([newDoc, ...docs]);
    setTitle("");
    setPartnerName("");
    setFileName("");
    setExpiresAt("");
    setNotes("");
    setIsSensitive(false);
    setUploadOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#0d1b2a]">
              Kho Chứng từ &amp; Hợp đồng
            </h1>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              Bản Demo · Phase 9
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => persist(INITIAL_VAULT_DOCUMENTS)}
            className="inline-flex items-center gap-1 rounded-full border border-[#d6cfc2] bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-stone-50"
            title="Khôi phục dữ liệu demo mặc định"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Khôi phục mẫu
          </button>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#217d3d] px-4 py-2 text-xs font-bold text-white hover:bg-[#1a6531]"
          >
            <Plus className="h-4 w-4" /> Tải lên chứng từ
          </button>
        </div>
      </div>

      {/* Expiring Docs Alert */}
      {expiringDocs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>
                {expiringDocs.length} hồ sơ có thời hạn cần theo dõi:
              </strong>{" "}
              {expiringDocs
                .map((d) => `${d.title} (hết hạn ${d.expiresAt})`)
                .join(" · ")}
            </span>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-white p-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên chứng từ, mã lô CONT, đối tác, tên file..."
              className="w-full rounded-lg border border-[#d6cfc2] bg-[#fffbf6] py-1.5 pl-9 pr-3 text-xs font-medium focus:border-[#217d3d] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-full border border-[#d6cfc2] bg-[#fffbf6] p-0.5 text-xs">
            {(
              [
                ["ALL", "Tất cả"],
                ["SHIPMENT", "Theo lô CONT"],
                ["COMPANY", "Hồ sơ công ty / NCC"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setScopeFilter(id)}
                className={`rounded-full px-3 py-1 font-bold transition ${
                  scopeFilter === id
                    ? "bg-[#0d1b2a] text-white"
                    : "text-slate-600 hover:text-[#0d1b2a]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button
            type="button"
            onClick={() => setCatFilter("ALL")}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
              catFilter === "ALL"
                ? "bg-[#217d3d] text-white"
                : "border border-[#e9e2d5] bg-[#fffbf6] text-slate-600"
            }`}
          >
            Tất cả loại ({visibleDocs.length})
          </button>
          {(Object.keys(VAULT_CATEGORY_LABELS) as VaultCategory[]).map(
            (cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                  catFilter === cat
                    ? "bg-[#217d3d] text-white"
                    : "border border-[#e9e2d5] bg-[#fffbf6] text-slate-600 hover:border-[#217d3d]"
                }`}
              >
                {VAULT_CATEGORY_LABELS[cat]}
              </button>
            ),
          )}
        </div>
      </div>

      {/* Document List: Mobile Cards + Desktop Table */}
      {visibleDocs.length === 0 ? (
        <div className="rounded-xl border border-[#e9e2d5] bg-white p-8 text-center text-xs text-slate-500">
          Không tìm thấy chứng từ nào khớp bộ lọc.
        </div>
      ) : (
        <>
          <div className="space-y-2.5 md:hidden">
            {visibleDocs.map((d) => (
              <div
                key={d.id}
                className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-[#0d1b2a]">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#217d3d]" />
                      <span className="truncate">{d.title}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {d.partnerName} · {d.fileName} (
                      {formatFileSize(d.fileSizeKb)})
                    </div>
                  </div>
                  {d.isSensitive && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      <Lock className="h-2.5 w-2.5" /> Mật
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-[10px] font-bold text-[#1f5c3a]">
                    {VAULT_CATEGORY_LABELS[d.category]}
                  </span>
                  {d.shipmentCode && (
                    <span className="rounded-full bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-900">
                      {d.shipmentCode}
                    </span>
                  )}
                  {d.expiresAt && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      Hạn: {d.expiresAt}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-stone-100 pt-2">
                  <span className="text-[11px] text-slate-500">
                    {d.uploadedAt} · {d.uploadedBy}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(d)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] px-2.5 py-1 font-bold text-[#0d1b2a]"
                    >
                      <Eye className="h-3 w-3" /> Xem
                    </button>
                    {canManageSensitive && (
                      <button
                        type="button"
                        onClick={() =>
                          persist(docs.filter((x) => x.id !== d.id))
                        }
                        className="rounded-lg border border-red-200 p-1 text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-[#e9e2d5] bg-white md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#e9e2d5] bg-[#fffbf6] font-bold text-slate-600">
                  <th className="px-4 py-3">Tên chứng từ / File</th>
                  <th className="px-3 py-3">Loại chứng từ</th>
                  <th className="px-3 py-3">Lô CONT / Đối tác</th>
                  <th className="px-3 py-3">Ngày tải / Hết hạn</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visibleDocs.map((d) => (
                  <tr key={d.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-bold text-[#0d1b2a]">
                        <FileCheck2 className="h-4 w-4 shrink-0 text-[#217d3d]" />
                        <span>{d.title}</span>
                        {d.isSensitive && (
                          <span
                            title="Chứng từ bảo mật — chỉ Admin/Super Admin xem được"
                            className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900"
                          >
                            <Lock className="h-2.5 w-2.5" /> Admin
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {d.fileName} · {formatFileSize(d.fileSizeKb)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">
                      <span className="rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#1f5c3a]">
                        {VAULT_CATEGORY_LABELS[d.category]}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {d.shipmentCode ? (
                        <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-bold text-sky-900">
                          {d.shipmentCode}
                        </span>
                      ) : (
                        <span className="rounded bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          Hồ sơ công ty
                        </span>
                      )}
                      <div className="mt-0.5 text-[11px] text-slate-600">
                        {d.partnerName}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[11px]">
                      <div className="font-semibold text-slate-700">
                        {d.uploadedAt}
                      </div>
                      {d.expiresAt ? (
                        <div className="font-bold text-amber-700">
                          Hết hạn: {d.expiresAt}
                        </div>
                      ) : (
                        <div className="text-slate-400">{d.uploadedBy}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc2] px-2.5 py-1.5 font-bold text-[#0d1b2a] hover:bg-stone-100"
                        >
                          <Eye className="h-3.5 w-3.5" /> Chi tiết
                        </button>
                        {canManageSensitive && (
                          <button
                            type="button"
                            onClick={() =>
                              persist(docs.filter((x) => x.id !== d.id))
                            }
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            title="Xóa chứng từ"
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

      {/* Upload Modal (Demo) */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Tải lên chứng từ xuất khẩu (Demo)"
        subtitle="Bản demo lưu tạm trên trình duyệt — bản chính thức sẽ lưu Private Cloudflare R2 + Signed URL 5 phút"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-bold text-slate-600">
              Tên chứng từ *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: C/O Form E — Lô Dubai 02/2027"
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-600">
                Loại chứng từ
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VaultCategory)}
                className="w-full rounded-lg border border-[#d6cfc2] bg-white px-2.5 py-2 text-sm"
              >
                {(Object.keys(VAULT_CATEGORY_LABELS) as VaultCategory[]).map(
                  (k) => (
                    <option key={k} value={k}>
                      {VAULT_CATEGORY_LABELS[k]}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">
                Gắn mã lô CONT (để trống = Hồ sơ công ty)
              </label>
              <input
                type="text"
                value={shipmentCode}
                onChange={(e) => setShipmentCode(e.target.value)}
                placeholder="VD: VA-2026-DEMO-01"
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold text-slate-600">
                Đối tác / Cơ quan cấp
              </label>
              <input
                type="text"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                placeholder="VD: VCCI / Maersk / Lò Trà Vinh"
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-600">
                Ngày hết hạn (tuỳ chọn — dd/mm/yyyy)
              </label>
              <input
                type="text"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                placeholder="VD: 30/06/2027"
                className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-600">
              Chọn file (PDF / DOCX / XLSX / Ảnh scan)
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#d6cfc2] bg-[#fffbf6] p-3 text-slate-600 hover:border-[#217d3d]">
              <Upload className="h-4 w-4 text-[#217d3d]" />
              <span className="font-semibold">
                {fileName
                  ? `${fileName} (${formatFileSize(fileSizeKb)})`
                  : "Bấm chọn file từ máy tính..."}
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,image/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setFileName(f.name);
                    setFileSizeKb(Math.max(1, Math.round(f.size / 1024)));
                  }
                }}
              />
            </label>
          </div>

          <div>
            <label className="mb-1 block font-bold text-slate-600">
              Ghi chú
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Số tờ khai, số B/L hoặc ghi chú gửi bản gốc..."
              className="w-full rounded-lg border border-[#d6cfc2] px-3 py-2 text-sm"
            />
          </div>

          {canManageSensitive && (
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-amber-900">
              <input
                type="checkbox"
                checked={isSensitive}
                onChange={(e) => setIsSensitive(e.target.checked)}
                className="h-4 w-4 accent-[#217d3d]"
              />
              Đánh dấu chứng từ mật (ẩn với Nhân viên thường)
            </label>
          )}

          <div className="flex justify-end gap-2 border-t border-[#e9e2d5] pt-3">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-full border border-[#d6cfc2] px-4 py-2 font-bold text-slate-600"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-full bg-[#217d3d] px-5 py-2 font-bold text-white hover:bg-[#1a6531]"
            >
              <Upload className="h-3.5 w-3.5" /> Lưu vào kho
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview Metadata Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || ""}
        subtitle={
          previewDoc
            ? `${VAULT_CATEGORY_LABELS[previewDoc.category]} · ${previewDoc.fileName}`
            : ""
        }
      >
        {previewDoc && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-[#fffbf6] p-3">
              <div>
                <span className="text-slate-500">Mã lô CONT:</span>{" "}
                <strong className="font-mono text-[#0d1b2a]">
                  {previewDoc.shipmentCode || "Hồ sơ công ty"}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Đối tác:</span>{" "}
                <strong className="text-[#0d1b2a]">
                  {previewDoc.partnerName}
                </strong>
              </div>
              <div>
                <span className="text-slate-500">Ngày tải lên:</span>{" "}
                <strong>{previewDoc.uploadedAt}</strong>
              </div>
              <div>
                <span className="text-slate-500">Dung lượng:</span>{" "}
                <strong>{formatFileSize(previewDoc.fileSizeKb)}</strong>
              </div>
              {previewDoc.expiresAt && (
                <div className="col-span-2 text-amber-800">
                  <strong>Ngày hết hạn:</strong> {previewDoc.expiresAt}
                </div>
              )}
            </div>
            {previewDoc.notes && (
              <div className="rounded-lg border border-[#e9e2d5] p-3 text-slate-700">
                <div className="mb-1 text-[11px] font-bold text-slate-500">
                  Ghi chú
                </div>
                {previewDoc.notes}
              </div>
            )}
            <div className="rounded-lg border border-dashed border-[#cbe3d4] bg-[#eef7f1]/50 p-3 text-[11px] text-[#1f5c3a]">
              <strong>Chế độ Demo:</strong> Khi nâng cấp lên bản chính thức, nút
              Tải xuống sẽ cấp <em>Signed URL bảo mật (hết hạn sau 5 phút)</em>{" "}
              từ Cloudflare R2 Private Bucket.
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
