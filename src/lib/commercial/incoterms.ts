/**
 * Incoterms 2020 Auto-Logic for VietArgo Export Commercial Documents
 * (Price Quotation, Proforma Invoice, Commercial Invoice, Sales Contract)
 *
 * Business rules from docs/session/ss_31_12/ss.md & note_quotation.md:
 * - Default blank logistics value is lowercase/non-bold "TBA" (rendered as "TBA" with normal font weight)
 * - FOB: requires Port of Loading -> Total label = "TOTAL FOB <POL>"
 * - CIF (with insurance): requires POL + POD -> Total label = "TOTAL CIF <POD>"
 * - CNF / C&F / CF (no insurance, separate group from CIF): requires POL + POD -> Total label = "TOTAL <CODE> <POD>"
 * - DP / DAP (delivered to warehouse, buyer pays import duty): requires POL + POD + Place of Delivery -> "TOTAL <CODE> <PLACE>"
 * - DDP (delivered duty paid): requires POL + POD + Place of Delivery -> "TOTAL DDP <PLACE>"
 */

export type ExportIncotermCode =
  | "FOB"
  | "CIF"
  | "CNF"
  | "C&F"
  | "CF"
  | "DP"
  | "DAP"
  | "DDP";

export interface IncotermOption {
  code: ExportIncotermCode;
  group: "FOB" | "CIF" | "CNF_GROUP" | "DELIVERED";
  labelVi: string;
  labelEn: string;
  requiresPol: boolean;
  requiresPod: boolean;
  requiresPlaceOfDelivery: boolean;
  includesInsurance: boolean;
}

export const EXPORT_INCOTERM_OPTIONS: readonly IncotermOption[] = [
  {
    code: "FOB",
    group: "FOB",
    labelVi: "FOB — Giao lên tàu tại cảng đi",
    labelEn: "FOB (Free On Board)",
    requiresPol: true,
    requiresPod: false,
    requiresPlaceOfDelivery: false,
    includesInsurance: false,
  },
  {
    code: "CIF",
    group: "CIF",
    labelVi: "CIF — Tiền hàng + Cước biển + Bảo hiểm",
    labelEn: "CIF (Cost, Insurance & Freight)",
    requiresPol: true,
    requiresPod: true,
    requiresPlaceOfDelivery: false,
    includesInsurance: true,
  },
  {
    code: "CNF",
    group: "CNF_GROUP",
    labelVi: "CNF — Tiền hàng + Cước biển (Không bảo hiểm)",
    labelEn: "CNF (Cost & Freight — No Insurance)",
    requiresPol: true,
    requiresPod: true,
    requiresPlaceOfDelivery: false,
    includesInsurance: false,
  },
  {
    code: "C&F",
    group: "CNF_GROUP",
    labelVi: "C&F — Tiền hàng + Cước biển (Không bảo hiểm)",
    labelEn: "C&F (Cost & Freight — No Insurance)",
    requiresPol: true,
    requiresPod: true,
    requiresPlaceOfDelivery: false,
    includesInsurance: false,
  },
  {
    code: "CF",
    group: "CNF_GROUP",
    labelVi: "CF — Tiền hàng + Cước biển (Không bảo hiểm)",
    labelEn: "CF (Cost & Freight — No Insurance)",
    requiresPol: true,
    requiresPod: true,
    requiresPlaceOfDelivery: false,
    includesInsurance: false,
  },
  {
    code: "DAP",
    group: "DELIVERED",
    labelVi: "DAP — Giao tận kho khách (Khách tự đóng thuế NK)",
    labelEn: "DAP (Delivered At Place)",
    requiresPol: true,
    requiresPod: true,
    requiresPlaceOfDelivery: true,
    includesInsurance: false,
  },
  {
    code: "DP",
    group: "DELIVERED",
    labelVi: "DP — Giao tận nơi (Khách tự đóng thuế NK)",
    labelEn: "DP (Delivered at Place)",
    requiresPol: true,
    requiresPod: true,
    requiresPlaceOfDelivery: true,
    includesInsurance: false,
  },
  {
    code: "DDP",
    group: "DELIVERED",
    labelVi: "DDP — Giao tận kho khách (VietArgo đóng thuế trọn gói)",
    labelEn: "DDP (Delivered Duty Paid)",
    requiresPol: true,
    requiresPod: true,
    requiresPlaceOfDelivery: true,
    includesInsurance: true,
  },
] as const;

export interface IncotermGroupChoice {
  id: "FOB" | "CIF" | "CNF_GROUP" | "DDP" | "DP";
  labelVi: string;
  anchorHint: string;
  defaultCode: ExportIncotermCode;
  variants?: ExportIncotermCode[];
}

/**
 * Exact 5-group Incoterms selector matching client's handwritten spec:
 * 1. FOB -> Port of Loading
 * 2. CIF -> Port of Discharge
 * 3. CNF / C&F / CF -> Port of Discharge (grouped)
 * 4. DDP -> Place of Delivery (free input, e.g. Dookki)
 * 5. DP (or DAP) -> Place of Delivery (free input)
 */
