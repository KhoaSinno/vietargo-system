import { z } from "zod";

export interface RequiredDocItem {
  key: string;
  label: string;
  checked: boolean;
  isCustom?: boolean;
}

export const DEFAULT_REQUIRED_DOCS: RequiredDocItem[] = [
  { key: "bl", label: "Bill of Lading", checked: true },
  { key: "ci", label: "Commercial Invoice", checked: true },
  { key: "pl", label: "Packing List", checked: true },
  { key: "co", label: "Certificate of Origin", checked: true },
  { key: "phyto", label: "Phytosanitary certificate", checked: true },
  { key: "fumi", label: "Fumigation certificate", checked: true },
];

export interface ContractClauseItem {
  title: string;
  body: string;
}

export const DEFAULT_EXPORT_SC_CLAUSES: ContractClauseItem[] = [
  {
    title: "ARTICLE 1: COMMODITY, QUANTITY & SPECIFICATION",
    body: "The Seller agrees to sell and the Buyer agrees to buy the goods as specified in the Schedule of Goods above. Tolerance +/- 5% on quantity and amount at Seller's option.",
  },
  {
    title: "ARTICLE 2: PACKING & MARKING",
    body: "Goods packed in 100% new export-standard cartons/bags. Packaging design provided and approved by the Buyer prior to production.",
  },
  {
    title: "ARTICLE 3: SHIPMENT & DELIVERY",
    body: "Partial shipment allowed; transshipment allowed. Latest shipment date as mutually confirmed upon receipt of deposit.",
  },
  {
    title: "ARTICLE 4: PAYMENT TERMS",
    body: "Payment by Telegraphic Transfer (T/T) or irrevocable L/C as stated in Payment Terms above. All banking charges outside Vietnam are for Buyer's account.",
  },
  {
    title: "ARTICLE 5: FORCE MAJEURE & ARBITRATION",
    body: "Neither party shall be liable for delay caused by Force Majeure (ICC 2003). Any dispute not settled amicably shall be referred to VIAC (Vietnam International Arbitration Centre).",
  },
];

