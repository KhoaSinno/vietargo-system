export interface CompanyProfileDemo {
  nameVi: string;
  nameEn: string;
  addressVi: string;
  addressEn: string;
  taxCode: string;
  phone: string;
  email: string;
  website: string;
  representativeVi: string;
  representativeTitleVi: string;
  representativeEn: string;
  representativeTitleEn: string;
  bankVndName: string;
  bankVndAccount: string;
  bankVndBranch: string;
  bankUsdBeneficiary: string;
  bankUsdAccount: string;
  bankUsdName: string;
  bankUsdAddress: string;
  bankUsdSwift: string;
}

export type VaultCategory =
  | "CONTRACT_SIGNED"
  | "BILL_OF_LADING"
  | "CUSTOMS_DECL"
  | "CO_CERT"
  | "PHYTO_FUMI"
  | "INVOICE_PACKING"
  | "MSDS_TEST"
  | "PAYMENT_PROOF";

export interface VaultDocumentDemo {
  id: string;
  title: string;
  category: VaultCategory;
  shipmentCode: string | null; // null = Company / Partner general document
  partnerName: string;
  fileName: string;
  fileSizeKb: number;
  uploadedAt: string; // dd/mm/yyyy
  uploadedBy: string;
  expiresAt: string | null; // dd/mm/yyyy (e.g. MSDS / IMDG 4.2 self-heating test)
  isSensitive: boolean; // Admin-only financial / contract doc
  notes: string;
}

export type ContractType = "DOMESTIC" | "EXPORT";
export type DocStatus = "DRAFT" | "SENT" | "SIGNED";

