"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  Building2,
  Download,
  FileSignature,
  FileText,
  Landmark,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { Modal } from "@/components/ui/Modal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import {
  DEFAULT_POL,
  EXPORT_INCOTERM_GROUPS,
  getIncotermGroupId,
  resolveIncotermsLogistics,
} from "@/lib/commercial/incoterms";
import { calculateCommercialTotals } from "@/lib/commercial/deposit-calculator";
import {
  formatUsdAmount,
  usdToEnglishWords,
  vndToVietnameseWords,
} from "@/lib/commercial/number-to-words";
import {
  DEFAULT_EXPORT_SC_CLAUSES,
  DEFAULT_REQUIRED_DOCS,
  type ContractClauseItem,
  type RequiredDocItem,
} from "@/lib/commercial/schemas";
import {
  BankAccountsManager,
  type BankAccountRow,
} from "./BankAccountsManager";
import type {
  CommercialDocDto,
  CompanyProfileDto,
} from "./CommercialPrintModal";

const CommercialPrintModal = dynamic(
  () => import("./CommercialPrintModal").then((m) => m.CommercialPrintModal),
  { ssr: false },
);
import {
  QuickCreateModal,
  type QuickCreatedCustomer,
} from "./QuickCreateModal";
import type { CustomerRow } from "./CustomersTab";

type MainTab = "export" | "domestic" | "banks" | "company";

const EXPORT_TYPE_LABELS: Record<string, string> = {
  PRICE_QUOTATION: "Báo giá",
  PROFORMA_INVOICE: "PI",
  COMMERCIAL_INVOICE: "CI",
  SALES_CONTRACT: "Hợp đồng XK (SC)",
};

const DOMESTIC_CAT_LABELS: Record<string, string> = {
  SERVICE_BUY: "Dịch vụ (Mua)",
  GOODS_BUY: "Hàng hóa (Mua)",
  GOODS_SELL: "Hàng hóa (Bán)",
};

interface LineFormRow {
  itemName: string;
  specification: string;
  unitLabel: string;
  quantity: string;
  unitPrice: string;
}

