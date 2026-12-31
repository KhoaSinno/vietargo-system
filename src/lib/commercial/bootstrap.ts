import { prisma } from "@/lib/prisma";

export const DEFAULT_VIETARGO_PROFILE = {
  id: "vietargo-default",
  nameEn: "VIET ARGO IMPORT EXPORT COMPANY LIMITED",
  nameVn: "CÔNG TY TNHH XUẤT NHẬP KHẨU VIỆT ARGO",
  addressEn: "9-11, Street B15, Residential Zone 91B, Tan An Ward, Can Tho City, Vietnam",
  addressVn: "Số 9-11, đường B15, KDC 91B, Phường Tân An, Thành phố Cần Thơ",
  taxId: "1801756985",
  phone: "+84 939 364 888",
  email: "sale@vietargo.com",
  website: "https://www.vietargo.com",
  attnName: "MR. PETER PHAN",
  representativeNameVn: "Bà LƯU THỊ PHƯƠNG TRANG",
  representativeNameEn: "LUU THI PHUONG TRANG",
  representativeTitleEn: "Director",
  representativeTitleVn: "Giám đốc",
  repIdCardNo: "092174012685",
  repIdCardDate: "05/01/2025",
  repIdCardPlace: "Cục cảnh sát quản lý hành chính",
} as const;

export const DEFAULT_VIETARGO_BANKS = [
  {
    id: "bank-tcb-usd-default",
    label: "Techcombank Cần Thơ (USD - Xuất khẩu)",
    bankNameEn:
      "VIETNAM TECHNOLOGICAL AND COMMERCIAL JOINT STOCK BANK - CAN THO BRANCH",
    bankNameVn: "Ngân hàng TMCP Kỹ Thương Việt Nam (Techcombank) - CN Cần Thơ",
    branchName: "Can Tho Branch",
    beneficiaryEn: "VIET ARGO IMPORT EXPORT COMPANY LIMITED",
    beneficiaryVn: "CÔNG TY TNHH XUẤT NHẬP KHẨU VIỆT ARGO",
    accountNumber: "391801756985",
    currency: "USD" as const,
    swiftCode: "VTCBVNVX",
    bankAddressEn: "45A-47, 30/4 STREET, NINH KIEU WARD, CANTHO CITY, VIETNAM",
    bankAddressVn: "45A-47 Đường 30/4, Phường Ninh Kiều, TP. Cần Thơ",
    isDefaultExport: true,
    isDefaultVnd: false,
    isActive: true,
  },
  {
    id: "bank-tcb-vnd-default",
    label: "Techcombank Cần Thơ (VNĐ - Nội địa)",
    bankNameEn:
      "VIETNAM TECHNOLOGICAL AND COMMERCIAL JOINT STOCK BANK - CAN THO BRANCH",
    bankNameVn: "Ngân hàng TMCP Kỹ Thương Việt Nam (Techcombank) - CN Cần Thơ",
    branchName: "Chi nhánh Cần Thơ",
    beneficiaryEn: "VIET ARGO IMPORT EXPORT COMPANY LIMITED",
    beneficiaryVn: "CÔNG TY TNHH XUẤT NHẬP KHẨU VIỆT ARGO",
    accountNumber: "1801756985",
    currency: "VND" as const,
    swiftCode: "VTCBVNVX",
    bankAddressEn: "45A-47, 30/4 STREET, NINH KIEU WARD, CANTHO CITY, VIETNAM",
    bankAddressVn: "45A-47 Đường 30/4, Phường Ninh Kiều, TP. Cần Thơ",
    isDefaultExport: false,
    isDefaultVnd: true,
    isActive: true,
  },
];

let bootstrapped = false;

/**
 * Idempotent bootstrap ensuring VietArgo's official CompanyProfile and default
 * Techcombank USD/VND accounts always exist in PostgreSQL (including fresh
 * Dokploy standalone deployments where prisma/seed.ts is not auto-executed).
 */
export async function ensureVietArgoCompanyDefaults() {
  if (bootstrapped) {
    const existing = await prisma.companyProfile.findUnique({
      where: { id: DEFAULT_VIETARGO_PROFILE.id },
    });
    if (existing) return existing;
  }

  const profile = await prisma.companyProfile.upsert({
    where: { id: DEFAULT_VIETARGO_PROFILE.id },
    update: {},
    create: { ...DEFAULT_VIETARGO_PROFILE },
  });

  const bankCount = await prisma.companyBankAccount.count();
  if (bankCount === 0) {
    for (const bank of DEFAULT_VIETARGO_BANKS) {
      await prisma.companyBankAccount.upsert({
        where: { id: bank.id },
        update: {},
        create: bank,
      });
    }
  }

  bootstrapped = true;
  return profile;
}
