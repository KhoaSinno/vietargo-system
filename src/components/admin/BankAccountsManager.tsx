"use client";

import React, { useState } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

export interface BankAccountRow {
  id: string;
  label: string;
  bankNameEn: string;
  bankNameVn: string | null;
  branchName: string | null;
  beneficiaryEn: string;
  beneficiaryVn: string | null;
  accountNumber: string;
  currency: "USD" | "VND";
  swiftCode: string | null;
  bankAddressEn: string | null;
  bankAddressVn: string | null;
  isDefaultExport: boolean;
  isDefaultVnd: boolean;
  isActive: boolean;
  _count?: { documents: number };
}

interface BankAccountsManagerProps {
  banks: BankAccountRow[];
  onRefresh: () => Promise<void>;
}

export function BankAccountsManager({
  banks,
  onRefresh,
}: BankAccountsManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [bankNameEn, setBankNameEn] = useState("");
  const [bankNameVn, setBankNameVn] = useState("");
  const [branchName, setBranchName] = useState("");
  const [beneficiaryEn, setBeneficiaryEn] = useState(
    "VIET ARGO IMPORT EXPORT COMPANY LIMITED",
  );
  const [beneficiaryVn, setBeneficiaryVn] = useState(
    "CÔNG TY TNHH XUẤT NHẬP KHẨU VIỆT ARGO",
  );
  const [accountNumber, setAccountNumber] = useState("");
  const [currency, setCurrency] = useState<"USD" | "VND">("USD");
  const [swiftCode, setSwiftCode] = useState("");
  const [bankAddressEn, setBankAddressEn] = useState("");
  const [bankAddressVn, setBankAddressVn] = useState("");
  const [isDefaultExport, setIsDefaultExport] = useState(false);
  const [isDefaultVnd, setIsDefaultVnd] = useState(false);

  const openCreate = () => {
    setEditingId(null);
    setError(null);
    setLabel("");
    setBankNameEn("");
    setBankNameVn("");
    setBranchName("");
    setBeneficiaryEn("VIET ARGO IMPORT EXPORT COMPANY LIMITED");
    setBeneficiaryVn("CÔNG TY TNHH XUẤT NHẬP KHẨU VIỆT ARGO");
    setAccountNumber("");
    setCurrency("USD");
    setSwiftCode("");
    setBankAddressEn("");
    setBankAddressVn("");
    setIsDefaultExport(false);
    setIsDefaultVnd(false);
    setModalOpen(true);
  };

  const openEdit = (b: BankAccountRow) => {
    setEditingId(b.id);
    setError(null);
    setLabel(b.label);
    setBankNameEn(b.bankNameEn);
    setBankNameVn(b.bankNameVn || "");
    setBranchName(b.branchName || "");
    setBeneficiaryEn(b.beneficiaryEn);
    setBeneficiaryVn(b.beneficiaryVn || "");
    setAccountNumber(b.accountNumber);
    setCurrency(b.currency);
    setSwiftCode(b.swiftCode || "");
    setBankAddressEn(b.bankAddressEn || "");
    setBankAddressVn(b.bankAddressVn || "");
    setIsDefaultExport(b.isDefaultExport);
    setIsDefaultVnd(b.isDefaultVnd);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        label: label.trim(),
        bankNameEn: bankNameEn.trim(),
        bankNameVn: bankNameVn.trim() || null,
        branchName: branchName.trim() || null,
        beneficiaryEn: beneficiaryEn.trim(),
        beneficiaryVn: beneficiaryVn.trim() || null,
        accountNumber: accountNumber.trim(),
        currency,
        swiftCode: swiftCode.trim() || null,
        bankAddressEn: bankAddressEn.trim() || null,
        bankAddressVn: bankAddressVn.trim() || null,
        isDefaultExport,
        isDefaultVnd,
        isActive: true,
      };
      const res = editingId
        ? await apiFetch(`/api/admin/banks/${editingId}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await apiFetch("/api/admin/banks", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      if (!res.ok) {
        setError(res.error || "Không thể lưu tài khoản ngân hàng.");
        return;
      }
      setModalOpen(false);
      setMsg(
        editingId
          ? "Đã cập nhật tài khoản ngân hàng."
          : "Đã thêm tài khoản ngân hàng công ty.",
      );
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const [deletingBank, setDeletingBank] = useState<BankAccountRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = (b: BankAccountRow) => {
    setDeletingBank(b);
  };

  const confirmDelete = async () => {
    if (!deletingBank) return;
    const b = deletingBank;
    setDeleting(true);
    setMsg(null);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/banks/${b.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError(res.error || "Không thể xóa tài khoản.");
        return;
      }
      setMsg(`Đã xóa "${b.label}".`);
      await onRefresh();
    } finally {
      setDeleting(false);
      setDeletingBank(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0d1b2a]">
            Tài khoản Ngân hàng Công ty
          </h2>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#196330]"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm Tài khoản Ngân hàng
        </button>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {msg}
        </div>
      )}
      {error && !modalOpen && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {banks.map((b) => (
          <div
            key={b.id}
            className="rounded-xl border border-[#dce3df] bg-white p-4 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[#217d3d]" />
                <div className="font-bold text-[#0d1b2a]">{b.label}</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(b)}
                  className="rounded-md border border-red-200 p-1 text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                {b.currency}
              </span>
              {b.swiftCode && (
                <span className="rounded-full bg-sky-50 px-2 py-0.5 font-mono text-sky-700">
                  SWIFT: {b.swiftCode}
                </span>
              )}
              {b.isDefaultExport && (
                <span className="rounded-full bg-[#eef7f1] px-2 py-0.5 text-[#217d3d]">
                  Mặc định XK
                </span>
              )}
              {b.isDefaultVnd && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">
                  Mặc định Nội địa
                </span>
              )}
            </div>

            <div className="mt-2.5 space-y-1 text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-800">STK:</span>{" "}
                <span className="font-mono font-bold text-[#0d1b2a]">
                  {b.accountNumber}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-800">
                  Ngân hàng (EN):
                </span>{" "}
                {b.bankNameEn}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Thụ hưởng:</span>{" "}
                {b.beneficiaryEn}
              </div>
              {b.bankAddressEn && (
                <div className="text-[11px] text-slate-500">
                  {b.bankAddressEn}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingId
            ? "Sửa Tài khoản Ngân hàng"
            : "Thêm Tài khoản Ngân hàng Công ty"
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên gợi nhớ <span className="text-red-600">*</span>
              </label>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
                placeholder="VD: ACB Cần Thơ (USD - Xuất khẩu)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số tài khoản <span className="text-red-600">*</span>
              </label>
              <input
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Loại tiền
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as "USD" | "VND")}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="USD">USD</option>
                  <option value="VND">VNĐ</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  SWIFT Code
                </label>
                <input
                  value={swiftCode}
                  onChange={(e) => setSwiftCode(e.target.value.toUpperCase())}
                  placeholder="VTCBVNVX"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên Ngân hàng (Tiếng Anh — in lên PI/CI){" "}
                <span className="text-red-600">*</span>
              </label>
              <input
                value={bankNameEn}
                onChange={(e) => setBankNameEn(e.target.value)}
                required
                placeholder="VIETNAM TECHNOLOGICAL AND COMMERCIAL JOINT STOCK BANK - CAN THO BRANCH"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên Ngân hàng (Tiếng Việt — in lên HĐ Nội địa)
              </label>
              <input
                value={bankNameVn}
                onChange={(e) => setBankNameVn(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên thụ hưởng (EN) <span className="text-red-600">*</span>
              </label>
              <input
                value={beneficiaryEn}
                onChange={(e) => setBeneficiaryEn(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Tên thụ hưởng (VN)
              </label>
              <input
                value={beneficiaryVn}
                onChange={(e) => setBeneficiaryVn(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Địa chỉ Ngân hàng (EN)
              </label>
              <input
                value={bankAddressEn}
                onChange={(e) => setBankAddressEn(e.target.value)}
                placeholder="45A-47, 30/4 STREET, NINH KIEU WARD, CANTHO CITY, VIETNAM"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-center gap-4 sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isDefaultExport}
                  onChange={(e) => setIsDefaultExport(e.target.checked)}
                />
                Mặc định cho PI / CI Xuất khẩu
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isDefaultVnd}
                  onChange={(e) => setIsDefaultVnd(e.target.checked)}
                />
                Mặc định cho Hợp đồng Nội địa
              </label>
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
              {saving ? "Đang lưu..." : "Lưu tài khoản"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deletingBank)}
        title="Xóa tài khoản ngân hàng"
        message={`Xác nhận xóa tài khoản "${deletingBank?.label ?? ""}"?`}
        confirmLabel="Xóa"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingBank(null)}
      />
    </div>
  );
}
