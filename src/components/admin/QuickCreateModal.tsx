"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/api-client";

export type QuickCreateEntity = "CUSTOMER" | "SUPPLIER" | "LOCATION";

export interface QuickCreatedCustomer {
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
}

interface QuickCreateModalProps {
  open: boolean;
  entity: QuickCreateEntity;
  defaultScope?: "EXPORT" | "DOMESTIC";
  onClose: () => void;
  onCreated: (record: Record<string, unknown>) => void;
}

export function QuickCreateModal({
  open,
  entity,
  defaultScope = "EXPORT",
  onClose,
  onCreated,
}: QuickCreateModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Customer fields
  const [companyName, setCompanyName] = useState("");
  const [address, setAddress] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [phone, setPhone] = useState("");
  const [customerScope, setCustomerScope] = useState<"EXPORT" | "DOMESTIC">(defaultScope);
  const [country, setCountry] = useState("");
  const [email, setEmail] = useState("");
  const [taxOrRegNumber, setTaxOrRegNumber] = useState("");

  // Supplier / Location fields
  const [name, setName] = useState("");
  const [province, setProvince] = useState("");

  const reset = () => {
    setError(null);
    setCompanyName("");
    setAddress("");
    setRepresentativeName("");
    setPhone("");
    setCountry("");
    setEmail("");
    setTaxOrRegNumber("");
    setName("");
    setProvince("");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      if (entity === "CUSTOMER") {
        if (!companyName.trim() || !address.trim() || !representativeName.trim() || !phone.trim()) {
          setError("Vui lòng nhập đủ 4 trường bắt buộc đánh dấu đỏ (*).");
          setSaving(false);
          return;
        }
        const res = await apiFetch<{ customer: QuickCreatedCustomer }>("/api/admin/customers", {
          method: "POST",
          body: JSON.stringify({
            companyName: companyName.trim(),
            address: address.trim(),
            representativeName: representativeName.trim(),
            phone: phone.trim(),
            customerScope,
            country: country.trim() || null,
            email: email.trim() || null,
            taxOrRegNumber: taxOrRegNumber.trim() || null,
          }),
        });
        if (!res.ok || !res.data?.customer) {
          setError(res.error || "Không thể tạo khách hàng.");
          return;
        }
        onCreated(res.data.customer as unknown as Record<string, unknown>);
        handleClose();
      } else if (entity === "SUPPLIER") {
        if (!name.trim()) {
          setError("Vui lòng nhập tên nhà cung cấp.");
          setSaving(false);
          return;
        }
        const res = await apiFetch<{ item: Record<string, unknown> }>("/api/admin/catalog", {
          method: "POST",
          body: JSON.stringify({
            entity: "supplier",
            name: name.trim(),
            phone: phone.trim() || null,
            address: address.trim() || null,
          }),
        });
        if (!res.ok || !res.data?.item) {
          setError(res.error || "Không thể tạo nhà cung cấp.");
          return;
        }
        onCreated(res.data.item);
        handleClose();
      } else {
        if (!name.trim()) {
          setError("Vui lòng nhập tên kho đóng hàng.");
          setSaving(false);
          return;
        }
        const res = await apiFetch<{ item: Record<string, unknown> }>("/api/admin/catalog", {
          method: "POST",
          body: JSON.stringify({
            entity: "location",
            name: name.trim(),
            province: province.trim() || null,
            address: address.trim() || null,
          }),
        });
        if (!res.ok || !res.data?.item) {
          setError(res.error || "Không thể tạo kho đóng hàng.");
          return;
        }
        onCreated(res.data.item);
        handleClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const title =
    entity === "CUSTOMER"
      ? "Thêm nhanh Khách hàng"
      : entity === "SUPPLIER"
        ? "Thêm nhanh Nhà cung cấp"
        : "Thêm nhanh Kho đóng hàng";

  return (
    <Modal open={open} onClose={handleClose} title={title} maxWidthClass="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {entity === "CUSTOMER" ? (
          <>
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
                  {sc === "EXPORT" ? "Khách Xuất khẩu" : "Khách Nội địa"}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên công ty <span className="text-red-600">*</span>
              </label>
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
                placeholder="VD: ABCD COMPANY LIMITED"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Địa chỉ <span className="text-red-600">*</span>
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                placeholder="Địa chỉ trụ sở / kho nhận hàng"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Người đại diện <span className="text-red-600">*</span>
                </label>
                <input
                  value={representativeName}
                  onChange={(e) => setRepresentativeName(e.target.value)}
                  required
                  placeholder="Mr. John / Ông Nguyễn Văn A"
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
                  placeholder="+84 / +966..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Quốc gia (tùy chọn)
                </label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Japan, Australia, UAE..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Email (tùy chọn)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="buyer@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                MST / ABN / IEC / Business Reg. No (tùy chọn — bỏ trống sẽ tự ẩn trên form)
              </label>
              <input
                value={taxOrRegNumber}
                onChange={(e) => setTaxOrRegNumber(e.target.value)}
                placeholder="VD: ABN 12 345 678 901"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {entity === "SUPPLIER" ? "Tên nhà cung cấp" : "Tên kho đóng hàng"}{" "}
                <span className="text-red-600">*</span>
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>
            {entity === "SUPPLIER" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Số điện thoại
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tỉnh / Thành phố
                </label>
                <input
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Địa chỉ</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#217d3d] focus:outline-none"
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#217d3d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#196330] disabled:opacity-50"
          >
            {saving ? "Đang lưu..." : "Lưu & Chọn ngay"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