export const EXPORT_INCOTERM_GROUPS: readonly IncotermGroupChoice[] = [
  {
    id: "FOB",
    labelVi: "FOB (Port of Loading)",
    anchorHint: "Cảng đi (Port of Loading)",
    defaultCode: "FOB",
  },
  {
    id: "CIF",
    labelVi: "CIF (Port of Discharge — có bảo hiểm)",
    anchorHint: "Cảng đến (Port of Discharge)",
    defaultCode: "CIF",
  },
  {
    id: "CNF_GROUP",
    labelVi: "CNF / C&F / CF (Port of Discharge — không bảo hiểm)",
    anchorHint: "Cảng đến (Port of Discharge)",
    defaultCode: "CNF",
    variants: ["CNF", "C&F", "CF"],
  },
  {
    id: "DDP",
    labelVi: "DDP (Place of Delivery — VietArgo đóng thuế NK)",
    anchorHint: "Nơi giao hàng (Place of Delivery)",
    defaultCode: "DDP",
  },
  {
    id: "DP",
    labelVi: "DP / DAP (Place of Delivery — khách đóng thuế NK)",
    anchorHint: "Nơi giao hàng (Place of Delivery)",
    defaultCode: "DP",
    variants: ["DP", "DAP"],
  },
] as const;

export function getIncotermGroupId(code: string): IncotermGroupChoice["id"] {
  const upper = (code || "FOB").trim().toUpperCase();
  if (upper === "CIF") return "CIF";
  if (upper === "CNF" || upper === "C&F" || upper === "CF") return "CNF_GROUP";
  if (upper === "DDP") return "DDP";
  if (upper === "DP" || upper === "DAP") return "DP";
  return "FOB";
}

export const DEFAULT_TBA_VALUE = "TBA";
export const DEFAULT_POL = "HO CHI MINH PORT, VIETNAM";

export function getIncotermRule(code: string): IncotermOption {
  const upper = (code || "FOB").trim().toUpperCase();
  const found = EXPORT_INCOTERM_OPTIONS.find((opt) => opt.code === upper);
  return found ?? EXPORT_INCOTERM_OPTIONS[0];
}

export function cleanLogisticsValue(val?: string | null): string {
  const trimmed = (val || "").trim();
  if (!trimmed || trimmed.toUpperCase() === "TBA") {
    return DEFAULT_TBA_VALUE;
  }
  return trimmed;
}

export function isTbaValue(val?: string | null): boolean {
  const trimmed = (val || "").trim();
  return !trimmed || trimmed.toUpperCase() === "TBA";
}

export interface ResolvedIncotermsLogistics {
  rule: IncotermOption;
  portOfLoading: string;
  portOfDischarge: string;
  placeOfDelivery: string;
  vesselVoyageFlag: string;
  /** Dynamic total row heading, e.g. "TOTAL FOB HO CHI MINH PORT, VIETNAM" */
  totalRowLabel: string;
  /** Compact Terms of Delivery display, e.g. "CIF TOKYO PORT" */
  termsOfDeliveryLabel: string;
  missingRequiredFields: ("portOfLoading" | "portOfDischarge" | "placeOfDelivery")[];
}

export function resolveIncotermsLogistics(input: {
  incoterm: string;
  portOfLoading?: string | null;
  portOfDischarge?: string | null;
  placeOfDelivery?: string | null;
  vesselVoyageFlag?: string | null;
}): ResolvedIncotermsLogistics {
  const rule = getIncotermRule(input.incoterm);
  const pol = cleanLogisticsValue(input.portOfLoading);
  const pod = cleanLogisticsValue(input.portOfDischarge);
  const place = cleanLogisticsValue(input.placeOfDelivery);
  const vessel = cleanLogisticsValue(input.vesselVoyageFlag);

  const missingRequiredFields: ("portOfLoading" | "portOfDischarge" | "placeOfDelivery")[] = [];
  if (rule.requiresPol && isTbaValue(pol)) missingRequiredFields.push("portOfLoading");
  if (rule.requiresPod && isTbaValue(pod)) missingRequiredFields.push("portOfDischarge");
  if (rule.requiresPlaceOfDelivery && isTbaValue(place)) {
    missingRequiredFields.push("placeOfDelivery");
  }

  let anchorLocation = pol;
  if (rule.requiresPlaceOfDelivery) {
    anchorLocation = isTbaValue(place) ? DEFAULT_TBA_VALUE : place;
  } else if (rule.requiresPod) {
    anchorLocation = isTbaValue(pod) ? DEFAULT_TBA_VALUE : pod;
  } else {
    anchorLocation = isTbaValue(pol) ? DEFAULT_POL : pol;
  }

  const anchorUpper = anchorLocation === DEFAULT_TBA_VALUE ? DEFAULT_TBA_VALUE : anchorLocation.toUpperCase();
  const termsOfDeliveryLabel = `${rule.code} ${anchorUpper}`.trim();
  const totalRowLabel = `TOTAL ${termsOfDeliveryLabel}`.trim();

  return {
    rule,
    portOfLoading: pol,
    portOfDischarge: rule.requiresPod ? pod : isTbaValue(pod) ? DEFAULT_TBA_VALUE : pod,
    placeOfDelivery: rule.requiresPlaceOfDelivery
      ? place
      : isTbaValue(place)
        ? DEFAULT_TBA_VALUE
        : place,
    vesselVoyageFlag: vessel,
    totalRowLabel,
    termsOfDeliveryLabel,
    missingRequiredFields,
  };
}