export interface CommercialLineItem {
  id: string;
  description: string;
  hsCode: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

export interface ContractRecordDemo {
  id: string;
  contractNo: string;
  type: ContractType;
  status: DocStatus;
  date: string; // dd/mm/yyyy
  shipmentCode: string | null;
  counterpartyName: string;
  counterpartyAddress: string;
  counterpartyTaxOrReg: string;
  counterpartyRep: string;
  currency: "VND" | "USD";
  incoterm: "EXW" | "FOB" | "CFR" | "CIF";
  polPort: string;
  podPort: string;
  deliveryTerms: string;
  paymentTerms: string;
  qualitySpec: string;
  vatPct: number;
  items: CommercialLineItem[];
}

export type CommercialFormType = "QUOTATION" | "PROFORMA_INVOICE" | "COMMERCIAL_INVOICE";

export interface CommercialFormDemo {
  id: string;
  docNo: string;
  formType: CommercialFormType;
  status: DocStatus;
  issueDate: string; // dd/mm/yyyy
  validUntil: string | null; // For Quotation
  shipmentCode: string | null;
  buyerName: string;
  buyerAddress: string;
  buyerContact: string;
  incoterm: "FOB" | "CFR" | "CIF";
  polPort: string;
  podPort: string;
  shippingLine: string;
  bookingOrBl: string;
  containerInfo: string;
  etd: string;
  paymentTerms: string;
  notes: string;
  items: CommercialLineItem[];
}

export const VAULT_CATEGORY_LABELS: Record<VaultCategory, string> = {
  CONTRACT_SIGNED: "Hợp đồng đã ký",
  BILL_OF_LADING: "Vận đơn (B/L)",
  CUSTOMS_DECL: "Tờ khai Hải quan",
  CO_CERT: "Chứng nhận xuất xứ (C/O)",
  PHYTO_FUMI: "Kiểm dịch / Hun trùng",
  INVOICE_PACKING: "Invoice & Packing List",
  MSDS_TEST: "MSDS / Test Report (IMDG 4.2)",
  PAYMENT_PROOF: "Chứng từ thanh toán (TT/LC)",
};

export const INITIAL_COMPANY_PROFILE: CompanyProfileDemo = {
  nameVi: "CÔNG TY TNHH XUẤT NHẬP KHẨU VIỆT ARGO",
  nameEn: "VIET ARGO IMPORT EXPORT CO., LTD",
  addressVi: "128 Nguyễn Văn Linh, Quận 7, TP. Hồ Chí Minh, Việt Nam",
  addressEn: "128 Nguyen Van Linh Street, District 7, Ho Chi Minh City, Vietnam",
  taxCode: "0318456789",
  phone: "+84 28 3899 6868",
  email: "export@vietargo.com",
  website: "https://vietargo.com",
  representativeVi: "Ông Nguyễn Minh Khoa",
  representativeTitleVi: "Giám đốc",
  representativeEn: "Mr. Nguyen Minh Khoa",
  representativeTitleEn: "Director",
  bankVndName: "Ngân hàng TMCP Ngoại Thương Việt Nam (Vietcombank)",
  bankVndAccount: "0071 0012 8866 88",
  bankVndBranch: "Chi nhánh Nam Sài Gòn, TP.HCM",
  bankUsdBeneficiary: "VIET ARGO IMPORT EXPORT CO., LTD",
  bankUsdAccount: "0071 3700 9988 66",
  bankUsdName: "JOINT STOCK COMMERCIAL BANK FOR FOREIGN TRADE OF VIETNAM (VIETCOMBANK)",
  bankUsdAddress: "198 Tran Quang Khai, Hoan Kiem, Hanoi, Vietnam",
  bankUsdSwift: "BFTVVNVX007",
};

export const INITIAL_VAULT_DOCUMENTS: VaultDocumentDemo[] = [
  {
    id: "doc-1",
    title: "Hợp đồng XK đã ký — Al-Noor Charcoal (India)",
    category: "CONTRACT_SIGNED",
    shipmentCode: "VA-2026-DEMO-01",
    partnerName: "Al-Noor Charcoal Trading (India)",
    fileName: "SC-VA-2026-001-Signed.pdf",
    fileSizeKb: 1420,
    uploadedAt: "10/12/2026",
    uploadedBy: "Admin VietArgo",
    expiresAt: null,
    isSensitive: true,
    notes: "Bản scan có đóng dấu 2 bên, điều kiện CFR Kattupali.",
  },
  {
    id: "doc-2",
    title: "Bill of Lading (Maersk) — MAEU260198421",
    category: "BILL_OF_LADING",
    shipmentCode: "VA-2026-DEMO-01",
    partnerName: "Maersk Line",
    fileName: "BL-MAEU260198421.pdf",
    fileSizeKb: 485,
    uploadedAt: "15/12/2026",
    uploadedBy: "Nhân viên chứng từ",
    expiresAt: null,
    isSensitive: false,
    notes: "Telex Release đã xác nhận.",
  },
  {
    id: "doc-3",
    title: "Tờ khai Hải quan XK thông quan — Cát Lái",
    category: "CUSTOMS_DECL",
    shipmentCode: "VA-2026-DEMO-01",
    partnerName: "Chi cục HQ Cát Lái",
    fileName: "TK-XK-306845129010.pdf",
    fileSizeKb: 612,
    uploadedAt: "12/12/2026",
    uploadedBy: "Nhân viên chứng từ",
    expiresAt: null,
    isSensitive: false,
    notes: "Luồng xanh — HS Code 4402.90.90.",
  },
  {
    id: "doc-4",
    title: "C/O Form AI (Ấn Độ) & Chứng thư Hun trùng",
    category: "CO_CERT",
    shipmentCode: "VA-2026-DEMO-01",
    partnerName: "VCCI TP.HCM",
    fileName: "CO-Form-AI-VA202601.pdf",
    fileSizeKb: 890,
    uploadedAt: "16/12/2026",
    uploadedBy: "Nhân viên chứng từ",
    expiresAt: null,
    isSensitive: false,
    notes: "Đã gửi bản gốc qua DHL waybill.",
  },
  {
    id: "doc-5",
    title: "MSDS & Self-Heating Test Report (Than đòn — IMDG 4.2)",
    category: "MSDS_TEST",
    shipmentCode: null,
    partnerName: "Vinacontrol / SGS Vietnam",
    fileName: "MSDS-SelfHeating-Charcoal-2026.pdf",
    fileSizeKb: 2150,
    uploadedAt: "15/07/2026",
    uploadedBy: "Admin VietArgo",
    expiresAt: "15/01/2027",
    isSensitive: false,
    notes: "Sắp hết hạn 6 tháng — cần gia hạn test mẫu trước lô tháng 02/2027.",
  },
  {
    id: "doc-6",
    title: "Hợp đồng nguyên tắc mua than — Lò than Trà Vinh",
    category: "CONTRACT_SIGNED",
    shipmentCode: null,
    partnerName: "Lò than Trà Vinh",
    fileName: "HDNT-LoThanTraVinh-2026.pdf",
    fileSizeKb: 1180,
    uploadedAt: "05/01/2026",
    uploadedBy: "Admin VietArgo",
    expiresAt: "31/12/2026",
    isSensitive: true,
    notes: "Cam kết cung ứng tối thiểu 60 tấn/tháng, độ ẩm <= 5%.",
  },
  {
    id: "doc-7",
    title: "Điện chuyển tiền T/T 30% cọc — Riyadh Shisha Co.",
    category: "PAYMENT_PROOF",
    shipmentCode: "VA-2026-DEMO-03",
    partnerName: "Riyadh Shisha & Grill Co. (Saudi Arabia)",
    fileName: "SWIFT-MT103-Riyadh-30pct.pdf",
    fileSizeKb: 310,
    uploadedAt: "02/12/2026",
    uploadedBy: "Admin VietArgo",
    expiresAt: null,
    isSensitive: true,
    notes: "Đã nhận $7,950 USD vào tài khoản Vietcombank.",
  },
];

export const INITIAL_CONTRACTS: ContractRecordDemo[] = [
  {
    id: "ctr-export-1",
    contractNo: "SC-VA-2026/001",
    type: "EXPORT",
    status: "SIGNED",
    date: "20/11/2026",
    shipmentCode: "VA-2026-DEMO-01",
    counterpartyName: "AL-NOOR CHARCOAL TRADING LLC",
    counterpartyAddress: "Plot 42, Industrial Area, Chennai, Tamil Nadu, India",
    counterpartyTaxOrReg: "IEC: 0419088231",
    counterpartyRep: "Mr. Tariq Al-Mansoor (Managing Director)",
    currency: "USD",
    incoterm: "CFR",
    polPort: "Cat Lai Port, Ho Chi Minh City, Vietnam",
    podPort: "Kattupalli Port, India",
    deliveryTerms: "Within 18 working days after receipt of 30% T/T deposit. Partial shipment not allowed.",
    paymentTerms: "30% T/T in advance upon signing contract; 70% balance against scanned copy of B/L, Invoice, Packing List & C/O within 5 banking days.",
    qualitySpec: "Hardwood Sawdust Briquette Charcoal (Grade A): Moisture <= 5%, Ash <= 3.5%, Fixed Carbon >= 80%, Calorific Value >= 7,500 kcal/kg. Packed in 10kg & 15kg 5-ply export cartons with inner nylon liner.",
    vatPct: 0,
    items: [
      {
        id: "li-1",
        description: "Hardwood Charcoal Grade A — Carton 10kg (1,600 cartons)",
        hsCode: "4402.90.90",
        unit: "MT",
        quantity: 16,
        unitPrice: 1050,
      },
      {
        id: "li-2",
        description: "Hardwood Charcoal Sike — Carton 15kg (533 cartons)",
        hsCode: "4402.90.90",
        unit: "MT",
        quantity: 8,
        unitPrice: 1000,
      },
    ],
  },
  {
    id: "ctr-dom-1",
    contractNo: "HĐMB-VA-2026/018",
    type: "DOMESTIC",
    status: "SIGNED",
    date: "18/11/2026",
    shipmentCode: "VA-2026-DEMO-01",
    counterpartyName: "CƠ SỞ SẢN XUẤT THAN XUẤT KHẨU TRÀ VINH",
    counterpartyAddress: "Ấp Long Khánh, Huyện Duyên Hải, Tỉnh Trà Vinh",
    counterpartyTaxOrReg: "MST: 2100654321",
    counterpartyRep: "Ông Trần Văn Hùng (Chủ cơ sở)",
    currency: "VND",
    incoterm: "EXW",
    polPort: "Kho Trà Vinh",
    podPort: "Cảng Cát Lái, TP.HCM",
    deliveryTerms: "Giao hàng tại kho Bên B (Trà Vinh) vào ngày 11/12/2026. Bên B hỗ trợ nhân công bốc xếp lên container.",
    paymentTerms: "Đặt cọc 30% giá trị hợp đồng khi ký; thanh toán 70% còn lại trong vòng 03 ngày làm việc sau khi đóng hàng xong và đối chiếu biên bản cân thực tế.",
    qualitySpec: "Than đòn loại 1 xuất khẩu: không khói, không mùi, không nổ tia lửa, độ ẩm ≤ 5%, độ tro ≤ 3.5%, đóng thùng carton 10kg có lót túi nilon chống ẩm.",
    vatPct: 0,
    items: [
      {
        id: "dli-1",
        description: "Than đòn Đóng (Thùng carton 10kg — chuẩn xuất khẩu)",
        hsCode: "",
        unit: "kg",
        quantity: 16000,
        unitPrice: 18500,
      },
    ],
  },
];

export const INITIAL_COMMERCIAL_FORMS: CommercialFormDemo[] = [
  {
    id: "form-qt-1",
    docNo: "QT-VA-2026-012",
    formType: "QUOTATION",
    status: "SENT",
    issueDate: "28/12/2026",
    validUntil: "10/01/2027",
    shipmentCode: "VA-2026-DEMO-02",
    buyerName: "GULF BBQ SUPPLIES LLC",
    buyerAddress: "Warehouse 14, Al Quoz Industrial Area 3, Dubai, UAE",
    buyerContact: "Mr. Khalid Al-Harbi · procurement@gulfbbq.ae",
    incoterm: "FOB",
    polPort: "Ho Chi Minh City (Cat Lai), Vietnam",
    podPort: "Jebel Ali, Dubai, UAE",
    shippingLine: "CMA CGM",
    bookingOrBl: "TBA",
    containerInfo: "2 × 40'HC (48 MT total)",
    etd: "22/01/2027",
    paymentTerms: "30% T/T deposit upon order confirmation, 70% against copy of B/L.",
    notes: "Price includes export cartons, inner PE moisture-proof bag, export customs clearance & C/O.",
    items: [
      {
        id: "q-1",
        description: "Hardwood Charcoal Grade A — Carton 10kg (2,400 cartons)",
        hsCode: "4402.90.90",
        unit: "MT",
        quantity: 24,
        unitPrice: 920,
      },
      {
        id: "q-2",
        description: "Lump Charcoal — PP Bag 10kg (2,400 bags)",
        hsCode: "4402.90.90",
        unit: "MT",
        quantity: 24,
        unitPrice: 850,
      },
    ],
  },
  {
    id: "form-pi-1",
    docNo: "PI-VA-2026-009",
    formType: "PROFORMA_INVOICE",
    status: "SENT",
    issueDate: "29/12/2026",
    validUntil: null,
    shipmentCode: "VA-2026-DEMO-02",
    buyerName: "GULF BBQ SUPPLIES LLC",
    buyerAddress: "Warehouse 14, Al Quoz Industrial Area 3, Dubai, UAE",
    buyerContact: "Mr. Khalid Al-Harbi · procurement@gulfbbq.ae",
    incoterm: "FOB",
    polPort: "Ho Chi Minh City (Cat Lai), Vietnam",
    podPort: "Jebel Ali, Dubai, UAE",
    shippingLine: "CMA CGM",
    bookingOrBl: "CMAU260451209",
    containerInfo: "2 × 40'HC (48 MT total)",
    etd: "22/01/2027",
    paymentTerms: "30% T/T Deposit ($12,744.00) required to commence production; 70% Balance against copy B/L.",
    notes: "Please remit deposit to VietArgo USD Bank Account shown below and send SWIFT copy.",
    items: [
      {
        id: "p-1",
        description: "Hardwood Charcoal Grade A — Carton 10kg (2,400 cartons)",
        hsCode: "4402.90.90",
        unit: "MT",
        quantity: 24,
        unitPrice: 920,
      },
      {
        id: "p-2",
        description: "Lump Charcoal — PP Bag 10kg (2,400 bags)",
        hsCode: "4402.90.90",
        unit: "MT",
        quantity: 24,
        unitPrice: 850,
      },
    ],
  },
  {
    id: "form-ci-1",
    docNo: "CI-VA-2026-003",
    formType: "COMMERCIAL_INVOICE",
    status: "SIGNED",
    issueDate: "20/12/2026",
    validUntil: null,
    shipmentCode: "VA-2026-DEMO-03",
    buyerName: "RIYADH SHISHA & GRILL CO.",
    buyerAddress: "King Fahd Road, Al Olaya, Riyadh, Saudi Arabia",
    buyerContact: "Mr. Faisal Al-Qahtani · import@riyadhshisha.sa",
    incoterm: "CIF",
    polPort: "Cat Lai Port, Ho Chi Minh City, Vietnam",
    podPort: "Dammam Port, Saudi Arabia",
    shippingLine: "Hapag-Lloyd",
    bookingOrBl: "HLCU260319874",
    containerInfo: "1 × 40'HC · Cont: HLXU5412980 / Seal: VN992104",
    etd: "22/12/2026",
    paymentTerms: "30% T/T Deposit received ($7,950.00). Balance due: $18,550.00 against shipping documents.",
    notes: "Country of Origin: Vietnam. Gross Weight: 22,890 kg · Net Weight: 21,800 kg.",
    items: [
      {
        id: "c-1",
        description: "Coconut Shell Shisha Charcoal — Carton 10kg (2,180 cartons)",
        hsCode: "4402.20.00",
        unit: "MT",
        quantity: 21.8,
        unitPrice: 1215.6,
      },
    ],
  },
];

export function calcLineItemsSubtotal(items: CommercialLineItem[]): number {
  return items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);
}

