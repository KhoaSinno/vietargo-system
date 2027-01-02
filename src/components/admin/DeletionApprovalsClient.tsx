"use client";

import React, { useEffect, useState } from "react";
import { Check, Clock, ShieldAlert, X } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";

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

  const [pendingDecision, setPendingDecision] = useState<{
    req: DeletionRequestRow;
    action: "APPROVE" | "REJECT";
  } | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const handleDecision = (req: DeletionRequestRow, action: "APPROVE" | "REJECT") => {
    setRejectNote("");
    setPendingDecision({ req, action });
  };

  const executeDecision = async () => {
    if (!pendingDecision) return;
    const { req, action } = pendingDecision;
    const reviewNote = action === "REJECT" ? rejectNote.trim() : "";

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
      setPendingDecision(null);
    }
  };

  const pendingCount = requests.filter((r) => r.status === "PENDING").length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold text-[#0d1b2a]">
          Duyệt yêu cầu ({pendingCount} chờ duyệt)
        </h1>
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
                  : "border-[#dce3df] bg-white"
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

      <Modal
        open={Boolean(pendingDecision)}
        onClose={() => setPendingDecision(null)}
        title={
          pendingDecision?.action === "APPROVE"
            ? "Xác nhận duyệt xóa"
            : "Từ chối yêu cầu xóa"
        }
        maxWidthClass="max-w-md"
      >
        {pendingDecision && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              {pendingDecision.action === "APPROVE"
                ? `Xác nhận duyệt xóa vĩnh viễn "${pendingDecision.req.targetLabel}"? Hành động này không thể hoàn tác.`
                : `Từ chối yêu cầu xóa "${pendingDecision.req.targetLabel}"?`}
            </p>
            {pendingDecision.action === "REJECT" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lý do từ chối (tùy chọn)
                </label>
                <input
                  type="text"
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="Nhập lý do..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            )}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={busyId === pendingDecision.req.id}
                onClick={() => setPendingDecision(null)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyId === pendingDecision.req.id}
                onClick={() => void executeDecision()}
                className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold text-white disabled:opacity-50 ${
                  pendingDecision.action === "APPROVE"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#0d1b2a] hover:bg-slate-800"
                }`}
              >
                {busyId === pendingDecision.req.id
                  ? "Đang xử lý..."
                  : pendingDecision.action === "APPROVE"
                    ? "Duyệt xóa"
                    : "Xác nhận từ chối"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