export const customerSchema = z.object({
  companyName: z.string().trim().min(2, "Tên công ty tối thiểu 2 ký tự").max(250),
  address: z.string().trim().min(3, "Địa chỉ tối thiểu 3 ký tự").max(500),
  representativeName: z.string().trim().min(2, "Tên người đại diện tối thiểu 2 ký tự").max(150),
  phone: z.string().trim().min(6, "Số điện thoại không hợp lệ").max(40),
  customerScope: z.enum(["EXPORT", "DOMESTIC"]).default("EXPORT"),
  country: z.string().trim().max(100).optional().nullable(),
  email: z
    .string()
    .trim()
    .max(150)
    .optional()
    .nullable()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Email không hợp lệ"),
  website: z.string().trim().max(200).optional().nullable(),
  taxOrRegNumber: z.string().trim().max(300).optional().nullable(),
  repTitle: z.string().trim().max(100).optional().nullable(),
  repIdCardNo: z.string().trim().max(40).optional().nullable(),
  repIdCardDate: z.string().trim().max(40).optional().nullable(),
  repIdCardPlace: z.string().trim().max(200).optional().nullable(),
  businessRegFirstDate: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const bankAccountSchema = z.object({
  label: z.string().trim().min(2, "Tên gợi nhớ tối thiểu 2 ký tự").max(120),
  bankNameEn: z.string().trim().min(2, "Tên ngân hàng (EN) bắt buộc").max(250),
  bankNameVn: z.string().trim().max(250).optional().nullable(),
  branchName: z.string().trim().max(150).optional().nullable(),
  beneficiaryEn: z.string().trim().min(2, "Tên thụ hưởng (EN) bắt buộc").max(250),
  beneficiaryVn: z.string().trim().max(250).optional().nullable(),
  accountNumber: z.string().trim().min(5, "Số tài khoản tối thiểu 5 ký tự").max(60),
  currency: z.enum(["USD", "VND"]).default("USD"),
  swiftCode: z.string().trim().max(30).optional().nullable(),
  bankAddressEn: z.string().trim().max(300).optional().nullable(),
  bankAddressVn: z.string().trim().max(300).optional().nullable(),
  isDefaultExport: z.boolean().default(false),
  isDefaultVnd: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const companyProfileSchema = z.object({
  nameEn: z.string().trim().min(2).max(250),
  nameVn: z.string().trim().min(2).max(250),
  addressEn: z.string().trim().min(3).max(400),
  addressVn: z.string().trim().min(3).max(400),
  taxId: z.string().trim().min(5).max(40),
  phone: z.string().trim().min(6).max(40),
  email: z.string().trim().email(),
  website: z.string().trim().min(3).max(150),
  attnName: z.string().trim().min(2).max(120),
  representativeNameVn: z.string().trim().min(2).max(150),
  representativeNameEn: z.string().trim().min(2).max(150),
  representativeTitleEn: z.string().trim().min(2).max(100),
  representativeTitleVn: z.string().trim().min(2).max(100),
  repIdCardNo: z.string().trim().max(40).optional().nullable(),
  repIdCardDate: z.string().trim().max(40).optional().nullable(),
  repIdCardPlace: z.string().trim().max(200).optional().nullable(),
});

export const commercialDocLineSchema = z.object({
  itemName: z.string().trim().min(1, "Tên hàng hóa / dịch vụ bắt buộc").max(300),
  specification: z.string().trim().max(400).optional().nullable(),
  unitLabel: z.string().trim().min(1).max(30).default("MT"),
  quantity: z.coerce.number().min(0),
  unitPrice: z.coerce.number().min(0),
});

export const counterpartySnapshotSchema = z.object({
  companyName: z.string().trim().min(1, "Tên công ty đối tác bắt buộc").max(250),
  address: z.string().trim().max(500).default(""),
  representativeName: z.string().trim().max(150).default(""),
  repTitle: z.string().trim().max(100).optional().nullable(),
  phone: z.string().trim().max(40).default(""),
  email: z.string().trim().max(150).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  taxOrRegNumber: z.string().trim().max(300).optional().nullable(),
  country: z.string().trim().max(100).optional().nullable(),
  repIdCardNo: z.string().trim().max(40).optional().nullable(),
  repIdCardDate: z.string().trim().max(40).optional().nullable(),
  repIdCardPlace: z.string().trim().max(200).optional().nullable(),
  businessRegFirstDate: z.string().trim().max(40).optional().nullable(),
});

export const commercialDocUpsertSchema = z.object({
  docNumber: z.string().trim().max(60).optional(),
  scope: z.enum(["EXPORT", "DOMESTIC"]),
  docType: z.enum([
    "PRICE_QUOTATION",
    "PROFORMA_INVOICE",
    "COMMERCIAL_INVOICE",
    "SALES_CONTRACT",
    "DOMESTIC_BUNDLE",
  ]),
  domesticCategory: z
    .enum(["SERVICE_BUY", "GOODS_BUY", "GOODS_SELL"])
    .optional()
    .nullable(),
  vietArgoSide: z.enum(["SELLER", "BUYER"]).default("SELLER"),
  status: z.enum(["DRAFT", "ISSUED", "SIGNED", "CANCELLED"]).default("DRAFT"),
  issueDate: z.string().optional(),
  validUntilDate: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  shipmentId: z.string().optional().nullable(),
  parentDocId: z.string().optional().nullable(),
  bankAccountId: z.string().optional().nullable(),
  counterpartySnapshot: counterpartySnapshotSchema,

  incoterm: z.string().trim().default("FOB"),
  portOfLoading: z.string().trim().max(200).optional().nullable(),
  portOfDischarge: z.string().trim().max(200).optional().nullable(),
  placeOfDelivery: z.string().trim().max(200).optional().nullable(),
  vesselVoyageFlag: z.string().trim().max(200).optional().nullable(),
  countryOfOrigin: z.string().trim().max(100).default("Vietnam"),
  goodsDescription: z.string().trim().max(1000).optional().nullable(),
  notifyParty: z.string().trim().max(400).optional().nullable(),
  paymentMethod: z.enum(["TT", "LC", "DOMESTIC_TRANSFER"]).default("TT"),
  paymentTermText: z.string().trim().max(500).optional().nullable(),
  paymentDays: z.coerce.number().int().min(0).max(730).optional().nullable(),

  requiredDocsJson: z
    .array(
      z.object({
        key: z.string(),
        label: z.string().trim().min(1),
        checked: z.boolean(),
        isCustom: z.boolean().optional(),
      })
    )
    .optional()
    .nullable(),
  clausesJson: z
    .array(
      z.object({
        title: z.string().trim().min(1),
        body: z.string().trim(),
      })
    )
    .optional()
    .nullable(),

  currency: z.enum(["USD", "VND"]).default("USD"),
  taxMode: z.enum(["PERCENT", "FIXED_AMOUNT"]).default("PERCENT"),
  taxValue: z.coerce.number().min(0).default(0),

  depositMode: z.enum(["PERCENT", "FIXED_AMOUNT"]).default("PERCENT"),
  depositRateOrFixed: z.coerce.number().min(0).default(0),
  inheritedDepositExpected: z.coerce.number().min(0).optional().nullable(),
  overrideDepositActual: z.boolean().default(false),
  depositActualReceived: z.coerce.number().min(0).optional().nullable(),

  showSampleStamp: z.boolean().default(false),
  notes: z.string().trim().max(2000).optional().nullable(),

  lines: z.array(commercialDocLineSchema).min(1, "Cần ít nhất 1 dòng hàng hóa / dịch vụ"),
});

export type CounterpartySnapshot = z.infer<typeof counterpartySnapshotSchema>;
export type CommercialDocUpsertInput = z.infer<typeof commercialDocUpsertSchema>;