export function formatMoney(amount: number, currency: "VND" | "USD"): string {
  if (currency === "VND") {
    return `${Math.round(amount).toLocaleString("vi-VN")} VNĐ`;
  }
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Simple integer USD to English words for Commercial Invoices / Export Contracts */
export function usdAmountToEnglishWords(amount: number): string {
  const whole = Math.floor(Math.max(0, amount));
  const cents = Math.round((Math.max(0, amount) - whole) * 100);
  if (whole === 0 && cents === 0) return "US Dollars Zero Only";

  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const chunkToWords = (n: number): string => {
    const parts: string[] = [];
    if (n >= 100) {
      parts.push(`${ones[Math.floor(n / 100)]} Hundred`);
      n %= 100;
    }
    if (n >= 20) {
      parts.push(tens[Math.floor(n / 10)] + (n % 10 ? `-${ones[n % 10]}` : ""));
    } else if (n > 0) {
      parts.push(ones[n]);
    }
    return parts.join(" ");
  };

  const scales = ["", "Thousand", "Million", "Billion"];
  const words: string[] = [];
  let rem = whole;
  let scaleIdx = 0;
  while (rem > 0 && scaleIdx < scales.length) {
    const chunk = rem % 1000;
    if (chunk > 0) {
      const label = chunkToWords(chunk);
      words.unshift(scales[scaleIdx] ? `${label} ${scales[scaleIdx]}` : label);
    }
    rem = Math.floor(rem / 1000);
    scaleIdx++;
  }

  const dollarPart = words.length > 0 ? words.join(" ") : "Zero";
  if (cents > 0) {
    return `US Dollars ${dollarPart} and ${chunkToWords(cents)} Cents Only`;
  }
  return `US Dollars ${dollarPart} Only`;
}
