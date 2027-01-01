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
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import {
  DEFAULT_POL,
  resolveIncotermsLogistics,
} from "@/lib/commercial/incoterms";
import { calculateCommercialTotals } from "@/lib/commercial/deposit-calculator";
import {
  formatUsdAmount,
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
import { CompanyProfileTab } from "./commercial/CompanyProfileTab";
import {
  CommercialDocFormModal,
  type LineFormRow,
} from "./commercial/CommercialDocFormModal";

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
          <CompanyProfileTab
            company={company}
            setCompany={setCompany}
            savingCompany={savingCompany}
            onSubmit={handleSaveCompany}
          />
        )
      )}

      {/* Commercial Document Editor Modal */}
      <CommercialDocFormModal
        editorOpen={editorOpen}
        setEditorOpen={setEditorOpen}
        editingId={editingId}
        savingDoc={savingDoc}
        editorError={editorError}
        handleSaveDoc={handleSaveDoc}
        scope={scope}
        docType={docType}
        domesticCategory={domesticCategory}
        setDomesticCategory={setDomesticCategory}
        setVietArgoSide={setVietArgoSide}
        docNumber={docNumber}
        setDocNumber={setDocNumber}
        issueDate={issueDate}
        setIssueDate={setIssueDate}
        customerId={customerId}
        setCustomerId={setCustomerId}
        customers={customers}
        applyCustomer={applyCustomer}
        setQuickCustomerOpen={setQuickCustomerOpen}
        cpName={cpName}
        setCpName={setCpName}
        cpAddress={cpAddress}
        setCpAddress={setCpAddress}
        cpRep={cpRep}
        setCpRep={setCpRep}
        cpPhone={cpPhone}
        setCpPhone={setCpPhone}
        cpTax={cpTax}
        setCpTax={setCpTax}
        incoterm={incoterm}
        setIncoterm={setIncoterm}
        portOfLoading={portOfLoading}
        setPortOfLoading={setPortOfLoading}
        portOfDischarge={portOfDischarge}
        setPortOfDischarge={setPortOfDischarge}
        placeOfDelivery={placeOfDelivery}
        setPlaceOfDelivery={setPlaceOfDelivery}
        vesselVoyageFlag={vesselVoyageFlag}
        setVesselVoyageFlag={setVesselVoyageFlag}
        goodsDescription={goodsDescription}
        setGoodsDescription={setGoodsDescription}
        notifyParty={notifyParty}
        setNotifyParty={setNotifyParty}
        paymentMethod={paymentMethod}
        setPaymentMethod={setPaymentMethod}
        paymentDays={paymentDays}
        setPaymentDays={setPaymentDays}
        requiredDocs={requiredDocs}
        setRequiredDocs={setRequiredDocs}
        newReqDocLabel={newReqDocLabel}
        setNewReqDocLabel={setNewReqDocLabel}
        currency={currency}
        taxMode={taxMode}
        setTaxMode={setTaxMode}
        taxValue={taxValue}
        setTaxValue={setTaxValue}
        depositMode={depositMode}
        setDepositMode={setDepositMode}
        depositRateOrFixed={depositRateOrFixed}
        setDepositRateOrFixed={setDepositRateOrFixed}
        overrideDepositActual={overrideDepositActual}
        setOverrideDepositActual={setOverrideDepositActual}
        depositActualReceived={depositActualReceived}
        setDepositActualReceived={setDepositActualReceived}
        showSampleStamp={showSampleStamp}
        setShowSampleStamp={setShowSampleStamp}
        bankAccountId={bankAccountId}
        setBankAccountId={setBankAccountId}
        banks={banks}
        lines={lines}
        setLines={setLines}
        shipments={shipments}
        shipmentId={shipmentId}
        setShipmentId={setShipmentId}
        pullingCont={pullingCont}
        handlePullFromCont={handlePullFromCont}
        setInheritedDepositExpected={setInheritedDepositExpected}
        liveLogistics={liveLogistics}
        liveTotals={liveTotals}
      />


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

