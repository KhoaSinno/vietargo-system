"use client";

import React, { useEffect, useState } from "react";
import { Check, Clock, ShieldAlert, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface DeletionRequestRow {
  id: string;
  targetType: string;
  targetId: string;
  targetLabel: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedByName: string;
  reviewedByName: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  SHIPMENT: "Hồ sơ CONT",
  COMMERCIAL_DOCUMENT: "Hợp đồng / PI / CI",
  VAULT_DOCUMENT: "Kho chứng từ",
  PACKAGING_SKU: "Kho Bao bì",
  CUSTOMER: "Khách hàng",
};

export function DeletionApprovalsClient() {
  const [requests, setRequests] = useState<DeletionRequestRow[]>([]);
  const [isReviewer, setIsReviewer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        requests: DeletionRequestRow[];
        isReviewer: boolean;
      }>("/api/admin/approvals");
      if (res.ok && res.data) {
        setRequests(res.data.requests || []);
        setIsReviewer(res.data.isReviewer);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDecision = async (req: DeletionRequestRow, action: "APPROVE" | "REJECT") => {
    const confirmText =
      action === "APPROVE"
        ? `Xác nhận DUYỆT XÓA vĩnh viễn "${req.targetLabel}"? Hành động này không thể hoàn tác.`
        : `Từ chối yêu cầu xóa "${req.targetLabel}"?`;
    if (!confirm(confirmText)) return;

    const reviewNote =
      action === "REJECT" ? prompt("Lý do từ chối (tùy chọn):") || "" : "";

    setBusyId(req.id);
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch(`/api/admin/approvals/${req.id}`, {
        method: "POST",
        body: JSON.stringify({ action, reviewNote }),
      });
      if (!res.ok) {
        setErr(res.error || "Không thể xử lý yêu cầu.");
        return;
      }
      setMsg(
        action === "APPROVE"
          ? `Đã duyệt xóa thành công "${req.targetLabel}".`
          : `Đã từ chối yêu cầu xóa "${req.targetLabel}".`
      );
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = requests.filter((r) => r.status === "PENDING").length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-[#0d1b2a]">
          Duyệt yêu cầu xóa dữ liệu ({pendingCount} chờ duyệt)
        </h1>
        <p className="text-xs text-slate-500">
          Tài khoản Kế toán có quyền Xem / Thêm / Sửa nhưng mọi thao tác Xóa dữ liệu quan trọng đều đi qua hàng đợi này để Admin / Super Admin duyệt.
        </p>
      </div>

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
        <div className="py-10 text-center text-sm text-slate-500">Đang tải danh sách yêu cầu...</div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
          Hiện chưa có yêu cầu duyệt xóa nào.
        </div>
      ) : (
        <div className="space-y-2.5">
          {requests.map((r) => (
            <div
              key={r.id}
              className={`rounded-xl border p-4 ${
                r.status === "PENDING"
                  ? "border-amber-300 bg-amber-50/40"
                  : "border-[#e9e2d5] bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      {TARGET_TYPE_LABELS[r.targetType] || r.targetType}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        r.status === "PENDING"
                          ? "bg-amber-100 text-amber-800"
                          : r.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-700"
                      }`}
                    >
                      {r.status === "PENDING" && <Clock className="h-3 w-3" />}
                      {r.status === "PENDING"
                        ? "Chờ duyệt"
                        : r.status === "APPROVED"
                          ? "Đã duyệt xóa"
                          : "Đã từ chối"}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {new Date(r.createdAt).toLocaleString("vi-VN")}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#0d1b2a]">{r.targetLabel}</div>
                  <div className="text-xs text-slate-600">
                    <strong>Người đề nghị:</strong> {r.requestedByName} — {r.reason}
                  </div>
                  {r.reviewedByName && (
                    <div className="text-[11px] text-slate-500">
                      Xử lý bởi <strong>{r.reviewedByName}</strong>
                      {r.reviewNote ? ` · Ghi chú: ${r.reviewNote}` : ""}
                    </div>
                  )}
                </div>

                {isReviewer && r.status === "PENDING" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleDecision(r, "REJECT")}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Từ chối
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => handleDecision(r, "APPROVE")}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <Check className="h-3.5 w-3.5" />
                      Duyệt xóa
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
