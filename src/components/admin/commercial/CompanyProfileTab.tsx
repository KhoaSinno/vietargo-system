"use client";

import React from "react";
import type { CompanyProfileDto } from "../CommercialPrintModal";

export interface CompanyProfileTabProps {
  company: CompanyProfileDto;
  setCompany: React.Dispatch<React.SetStateAction<CompanyProfileDto | null>>;
  savingCompany: boolean;
  onSubmit: (e: React.FormEvent) => void | Promise<void>;
}

export function CompanyProfileTab({
  company,
  setCompany,
  savingCompany,
  onSubmit,
}: CompanyProfileTabProps) {
  const handleSaveCompany = onSubmit;
  return (
          <form
            onSubmit={handleSaveCompany}
            className="space-y-4 rounded-xl border border-[#e9e2d5] bg-white p-5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên Công ty (Tiếng Anh)
                </label>
                <input
                  value={company.nameEn}
                  onChange={(e) =>
                    setCompany({ ...company, nameEn: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên Công ty (Tiếng Việt)
                </label>
                <input
                  value={company.nameVn}
                  onChange={(e) =>
                    setCompany({ ...company, nameVn: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Địa chỉ (Tiếng Anh)
                </label>
                <input
                  value={company.addressEn}
                  onChange={(e) =>
                    setCompany({ ...company, addressEn: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Địa chỉ (Tiếng Việt)
                </label>
                <input
                  value={company.addressVn}
                  onChange={(e) =>
                    setCompany({ ...company, addressVn: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mã số thuế (VNBN)
                </label>
                <input
                  value={company.taxId}
                  onChange={(e) =>
                    setCompany({ ...company, taxId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Điện thoại
                </label>
                <input
                  value={company.phone}
                  onChange={(e) =>
                    setCompany({ ...company, phone: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Email
                </label>
                <input
                  value={company.email}
                  onChange={(e) =>
                    setCompany({ ...company, email: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  ATTN (Liên hệ XK)
                </label>
                <input
                  value={company.attnName}
                  onChange={(e) =>
                    setCompany({ ...company, attnName: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Người đại diện (EN)
                </label>
                <input
                  value={company.representativeNameEn}
                  onChange={(e) =>
                    setCompany({
                      ...company,
                      representativeNameEn: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Người đại diện (VN)
                </label>
                <input
                  value={company.representativeNameVn}
                  onChange={(e) =>
                    setCompany({
                      ...company,
                      representativeNameVn: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingCompany}
                className="rounded-lg bg-[#217d3d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#196330] disabled:opacity-50"
              >
                {savingCompany ? "Đang lưu..." : "Lưu thông tin Công ty"}
              </button>
            </div>
          </form>
  );
}