export function CommercialWorkspace() {
  const [tab, setTab] = useState<MainTab>("export");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [documents, setDocuments] = useState<CommercialDocDto[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [banks, setBanks] = useState<BankAccountRow[]>([]);
  const [company, setCompany] = useState<CompanyProfileDto | null>(null);
  const [shipments, setShipments] = useState<
    {
      id: string;
      code: string;
      buyerName: string;
      containerCount: number;
      containerType: string;
    }[]
  >([]);
  const [shipmentId, setShipmentId] = useState("");
  const [pullingCont, setPullingCont] = useState(false);

  // Print preview modal
  const [previewDoc, setPreviewDoc] = useState<CommercialDocDto | null>(null);

  // Quick-create customer overlay
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);

  // Document Editor Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Editor form state
  const [scope, setScope] = useState<"EXPORT" | "DOMESTIC">("EXPORT");
  const [docType, setDocType] =
    useState<CommercialDocDto["docType"]>("PRICE_QUOTATION");
  const [domesticCategory, setDomesticCategory] = useState<
    "SERVICE_BUY" | "GOODS_BUY" | "GOODS_SELL"
  >("GOODS_SELL");
  const [vietArgoSide, setVietArgoSide] = useState<"SELLER" | "BUYER">(
    "SELLER",
  );
  const [docNumber, setDocNumber] = useState("");
  const [status, setStatus] = useState<
    "DRAFT" | "ISSUED" | "SIGNED" | "CANCELLED"
  >("DRAFT");
  const [issueDate, setIssueDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [validUntilDate, setValidUntilDate] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [parentDocId, setParentDocId] = useState<string | null>(null);
  const [bankAccountId, setBankAccountId] = useState("");

  // Counterparty snapshot fields
  const [cpName, setCpName] = useState("");
  const [cpAddress, setCpAddress] = useState("");
  const [cpRep, setCpRep] = useState("");
  const [cpRepTitle, setCpRepTitle] = useState("");
  const [cpPhone, setCpPhone] = useState("");
  const [cpEmail, setCpEmail] = useState("");
  const [cpWebsite, setCpWebsite] = useState("");
  const [cpTax, setCpTax] = useState("");

  // Logistics & Incoterms
  const [incoterm, setIncoterm] = useState("FOB");
  const [portOfLoading, setPortOfLoading] = useState(DEFAULT_POL);
  const [portOfDischarge, setPortOfDischarge] = useState("TBA");
  const [placeOfDelivery, setPlaceOfDelivery] = useState("TBA");
  const [vesselVoyageFlag, setVesselVoyageFlag] = useState("TBA");
  const [countryOfOrigin, setCountryOfOrigin] = useState("Vietnam");
  const [goodsDescription, setGoodsDescription] = useState(
    "wood charcoal in 100% new 10 kg cartons; packaging design provided and approved by the Consignee.",
  );
  const [notifyParty, setNotifyParty] = useState("SAME AS CONSIGNEE");
  const [paymentMethod, setPaymentMethod] = useState<
    "TT" | "LC" | "DOMESTIC_TRANSFER"
  >("TT");
  const [paymentTermText, setPaymentTermText] = useState(
    "T/T: 50% deposit upon PI confirmation, 50% balance against copy of B/L.",
  );
  const [paymentDays, setPaymentDays] = useState("30");

  // Required docs + custom input
  const [requiredDocs, setRequiredDocs] = useState<RequiredDocItem[]>(
    DEFAULT_REQUIRED_DOCS,
  );
  const [newReqDocLabel, setNewReqDocLabel] = useState("");
  const [clauses, setClauses] = useState<ContractClauseItem[]>(
    DEFAULT_EXPORT_SC_CLAUSES,
  );

  // Financials & Deposit
  const [currency, setCurrency] = useState<"USD" | "VND">("USD");
  const [taxMode, setTaxMode] = useState<"PERCENT" | "FIXED_AMOUNT">("PERCENT");
  const [taxValue, setTaxValue] = useState("0");
  const [depositMode, setDepositMode] = useState<"PERCENT" | "FIXED_AMOUNT">(
    "PERCENT",
  );
  const [depositRateOrFixed, setDepositRateOrFixed] = useState("50");
  const [inheritedDepositExpected, setInheritedDepositExpected] =
    useState<string>("");
  const [overrideDepositActual, setOverrideDepositActual] = useState(false);
  const [depositActualReceived, setDepositActualReceived] = useState("");
  const [showSampleStamp, setShowSampleStamp] = useState(true);

  const [lines, setLines] = useState<LineFormRow[]>([
    {
      itemName: "Hardwood BBQ Charcoal (10kg Carton)",
      specification: "Length 5-20cm, moisture < 8%",
      unitLabel: "MT",
      quantity: "21.5",
      unitPrice: "930",
    },
  ]);

  // Company profile form state
  const [savingCompany, setSavingCompany] = useState(false);

  const loadAll = async (spinner = false) => {
    if (spinner) setLoading(true);
    try {
      const [docsRes, custRes, banksRes, compRes, shipsRes] = await Promise.all(
        [
          apiFetch<{ documents: CommercialDocDto[] }>("/api/admin/commercial"),
          apiFetch<{ customers: CustomerRow[] }>("/api/admin/customers"),
          apiFetch<{ banks: BankAccountRow[] }>("/api/admin/banks"),
          apiFetch<{ profile: CompanyProfileDto }>(
            "/api/admin/company-profile",
          ),
          apiFetch<{
            shipments: {
              id: string;
              code: string;
              buyerName: string;
              containerCount: number;
              containerType: string;
            }[];
          }>("/api/admin/shipments"),
        ],
      );
      if (docsRes.ok && docsRes.data)
        setDocuments(docsRes.data.documents || []);
      if (custRes.ok && custRes.data)
        setCustomers(custRes.data.customers || []);
      if (banksRes.ok && banksRes.data) setBanks(banksRes.data.banks || []);
      if (compRes.ok && compRes.data) setCompany(compRes.data.profile);
      if (shipsRes.ok && shipsRes.data)
        setShipments(shipsRes.data.shipments || []);
    } finally {
      if (spinner) setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(true);
  }, []);

  const liveLogistics = useMemo(
    () =>
      resolveIncotermsLogistics({
        incoterm,
        portOfLoading,
        portOfDischarge,
        placeOfDelivery,
        vesselVoyageFlag,
      }),
    [
      incoterm,
      portOfLoading,
      portOfDischarge,
      placeOfDelivery,
      vesselVoyageFlag,
    ],
  );

  const liveTotals = useMemo(
    () =>
      calculateCommercialTotals({
        lines: lines.map((l) => ({
          quantity: Number(l.quantity) || 0,
          unitPrice: Number(l.unitPrice) || 0,
        })),
        currency,
        taxMode,
        taxValue: Number(taxValue) || 0,
        depositMode,
        depositRateOrFixed: Number(depositRateOrFixed) || 0,
        inheritedDepositExpected:
          inheritedDepositExpected !== ""
            ? Number(inheritedDepositExpected)
            : null,
        overrideDepositActual,
        depositActualReceived:
          overrideDepositActual && depositActualReceived !== ""
            ? Number(depositActualReceived)
            : null,
      }),
    [
      lines,
      currency,
      taxMode,
      taxValue,
      depositMode,
      depositRateOrFixed,
      inheritedDepositExpected,
      overrideDepositActual,
      depositActualReceived,
    ],
  );

  const applyCustomer = (c: CustomerRow | QuickCreatedCustomer) => {
    setCustomerId(c.id);
    setCpName(c.companyName);
    setCpAddress(c.address);
    setCpRep(c.representativeName);
    setCpRepTitle(c.repTitle || "");
    setCpPhone(c.phone);
    setCpEmail(c.email || "");
    setCpWebsite(c.website || "");
    setCpTax(c.taxOrRegNumber || "");
  };

  const openNewDoc = (
    targetScope: "EXPORT" | "DOMESTIC",
    targetType: CommercialDocDto["docType"],
  ) => {
    setEditingId(null);
    setParentDocId(null);
    setShipmentId("");
    setEditorError(null);
    setScope(targetScope);
    setDocType(targetType);
    setDocNumber("");
    setStatus("DRAFT");
    setIssueDate(new Date().toISOString().slice(0, 10));
    setValidUntilDate("");
    setCustomerId("");
    setCpName("");
    setCpAddress("");
    setCpRep("");
    setCpRepTitle("");
    setCpPhone("");
    setCpEmail("");
    setCpWebsite("");
    setCpTax("");

    if (targetScope === "EXPORT") {
      setVietArgoSide("SELLER");
      setCurrency("USD");
      setPaymentMethod("TT");
      setTaxMode("PERCENT");
      setTaxValue("0");
      setIncoterm("FOB");
      setPortOfLoading(DEFAULT_POL);
      setPortOfDischarge("TBA");
      setPlaceOfDelivery("TBA");
      setVesselVoyageFlag("TBA");
      setCountryOfOrigin("Vietnam");
      setNotifyParty("SAME AS CONSIGNEE");
      setGoodsDescription(
        "wood charcoal in 100% new 10 kg cartons; packaging design provided and approved by the Consignee.",
      );
      setPaymentTermText(
        "T/T: 50% deposit upon PI confirmation, 50% balance against copy of B/L.",
      );
      setDepositMode("PERCENT");
      setDepositRateOrFixed(targetType === "PRICE_QUOTATION" ? "0" : "50");
      setInheritedDepositExpected("");
      setOverrideDepositActual(false);
      setDepositActualReceived("");
      setShowSampleStamp(true);
      setRequiredDocs(DEFAULT_REQUIRED_DOCS.map((d) => ({ ...d })));
      setClauses(DEFAULT_EXPORT_SC_CLAUSES.map((c) => ({ ...c })));
      const defBank =
        banks.find((b) => b.isDefaultExport) ||
        banks.find((b) => b.currency === "USD");
      setBankAccountId(defBank?.id || "");
      setLines([
        {
          itemName: "Wood Charcoal (10kg Carton)",
          specification: "100% natural hardwood, moisture < 8%",
          unitLabel: "MT",
          quantity: "21.5",
          unitPrice: "930",
        },
      ]);
    } else {
      setDomesticCategory("GOODS_SELL");
      setVietArgoSide("SELLER");
      setCurrency("VND");
      setPaymentMethod("DOMESTIC_TRANSFER");
      setTaxMode("PERCENT");
      setTaxValue("8");
      setPaymentDays("30");
      setDepositMode("PERCENT");
      setDepositRateOrFixed("0");
      setInheritedDepositExpected("");
      setOverrideDepositActual(false);
      setDepositActualReceived("");
      setShowSampleStamp(true);
      const defVnd =
        banks.find((b) => b.isDefaultVnd) ||
        banks.find((b) => b.currency === "VND");
      setBankAccountId(defVnd?.id || "");
      setLines([
        {
          itemName: "Than củi xuất khẩu đóng bao PP 20kg",
          specification: "Độ ẩm < 10%, không vụn",
          unitLabel: "KG",
          quantity: "10000",
          unitPrice: "15000",
        },
      ]);
    }

    setEditorOpen(true);
  };

  const openEditDoc = (d: CommercialDocDto) => {
    setEditingId(d.id);
    setParentDocId(d.parentDocId);
    setShipmentId(d.shipmentId || "");
    setEditorError(null);
    setScope(d.scope);
    setDocType(d.docType);
    setDomesticCategory(d.domesticCategory || "GOODS_SELL");
    setVietArgoSide(d.vietArgoSide);
    setDocNumber(d.docNumber);
    setStatus(d.status);
    setIssueDate(new Date(d.issueDate).toISOString().slice(0, 10));
    setValidUntilDate(
      d.validUntilDate
        ? new Date(d.validUntilDate).toISOString().slice(0, 10)
        : "",
    );
    setCustomerId(d.customerId || "");
    setBankAccountId(d.bankAccountId || "");

    const cp = d.counterpartySnapshot;
    setCpName(cp?.companyName || "");
    setCpAddress(cp?.address || "");
    setCpRep(cp?.representativeName || "");
    setCpRepTitle(cp?.repTitle || "");
    setCpPhone(cp?.phone || "");
    setCpEmail(cp?.email || "");
    setCpWebsite(cp?.website || "");
    setCpTax(cp?.taxOrRegNumber || "");

    setIncoterm(d.incoterm || "FOB");
    setPortOfLoading(d.portOfLoading || DEFAULT_POL);
    setPortOfDischarge(d.portOfDischarge || "TBA");
    setPlaceOfDelivery(d.placeOfDelivery || "TBA");
    setVesselVoyageFlag(d.vesselVoyageFlag || "TBA");
    setCountryOfOrigin(d.countryOfOrigin || "Vietnam");
    setGoodsDescription(d.goodsDescription || "");
    setNotifyParty(d.notifyParty || "");
    setPaymentMethod(d.paymentMethod);
    setPaymentTermText(d.paymentTermText || "");
    setPaymentDays(d.paymentDays !== null ? String(d.paymentDays) : "30");
    setRequiredDocs(
      d.requiredDocsJson && d.requiredDocsJson.length > 0
        ? d.requiredDocsJson
        : DEFAULT_REQUIRED_DOCS.map((x) => ({ ...x })),
    );
    setClauses(
      d.clausesJson && d.clausesJson.length > 0
        ? d.clausesJson
        : DEFAULT_EXPORT_SC_CLAUSES.map((x) => ({ ...x })),
    );
    setCurrency(d.currency);
    setTaxMode(d.taxMode);
    setTaxValue(String(d.taxValue));
    setDepositMode(d.depositMode);
    setDepositRateOrFixed(String(d.depositRateOrFixed));
    setInheritedDepositExpected(
      d.docType === "COMMERCIAL_INVOICE" ? String(d.depositExpectedAmount) : "",
    );
    setOverrideDepositActual(d.overrideDepositActual);
    setDepositActualReceived(
      d.depositActualReceived !== null ? String(d.depositActualReceived) : "",
    );
    setShowSampleStamp(d.showSampleStamp !== false);
    setLines(
      d.lines.map((l) => ({
        itemName: l.itemName,
        specification: l.specification || "",
        unitLabel: l.unitLabel,
        quantity: String(l.quantity),
        unitPrice: String(l.unitPrice),
      })),
    );
    setEditorOpen(true);
  };

  /** 1-Click conversion: QT -> PI, PI -> CI, PI -> SALES_CONTRACT */
  const openConvertDoc = (
    source: CommercialDocDto,
    targetType: "PROFORMA_INVOICE" | "COMMERCIAL_INVOICE" | "SALES_CONTRACT",
  ) => {
    openEditDoc(source);
    setEditingId(null);
    setParentDocId(source.id);
    setDocType(targetType);
    setDocNumber("");
    setStatus("DRAFT");
    setIssueDate(new Date().toISOString().slice(0, 10));
    if (!source.bankAccountId) {
      const defBank =
        banks.find((b) => b.isDefaultExport) ||
        banks.find((b) => b.currency === "USD");
      setBankAccountId(defBank?.id || "");
    }
    if (
      targetType === "PROFORMA_INVOICE" &&
      Number(source.depositRateOrFixed) === 0
    ) {
      setDepositMode("PERCENT");
      setDepositRateOrFixed("50");
    }
    if (targetType === "COMMERCIAL_INVOICE") {
      setInheritedDepositExpected(String(source.depositExpectedAmount));
      setOverrideDepositActual(false);
      setDepositActualReceived("");
      setShowSampleStamp(true);
    }
  };

  /** Optional 1-click helper: pull actual loaded tonnage (MT) from a CONT Shipment Tab 4 into CI/PI lines */
  const handlePullFromCont = async (targetShipmentId: string) => {
    if (!targetShipmentId) return;
    setPullingCont(true);
    setEditorError(null);
    try {
      const res = await apiFetch<{
        shipment?: {
          id: string;
          code: string;
          buyerName: string;
          polPort: string | null;
          podPort: string | null;
          containers: {
            loadItems: {
              skuLabel: string;
              actualQty: number;
              plannedQty: number;
              unitNetWeightKg: string | number;
              totalNetWeightKg: string | number;
            }[];
          }[];
        };
      }>(`/api/admin/shipments/${targetShipmentId}`);
      if (!res.ok || !res.data?.shipment) {
        setEditorError(
          res.error || "Không tải được dữ liệu sản lượng từ CONT.",
        );
        return;
      }
      const ship = res.data.shipment;
      const bySku = new Map<string, { qty: number; netKg: number }>();
      for (const cont of ship.containers || []) {
        for (const item of cont.loadItems || []) {
          const effectiveQty =
            item.actualQty > 0 ? item.actualQty : item.plannedQty;
          const netKg =
            Number(item.totalNetWeightKg) > 0
              ? Number(item.totalNetWeightKg)
              : effectiveQty * Number(item.unitNetWeightKg || 0);
          const prev = bySku.get(item.skuLabel) || { qty: 0, netKg: 0 };
          bySku.set(item.skuLabel, {
            qty: prev.qty + effectiveQty,
            netKg: prev.netKg + netKg,
          });
        }
      }

      if (bySku.size === 0) {
        setEditorError(
          `Hồ sơ ${ship.code} chưa có sản lượng đóng hàng ở Tab 4.`,
        );
        return;
      }

      const existingPrice = lines[0]?.unitPrice || "930";
      const pulledLines: LineFormRow[] = Array.from(bySku.entries()).map(
        ([sku, agg]) => ({
          itemName: sku,
          specification: `${agg.qty.toLocaleString("en-US")} pcs/bags (${Math.round(agg.netKg).toLocaleString("en-US")} kg Net)`,
          unitLabel: "MT",
          quantity: String(Math.round((agg.netKg / 1000) * 1000) / 1000),
          unitPrice: existingPrice,
        }),
      );

      setLines(pulledLines);
      if (ship.polPort && (!portOfLoading || portOfLoading === DEFAULT_POL)) {
        setPortOfLoading(ship.polPort);
      }
      if (ship.podPort && (!portOfDischarge || portOfDischarge === "TBA")) {
        setPortOfDischarge(ship.podPort);
      }
      if (!cpName.trim()) {
        setCpName(ship.buyerName);
      }
    } finally {
      setPullingCont(false);
    }
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError(null);
    if (!cpName.trim()) {
      setEditorError(
        "Vui lòng chọn hoặc nhập Tên công ty khách hàng / đối tác.",
      );
      return;
    }
    if (scope === "EXPORT" && liveLogistics.missingRequiredFields.length > 0) {
      const labels: Record<string, string> = {
        portOfLoading: "Port of Loading",
        portOfDischarge: "Port of Discharge",
        placeOfDelivery: "Place of Delivery",
      };
      setEditorError(
        `Điều kiện ${incoterm} bắt buộc nhập: ${liveLogistics.missingRequiredFields
          .map((f) => labels[f])
          .join(", ")}.`,
      );
      return;
    }

    setSavingDoc(true);
    try {
      const payload = {
        docNumber: docNumber.trim() || undefined,
        scope,
        docType,
        domesticCategory: scope === "DOMESTIC" ? domesticCategory : null,
        vietArgoSide,
        status,
        issueDate,
        validUntilDate: validUntilDate || null,
        customerId: customerId || null,
        shipmentId: shipmentId || null,
        parentDocId,
        bankAccountId: bankAccountId || null,
        counterpartySnapshot: {
          companyName: cpName.trim(),
          address: cpAddress.trim(),
          representativeName: cpRep.trim(),
          repTitle: cpRepTitle.trim() || null,
          phone: cpPhone.trim(),
          email: cpEmail.trim() || null,
          website: cpWebsite.trim() || null,
          taxOrRegNumber: cpTax.trim() || null,
        },
        incoterm,
        portOfLoading: portOfLoading.trim() || DEFAULT_POL,
        portOfDischarge: portOfDischarge.trim() || "TBA",
        placeOfDelivery: placeOfDelivery.trim() || "TBA",
        vesselVoyageFlag: vesselVoyageFlag.trim() || "TBA",
        countryOfOrigin: countryOfOrigin.trim() || "Vietnam",
        goodsDescription: goodsDescription.trim() || null,
        notifyParty: notifyParty.trim() || null,
        paymentMethod,
        paymentTermText: paymentTermText.trim() || null,
        paymentDays: paymentDays ? Number(paymentDays) : null,
        requiredDocsJson: scope === "EXPORT" ? requiredDocs : null,
        clausesJson: docType === "SALES_CONTRACT" ? clauses : null,
        currency,
        taxMode,
        taxValue: Number(taxValue) || 0,
        depositMode,
        depositRateOrFixed: Number(depositRateOrFixed) || 0,
        inheritedDepositExpected:
          inheritedDepositExpected !== ""
            ? Number(inheritedDepositExpected)
            : null,
        overrideDepositActual,
        depositActualReceived:
          overrideDepositActual && depositActualReceived !== ""
            ? Number(depositActualReceived)
            : null,
        showSampleStamp,
        lines: lines.map((l) => ({
          itemName: l.itemName.trim(),
          specification: l.specification.trim() || null,
          unitLabel: l.unitLabel.trim() || (scope === "EXPORT" ? "MT" : "KG"),
          quantity: Number(l.quantity) || 0,
          unitPrice: Number(l.unitPrice) || 0,
        })),
      };

      const res = editingId
        ? await apiFetch<{ document: CommercialDocDto }>(
            `/api/admin/commercial/${editingId}`,
            {
              method: "PATCH",
              body: JSON.stringify(payload),
            },
          )
        : await apiFetch<{ document: CommercialDocDto }>(
            "/api/admin/commercial",
            {
              method: "POST",
              body: JSON.stringify(payload),
            },
          );

      if (!res.ok) {
        setEditorError(res.error || "Không thể lưu chứng từ.");
        return;
      }

      setEditorOpen(false);
      setMsg(
        editingId
          ? `Đã cập nhật chứng từ ${res.data?.document.docNumber}.`
          : `Đã tạo mới chứng từ ${res.data?.document.docNumber}.`,
      );
      await loadAll(false);
    } finally {
      setSavingDoc(false);
    }
  };

  const [deletingDoc, setDeletingDoc] = useState<CommercialDocDto | null>(null);
  const [deletingDocBusy, setDeletingDocBusy] = useState(false);

  const handleDeleteDoc = (d: CommercialDocDto) => {
    setDeletingDoc(d);
  };

  const confirmDeleteDoc = async () => {
    if (!deletingDoc) return;
    const d = deletingDoc;
    setDeletingDocBusy(true);
    try {
      const res = await apiFetch(`/api/admin/commercial/${d.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setErr(res.error || "Không thể xóa chứng từ.");
        return;
      }
      setMsg(`Đã xóa ${d.docNumber}.`);
      await loadAll(false);
    } finally {
      setDeletingDocBusy(false);
      setDeletingDoc(null);
    }
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company) return;
    setSavingCompany(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ profile: CompanyProfileDto }>(
        "/api/admin/company-profile",
        {
          method: "PATCH",
          body: JSON.stringify(company),
        },
      );
      if (!res.ok || !res.data) {
        setErr(res.error || "Không thể cập nhật thông tin công ty.");
        return;
      }
      setCompany(res.data.profile);
      setMsg("Đã lưu thông tin pháp nhân Công ty VietArgo.");
    } finally {
      setSavingCompany(false);
    }
  };

  const exportDocs = documents.filter((d) => d.scope === "EXPORT");
  const domesticDocs = documents.filter((d) => d.scope === "DOMESTIC");

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#0d1b2a]">Hợp đồng</h1>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#e9e2d5] pb-3">
        {[
          {
            id: "export",
            label: `Xuất khẩu (${exportDocs.length})`,
            icon: FileText,
          },
          {
            id: "domestic",
            label: `Nội địa · TN (${domesticDocs.length})`,
            icon: FileSignature,
          },
          {
            id: "banks",
            label: `Tài khoản Ngân hàng (${banks.length})`,
            icon: Landmark,
          },
          { id: "company", label: "Thông tin Công ty", icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as MainTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                tab === t.id
                  ? "bg-[#217d3d] text-white"
                  : "border border-[#e9e2d5] bg-white text-slate-700 hover:bg-stone-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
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
        <div className="py-12 text-center text-sm text-slate-500">
          Đang tải dữ liệu...
        </div>
      ) : tab === "export" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["PRICE_QUOTATION", "+ Tạo Báo giá"],
                ["PROFORMA_INVOICE", "+ Tạo PI"],
                ["COMMERCIAL_INVOICE", "+ Tạo CI"],
                ["SALES_CONTRACT", "+ Tạo HĐXK"],
              ] as const
            ).map(([typeKey, label]) => (
              <button
                key={typeKey}
                type="button"
                onClick={() => openNewDoc("EXPORT", typeKey)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3 py-2 text-xs font-semibold text-white hover:bg-[#196330]"
              >
                {label}
              </button>
            ))}
          </div>

          {exportDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
              Chưa có chứng từ xuất khẩu nào. Bấm nút phía trên để lập Báo giá /
              PI / CI đầu tiên.
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="space-y-2.5 md:hidden">
                {exportDocs.map((d) => (
                  <div
                    key={d.id}
                    className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-extrabold text-[#217d3d]">
                          {d.docNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {new Date(d.issueDate).toLocaleDateString("vi-VN")} ·{" "}
                          {d.incoterm}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#217d3d]">
                        {EXPORT_TYPE_LABELS[d.docType] || d.docType}
                      </span>
                    </div>

                    <div>
                      <div className="text-sm font-bold text-[#0d1b2a]">
                        {d.counterpartySnapshot?.companyName}
                      </div>
                      {d.overrideDepositActual && (
                        <span className="mt-1 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Đã điều chỉnh cọc thực nhận
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between rounded-lg bg-[#faf6ef] px-3 py-2">
                      <span className="text-xs font-semibold text-slate-600">
                        Tổng tiền
                      </span>
                      <div className="text-right">
                        <div className="font-mono text-sm font-extrabold text-[#0d1b2a]">
                          ${formatUsdAmount(Number(d.totalAmount))}
                        </div>
                        {Number(d.depositExpectedAmount) > 0 && (
                          <div className="text-[10px] text-slate-500">
                            Còn lại: $
                            {formatUsdAmount(Number(d.balanceDueAmount))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(d)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 active:bg-slate-100"
                      >
                        <Printer className="h-3.5 w-3.5" /> In / PDF
                      </button>
                      <a
                        href={`/api/admin/commercial/${d.id}/docx`}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#217d3d] bg-[#eef7f1] px-2.5 py-1.5 text-xs font-bold text-[#217d3d] active:bg-[#217d3d] active:text-white"
                      >
                        <Download className="h-3.5 w-3.5" /> Word (.docx)
                      </a>
                      {d.docType === "PRICE_QUOTATION" && (
                        <button
                          type="button"
                          onClick={() => openConvertDoc(d, "PROFORMA_INVOICE")}
                          className="col-span-2 inline-flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-700 active:bg-sky-100"
                        >
                          <ArrowRight className="h-3.5 w-3.5" /> Chuyển sang PI
                        </button>
                      )}
                      {d.docType === "PROFORMA_INVOICE" && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openConvertDoc(d, "COMMERCIAL_INVOICE")
                            }
                            className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 active:bg-emerald-100"
                          >
                            <ArrowRight className="h-3.5 w-3.5" /> Tạo CI
                          </button>
                          <button
                            type="button"
                            onClick={() => openConvertDoc(d, "SALES_CONTRACT")}
                            className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700 active:bg-indigo-100"
                          >
                            <ArrowRight className="h-3.5 w-3.5" /> Tạo HĐ
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditDoc(d)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(d)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/50 px-2.5 py-1.5 text-xs font-semibold text-red-600 active:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Xóa
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden overflow-x-auto rounded-xl border border-[#e9e2d5] bg-white md:block">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#faf6ef] text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Số chứng từ</th>
                      <th className="px-3 py-2.5 font-semibold">Loại</th>
                      <th className="px-3 py-2.5 font-semibold">Khách hàng</th>
                      <th className="px-3 py-2.5 font-semibold">Incoterms</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Tổng tiền
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Chuyển đổi & Xuất file
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efe8dc]">
                    {exportDocs.map((d) => (
                      <tr key={d.id} className="hover:bg-[#fffdf9]">
                        <td className="px-3 py-2.5 font-mono font-bold text-[#217d3d]">
                          {d.docNumber}
                          <div className="font-sans text-[10px] font-normal text-slate-500">
                            {new Date(d.issueDate).toLocaleDateString("vi-VN")}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-800">
                          {EXPORT_TYPE_LABELS[d.docType] || d.docType}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[#0d1b2a]">
                            {d.counterpartySnapshot?.companyName}
                          </div>
                          {d.overrideDepositActual && (
                            <span className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Đã điều chỉnh cọc thực nhận
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          {d.incoterm}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-[#0d1b2a]">
                          ${formatUsdAmount(Number(d.totalAmount))}
                          {Number(d.depositExpectedAmount) > 0 && (
                            <div className="text-[10px] font-normal text-slate-500">
                              Còn lại: $
                              {formatUsdAmount(Number(d.balanceDueAmount))}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                            {d.docType === "PRICE_QUOTATION" && (
                              <button
                                type="button"
                                onClick={() =>
                                  openConvertDoc(d, "PROFORMA_INVOICE")
                                }
                                className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                              >
                                <ArrowRight className="h-3 w-3" /> PI
                              </button>
                            )}
                            {d.docType === "PROFORMA_INVOICE" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openConvertDoc(d, "COMMERCIAL_INVOICE")
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                >
                                  <ArrowRight className="h-3 w-3" /> CI
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openConvertDoc(d, "SALES_CONTRACT")
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                                >
                                  <ArrowRight className="h-3 w-3" /> HĐ
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(d)}
                              className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                              title="Xem trước & In PDF A4"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={`/api/admin/commercial/${d.id}/docx`}
                              className="rounded border border-[#217d3d] p-1.5 text-[#217d3d] hover:bg-[#eef7f1]"
                              title="Tải Word (.docx)"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => openEditDoc(d)}
                              className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Sửa"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDoc(d)}
                              className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                              title="Xóa"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : tab === "domestic" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => openNewDoc("DOMESTIC", "DOMESTIC_BUNDLE")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#217d3d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#196330]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tạo Bộ Hợp đồng Nội địa (TN)
            </button>
          </div>

          {domesticDocs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
              Chưa có hợp đồng nội địa nào.
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="space-y-2.5 md:hidden">
                {domesticDocs.map((d) => (
                  <div
                    key={d.id}
                    className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-white p-3.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-extrabold text-[#217d3d]">
                          {d.docNumber}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600">
                          {
                            DOMESTIC_CAT_LABELS[
                              d.domesticCategory || "GOODS_SELL"
                            ]
                          }
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          d.vietArgoSide === "SELLER"
                            ? "bg-[#eef7f1] text-[#217d3d]"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {d.vietArgoSide === "SELLER"
                          ? "Bên A (Bán)"
                          : "Bên B (Mua)"}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-[#0d1b2a]">
                      {d.counterpartySnapshot?.companyName}
                    </div>

                    <div className="flex items-center justify-between rounded-lg bg-[#faf6ef] px-3 py-2">
                      <span className="text-xs font-semibold text-slate-600">
                        Tổng tiền
                      </span>
                      <span className="font-mono text-sm font-extrabold text-[#0d1b2a]">
                        {Math.round(Number(d.totalAmount)).toLocaleString(
                          "vi-VN",
                        )}{" "}
                        ₫
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(d)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 active:bg-slate-100"
                      >
                        <Printer className="h-3.5 w-3.5" /> In PDF
                      </button>
                      <a
                        href={`/api/admin/commercial/${d.id}/docx`}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[#217d3d] bg-[#eef7f1] px-2.5 py-1.5 text-xs font-bold text-[#217d3d]"
                      >
                        <Download className="h-3.5 w-3.5" /> Word (.docx)
                      </a>
                      <button
                        type="button"
                        onClick={() => openEditDoc(d)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(d)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/50 px-2.5 py-1.5 text-xs font-semibold text-red-600 active:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Xóa
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden overflow-x-auto rounded-xl border border-[#e9e2d5] bg-white md:block">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#faf6ef] text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Số HĐ (TN)</th>
                      <th className="px-3 py-2.5 font-semibold">Phân loại</th>
                      <th className="px-3 py-2.5 font-semibold">
                        Vai trò VietArgo
                      </th>
                      <th className="px-3 py-2.5 font-semibold">Đối tác</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Tổng tiền (VNĐ)
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efe8dc]">
                    {domesticDocs.map((d) => (
                      <tr key={d.id} className="hover:bg-[#fffdf9]">
                        <td className="px-3 py-2.5 font-mono font-bold text-[#217d3d]">
                          {d.docNumber}
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          {
                            DOMESTIC_CAT_LABELS[
                              d.domesticCategory || "GOODS_SELL"
                            ]
                          }
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              d.vietArgoSide === "SELLER"
                                ? "bg-[#eef7f1] text-[#217d3d]"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {d.vietArgoSide === "SELLER"
                              ? "Bên A (Bên Bán)"
                              : "Bên B (Bên Mua)"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#0d1b2a]">
                          {d.counterpartySnapshot?.companyName}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold">
                          {Math.round(Number(d.totalAmount)).toLocaleString(
                            "vi-VN",
                          )}{" "}
                          ₫
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(d)}
                              className="rounded border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                              title="In PDF A4 (3 phần)"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={`/api/admin/commercial/${d.id}/docx`}
                              className="rounded border border-[#217d3d] p-1.5 text-[#217d3d] hover:bg-[#eef7f1]"
                              title="Tải Word (.docx)"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => openEditDoc(d)}
                              className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDoc(d)}
                              className="rounded border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      ) : tab === "banks" ? (
        <BankAccountsManager banks={banks} onRefresh={() => loadAll(false)} />
      ) : (
        /* Company Profile Tab */
        company && (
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
        )
      )}

      {/* Commercial Document Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={
          editingId
            ? `Chỉnh sửa ${docNumber}`
            : scope === "EXPORT"
              ? `Lập mới ${EXPORT_TYPE_LABELS[docType]}`
              : "Lập mới Bộ Hợp đồng Nội địa (TN)"
        }
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSaveDoc} className="space-y-4">
          {editorError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {editorError}
            </div>
          )}

          {/* Top Row: Doc Number, Date, Scope-specific selectors */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Số chứng từ (để trống tự cấp số)
              </label>
              <input
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder={
                  scope === "EXPORT"
                    ? "VD: VIAG001/2026"
                    : "VD: TN-HH-B-001/2026"
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ngày lập
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            {scope === "DOMESTIC" ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nhóm Nội địa (TN)
                </label>
                <select
                  value={domesticCategory}
                  onChange={(e) => {
                    const cat = e.target.value as
                      | "SERVICE_BUY"
                      | "GOODS_BUY"
                      | "GOODS_SELL";
                    setDomesticCategory(cat);
                    const side = cat === "GOODS_SELL" ? "SELLER" : "BUYER";
                    setVietArgoSide(side);
                    setPaymentDays(side === "SELLER" ? "30" : "180");
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="GOODS_SELL">
                    Hàng hóa (Bán — VietArgo Bên A)
                  </option>
                  <option value="GOODS_BUY">
                    Hàng hóa (Mua — VietArgo Bên B)
                  </option>
                  <option value="SERVICE_BUY">
                    Dịch vụ (Mua — VietArgo Bên B)
                  </option>
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Phương thức thanh toán
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as "TT" | "LC")
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="TT">T/T (Chuyển khoản ngân hàng)</option>
                  <option value="LC">L/C (Tín dụng thư)</option>
                </select>
              </div>
            )}
          </div>

          {scope === "EXPORT" && paymentMethod === "LC" && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Lưu ý L/C:</strong> Chứng từ thanh toán L/C bắt buộc khớp
              tuyệt đối từng ký tự, ngày hết hạn L/C và tên cảng theo thư tín
              dụng của ngân hàng.
            </div>
          )}

          {/* Counterparty Picker + Inline Quick-Create */}
          <div className="rounded-xl border border-[#e9e2d5] bg-[#fffdf9] p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#217d3d]">
                {scope === "EXPORT"
                  ? "CONSIGNEE / IMPORTER (Khách hàng)"
                  : "Thông tin Đối tác Nội địa"}
              </span>
              <button
                type="button"
                onClick={() => setQuickCustomerOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-[#217d3d] bg-[#eef7f1] px-2.5 py-1 text-[11px] font-semibold text-[#217d3d] hover:bg-[#dcf0e3]"
              >
                <Plus className="h-3 w-3" />
                Thêm nhanh Khách hàng
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <select
                  value={customerId}
                  onChange={(e) => {
                    const found = customers.find(
                      (c) => c.id === e.target.value,
                    );
                    if (found) applyCustomer(found);
                    else setCustomerId("");
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="">
                    -- Chọn từ Danh mục Khách hàng (hoặc nhập tay bên dưới) --
                  </option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} {c.country ? `(${c.country})` : ""} —{" "}
                      {c.representativeName}
                    </option>
                  ))}
                </select>
              </div>
              <input
                value={cpName}
                onChange={(e) => setCpName(e.target.value)}
                required
                placeholder="Tên công ty *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                value={cpRep}
                onChange={(e) => setCpRep(e.target.value)}
                placeholder="Người đại diện *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                value={cpAddress}
                onChange={(e) => setCpAddress(e.target.value)}
                placeholder="Địa chỉ *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:col-span-2"
              />
              <input
                value={cpPhone}
                onChange={(e) => setCpPhone(e.target.value)}
                placeholder="Số điện thoại *"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <input
                value={cpTax}
                onChange={(e) => setCpTax(e.target.value)}
                placeholder="MST / ABN / IEC (ẩn nếu trống)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Export Incoterms 2020 Logistics Section */}
          {scope === "EXPORT" ? (
            <div className="space-y-2.5 rounded-xl border border-[#e9e2d5] bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0d1b2a]">
                  Incoterms 2020 & Cảng / Nơi giao hàng
                </span>
                <span className="rounded-full bg-[#eef7f1] px-2.5 py-0.5 text-[11px] font-bold text-[#217d3d]">
                  Dòng tổng: {liveLogistics.totalRowLabel}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <select
                    value={getIncotermGroupId(incoterm)}
                    onChange={(e) => {
                      const grp = EXPORT_INCOTERM_GROUPS.find(
                        (g) => g.id === e.target.value,
                      );
                      if (grp) setIncoterm(grp.defaultCode);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    {EXPORT_INCOTERM_GROUPS.map((grp) => (
                      <option key={grp.id} value={grp.id}>
                        {grp.labelVi}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const activeGrp = EXPORT_INCOTERM_GROUPS.find(
                      (g) => g.id === getIncotermGroupId(incoterm),
                    );
                    if (!activeGrp?.variants) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-slate-500">
                          Nhãn in trên chứng từ:
                        </span>
                        {activeGrp.variants.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setIncoterm(v)}
                            className={`rounded-md border px-2 py-0.5 font-bold ${
                              incoterm === v
                                ? "border-[#217d3d] bg-[#eef7f1] text-[#217d3d]"
                                : "border-slate-200 bg-white text-slate-600"
                            }`}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Port of Loading{" "}
                    {liveLogistics.rule.requiresPol && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    value={portOfLoading}
                    onChange={(e) => setPortOfLoading(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Port of Discharge{" "}
                    {liveLogistics.rule.requiresPod && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    value={portOfDischarge}
                    onChange={(e) => setPortOfDischarge(e.target.value)}
                    placeholder="TBA"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Place of Delivery{" "}
                    {liveLogistics.rule.requiresPlaceOfDelivery && (
                      <span className="text-red-600">*</span>
                    )}
                  </label>
                  <input
                    value={placeOfDelivery}
                    onChange={(e) => setPlaceOfDelivery(e.target.value)}
                    placeholder="TBA"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Vessel / Voyage / Flag
                  </label>
                  <input
                    value={vesselVoyageFlag}
                    onChange={(e) => setVesselVoyageFlag(e.target.value)}
                    placeholder="TBA"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Notify Party (mặc định điền sẵn, có thể sửa/xóa)
                  </label>
                  <input
                    value={notifyParty}
                    onChange={(e) => setNotifyParty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-700">
                    Goods Description
                  </label>
                  <input
                    value={goodsDescription}
                    onChange={(e) => setGoodsDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#e9e2d5] bg-white p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Số ngày thanh toán (Điều 2)
                </label>
                <input
                  type="number"
                  min={0}
                  value={paymentDays}
                  onChange={(e) => setPaymentDays(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Thuế GTGT (2 chế độ: % hoặc VNĐ trực tiếp)
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={taxMode}
                    onChange={(e) =>
                      setTaxMode(e.target.value as "PERCENT" | "FIXED_AMOUNT")
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    <option value="PERCENT">%</option>
                    <option value="FIXED_AMOUNT">VNĐ</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={taxValue}
                    onChange={(e) => setTaxValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Line Items */}
          <div className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0d1b2a]">
                Danh sách Hàng hóa / Dịch vụ ({currency})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {scope === "EXPORT" && shipments.length > 0 && (
                  <>
                    <select
                      value={shipmentId}
                      onChange={(e) => setShipmentId(e.target.value)}
                      className="max-w-[210px] rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="">
                        -- Kéo SL từ Hồ sơ CONT (tùy chọn) --
                      </option>
                      {shipments.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} · {s.buyerName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!shipmentId || pullingCont}
                      onClick={() => handlePullFromCont(shipmentId)}
                      className="rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-40"
                    >
                      {pullingCont ? "Đang kéo..." : "Kéo SL thực đóng"}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setLines([
                      ...lines,
                      {
                        itemName: "",
                        specification: "",
                        unitLabel: scope === "EXPORT" ? "MT" : "KG",
                        quantity: "1",
                        unitPrice: "0",
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded border border-[#217d3d] px-2 py-1 text-[11px] font-semibold text-[#217d3d]"
                >
                  <Plus className="h-3 w-3" /> Thêm dòng
                </button>
              </div>
            </div>

            {lines.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-2"
              >
                <input
                  value={row.itemName}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].itemName = e.target.value;
                    setLines(next);
                  }}
                  required
                  placeholder="Tên hàng hóa *"
                  className="col-span-12 rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-4"
                />
                <input
                  value={row.specification}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].specification = e.target.value;
                    setLines(next);
                  }}
                  placeholder="Quy cách"
                  className="col-span-12 rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-3"
                />
                <input
                  value={row.unitLabel}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].unitLabel = e.target.value;
                    setLines(next);
                  }}
                  placeholder="ĐVT"
                  className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-1"
                />
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={row.quantity}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx].quantity = e.target.value;
                    setLines(next);
                  }}
                  placeholder="SL"
                  className="col-span-4 rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs sm:col-span-2"
                />
                <div className="col-span-5 flex items-center gap-1 sm:col-span-2">
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={row.unitPrice}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].unitPrice = e.target.value;
                      setLines(next);
                    }}
                    placeholder="Đơn giá"
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs"
                  />
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setLines(lines.filter((_, i) => i !== idx))
                      }
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Totals & Say-in-Words Preview */}
            <div className="rounded-lg bg-[#eef7f1] p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-[#217d3d]">
                <span>
                  {scope === "EXPORT"
                    ? liveLogistics.totalRowLabel
                    : "TỔNG CỘNG THANH TOÁN"}
                </span>
                <span className="font-mono text-sm">
                  {currency === "USD"
                    ? `$${formatUsdAmount(liveTotals.totalAmount)}`
                    : `${Math.round(liveTotals.totalAmount).toLocaleString("vi-VN")} VNĐ`}
                </span>
              </div>
              <div className="mt-1 text-[11px] italic text-slate-700">
                {currency === "USD"
                  ? usdToEnglishWords(liveTotals.totalAmount, true)
                  : vndToVietnameseWords(liveTotals.totalAmount)}
              </div>
            </div>
          </div>

          {/* Bank Account + Deposit + CI Actual Received Override */}
          {scope === "EXPORT" &&
            (docType === "PROFORMA_INVOICE" ||
              docType === "COMMERCIAL_INVOICE" ||
              docType === "SALES_CONTRACT") && (
              <div className="space-y-3 rounded-xl border border-[#e9e2d5] bg-white p-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tài khoản Ngân hàng Công ty (tự đổ lên PI/CI)
                    </label>
                    <select
                      value={bankAccountId}
                      onChange={(e) => setBankAccountId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="">
                        -- Chọn tài khoản ngân hàng công ty --
                      </option>
                      {banks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label} — {b.accountNumber} ({b.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tiền cọc (Linh hoạt % hoặc USD làm tròn)
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={depositMode}
                        onChange={(e) =>
                          setDepositMode(
                            e.target.value as "PERCENT" | "FIXED_AMOUNT",
                          )
                        }
                        className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
                      >
                        <option value="PERCENT">% Tổng tiền</option>
                        <option value="FIXED_AMOUNT">USD cố định</option>
                      </select>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={depositRateOrFixed}
                        onChange={(e) => {
                          setInheritedDepositExpected("");
                          setDepositRateOrFixed(e.target.value);
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* CI Actual Received Bank Shortfall Override */}
                {docType === "COMMERCIAL_INVOICE" && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs">
                    <label className="inline-flex items-center gap-2 font-semibold text-amber-900">
                      <input
                        type="checkbox"
                        checked={overrideDepositActual}
                        onChange={(e) => {
                          setOverrideDepositActual(e.target.checked);
                          if (e.target.checked && !depositActualReceived) {
                            setDepositActualReceived(
                              String(liveTotals.depositExpectedAmount),
                            );
                          }
                        }}
                      />
                      Nhập số tiền cọc thực nhận (xử lý khách chuyển thiếu phí
                      ngân hàng)
                    </label>
                    {overrideDepositActual && (
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div>
                          <div className="text-[11px] text-slate-600">
                            Cọc dự kiến (PI)
                          </div>
                          <div className="font-mono font-bold">
                            ${formatUsdAmount(liveTotals.depositExpectedAmount)}
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700">
                            Thực nhận về TK (USD)
                          </label>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={depositActualReceived}
                            onChange={(e) =>
                              setDepositActualReceived(e.target.value)
                            }
                            className="w-full rounded border border-amber-400 bg-white px-2 py-1 font-mono text-xs"
                          />
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-600">
                            Bù vào đợt cuối
                          </div>
                          <div className="font-mono font-bold text-[#f26b1d]">
                            +${formatUsdAmount(liveTotals.bankFeeShortfall)} →
                            Còn lại $
                            {formatUsdAmount(liveTotals.balanceDueAmount)}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

          {/* Export Required Documents (3x2 Checked-Only) */}
          {scope === "EXPORT" && (
            <div className="space-y-2 rounded-xl border border-[#e9e2d5] bg-white p-3">
              <div className="text-xs font-bold text-[#0d1b2a]">
                Documents Required (Chỉ in các mục được tick — dàn gọn 3 cột × 2
                hàng)
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {requiredDocs.map((item, idx) => (
                  <label
                    key={item.key}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => {
                        const next = [...requiredDocs];
                        next[idx] = { ...item, checked: e.target.checked };
                        setRequiredDocs(next);
                      }}
                    />
                    {item.label}
                  </label>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  value={newReqDocLabel}
                  onChange={(e) => setNewReqDocLabel(e.target.value)}
                  placeholder="Thêm chứng từ khác (VD: Packing Declaration cho Úc)..."
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const label = newReqDocLabel.trim();
                    if (!label) return;
                    setRequiredDocs([
                      ...requiredDocs,
                      {
                        key: `custom-${Date.now()}`,
                        label,
                        checked: true,
                        isCustom: true,
                      },
                    ]);
                    setNewReqDocLabel("");
                  }}
                  className="rounded-lg border border-[#217d3d] px-3 py-1.5 text-xs font-semibold text-[#217d3d]"
                >
                  + Thêm
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
            {scope === "EXPORT" ? (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={showSampleStamp}
                  onChange={(e) => setShowSampleStamp(e.target.checked)}
                />
                Chèn mộc đỏ &amp; chữ ký Giám đốc (theo mẫu Word VietArgo)
              </label>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={savingDoc}
                className="rounded-lg bg-[#217d3d] px-5 py-2 text-xs font-semibold text-white hover:bg-[#196330] disabled:opacity-50"
              >
                {savingDoc
                  ? "Đang lưu..."
                  : editingId
                    ? "Cập nhật chứng từ"
                    : "Lưu chứng từ"}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Inline Quick-Create Customer Modal */}
      <QuickCreateModal
        open={quickCustomerOpen}
        entity="CUSTOMER"
        defaultScope={scope}
        onClose={() => setQuickCustomerOpen(false)}
        onCreated={(rec) => {
          const created = rec as unknown as QuickCreatedCustomer;
          setCustomers((prev) => [created as unknown as CustomerRow, ...prev]);
          applyCustomer(created);
        }}
      />

      {/* A4 Print & .docx Download Preview Modal */}
      {company && (
        <CommercialPrintModal
          doc={previewDoc}
          company={company}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      <ConfirmModal
        open={Boolean(deletingDoc)}
        title="Xóa chứng từ"
        message={`Xác nhận xóa chứng từ "${deletingDoc?.docNumber ?? ""}"?`}
        confirmLabel="Xóa"
        loading={deletingDocBusy}
        onConfirm={confirmDeleteDoc}
        onCancel={() => setDeletingDoc(null)}
      />
    </div>
  );
}
