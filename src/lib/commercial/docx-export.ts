import fs from "node:fs";
import path from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalPositionAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from "docx";
import type {
  CommercialDocument,
  CommercialDocumentLine,
  CompanyBankAccount,
  CompanyProfile,
} from "@prisma/client";
import { isTbaValue, resolveIncotermsLogistics } from "./incoterms";
import { formatUsdAmount, usdToEnglishWords } from "./number-to-words";
import type {
  ContractClauseItem,
  CounterpartySnapshot,
  RequiredDocItem,
} from "./schemas";

// Exact colors extracted from client's official .docx template XML
const FOREST_GREEN = "1C6A34";
const SOFT_MINT = "ECFAF0";
const BORDER_DARK = "1E293B";
const DARK_INK = "0D1B2A";

export interface ExportDocxPayload {
  doc: CommercialDocument & {
    lines: CommercialDocumentLine[];
    bankAccount: CompanyBankAccount | null;
  };
  company: CompanyProfile;
}

function docTitleAndNoLabel(docType: string): { title: string; noLabel: string } {
  switch (docType) {
    case "PROFORMA_INVOICE":
      return { title: "PROFORMA INVOICE", noLabel: "INVOICE No." };
    case "COMMERCIAL_INVOICE":
      return { title: "COMMERCIAL INVOICE", noLabel: "INVOICE No." };
    case "SALES_CONTRACT":
      return { title: "SALES CONTRACT", noLabel: "CONTRACT No." };
    default:
      return { title: "PRICE QUOTATION", noLabel: "QUOTATION No." };
  }
}

function formatDateDdMmYyyy(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function readTemplateAsset(filename: string): Buffer | null {
  const fullPath = path.join(process.cwd(), "public", "images", "templates", filename);
  try {
    if (fs.existsSync(fullPath)) return fs.readFileSync(fullPath);
  } catch {
    // ignore
  }
  return null;
}

function thinBorder(color = BORDER_DARK) {
  return { style: BorderStyle.SINGLE, size: 4, color };
}

function boxBorders(color = BORDER_DARK) {
  const b = thinBorder(color);
  return { top: b, bottom: b, left: b, right: b };
}

function noBorders() {
  const n = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  return { top: n, bottom: n, left: n, right: n };
}

export async function generateExportDocxBuffer(
  payload: ExportDocxPayload
): Promise<Buffer> {
  const { doc, company } = payload;
  const { title, noLabel } = docTitleAndNoLabel(doc.docType);
  const cp = (doc.counterpartySnapshot || {}) as unknown as CounterpartySnapshot;
  const logistics = resolveIncotermsLogistics({
    incoterm: doc.incoterm,
    portOfLoading: doc.portOfLoading,
    portOfDischarge: doc.portOfDischarge,
    placeOfDelivery: doc.placeOfDelivery,
    vesselVoyageFlag: doc.vesselVoyageFlag,
  });

  const whiteLogoBuf = readTemplateAsset("vietargo-logo-white.png");
  const watermarkBuf = readTemplateAsset("vietargo-watermark-faded.png");
  const stampSigBuf = readTemplateAsset("vietargo-stamp-signature.png");

  // 1. Official Forest Green Header Banner (#1C6A34) + Floating Centered Lotus Watermark
  const headerBanner = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 15, type: WidthType.PERCENTAGE },
            shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
            borders: noBorders(),
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 80, bottom: 80, left: 120, right: 40 },
            children: [
              whiteLogoBuf
                ? new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [
                      new ImageRun({
                        data: whiteLogoBuf,
                        transformation: { width: 62, height: 74 },
                        type: "png",
                      }),
                    ],
                  })
                : new Paragraph({
                    children: [
                      new TextRun({
                        text: "VIET ARGO",
                        bold: true,
                        color: "FFFFFF",
                        size: 22,
                        font: "Calibri",
                      }),
                    ],
                  }),
            ],
          }),
          new TableCell({
            width: { size: 42, type: WidthType.PERCENTAGE },
            shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
            borders: noBorders(),
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 80, bottom: 80, left: 60, right: 60 },
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: company.nameEn.toUpperCase(),
                    bold: true,
                    color: "FFFFFF",
                    size: 19,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 43, type: WidthType.PERCENTAGE },
            shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
            borders: noBorders(),
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 80, bottom: 80, left: 40, right: 140 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: title,
                    bold: true,
                    color: "FFFFFF",
                    size: 36,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const headerChildren: (Paragraph | Table)[] = [headerBanner];
  if (watermarkBuf) {
    headerChildren.push(
      new Paragraph({
        spacing: { before: 0, after: 0 },
        children: [
          new ImageRun({
            data: watermarkBuf,
            transformation: { width: 420, height: 375 },
            type: "png",
            floating: {
              horizontalPosition: {
                relative: HorizontalPositionRelativeFrom.PAGE,
                align: HorizontalPositionAlign.CENTER,
              },
              verticalPosition: {
                relative: VerticalPositionRelativeFrom.PAGE,
                align: VerticalPositionAlign.CENTER,
              },
              behindDocument: true,
            },
          }),
        ],
      })
    );
  }

  // 2. Official 4-Row, 2-Column Soft Mint (#ECFAF0) Party & Logistics Grid
  const consigneeParas: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({ text: "CONSIGNEE / IMPORTER", bold: true, size: 17, font: "Calibri" }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: (cp.companyName || "ABCD COMPANY LIMITED").toUpperCase(),
          bold: true,
          size: 17,
          font: "Calibri",
        }),
      ],
    }),
  ];
  if (cp.address) {
    consigneeParas.push(
      new Paragraph({
        children: [new TextRun({ text: `Add: ${cp.address}`, size: 16, font: "Calibri" })],
      })
    );
  }
  if (cp.taxOrRegNumber) {
    consigneeParas.push(
      new Paragraph({
        children: [
          new TextRun({ text: `Business reg. No: ${cp.taxOrRegNumber}`, size: 16, font: "Calibri" }),
        ],
      })
    );
  }
  if (cp.representativeName) {
    consigneeParas.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `ATTN: ${cp.representativeName}${cp.repTitle ? ` (${cp.repTitle})` : ""}`,
            size: 16,
            font: "Calibri",
          }),
        ],
      })
    );
  }
  if (cp.phone || cp.email) {
    const contactParts = [
      cp.phone ? `Phone: ${cp.phone}` : "",
      cp.email ? `Email: ${cp.email}` : "",
    ].filter(Boolean);
    consigneeParas.push(
      new Paragraph({
        children: [new TextRun({ text: contactParts.join("    "), size: 16, font: "Calibri" })],
      })
    );
  }
  if (cp.website) {
    consigneeParas.push(
      new Paragraph({
        children: [new TextRun({ text: `Website: ${cp.website}`, size: 16, font: "Calibri" })],
      })
    );
  }

  // Checked-only Documents Required — inline horizontal flow left-to-right,
  // keeping each "N. Label" atomic via non-breaking spaces so whole items wrap cleanly
  const rawDocs = Array.isArray(doc.requiredDocsJson)
    ? (doc.requiredDocsJson as unknown as RequiredDocItem[])
    : [];
  const checkedDocs = rawDocs.filter((item) => item && item.checked && item.label);

  const inlineDocRuns: TextRun[] = [];
  checkedDocs.forEach((item, idx) => {
    const atomicText = `${idx + 1}.\u00A0${item.label.replace(/ /g, "\u00A0")}`;
    inlineDocRuns.push(
      new TextRun({
        text: atomicText,
        size: 15,
        font: "Calibri",
      })
    );
    if (idx < checkedDocs.length - 1) {
      inlineDocRuns.push(
        new TextRun({
          text: "   ", // Normal breakable spaces between items so Word wraps cleanly between items
          size: 15,
          font: "Calibri",
        })
      );
    }
  });

  const docsReqParas: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({ text: "DOCUMENTS REQUIRED", bold: true, size: 17, font: "Calibri" }),
      ],
    }),
    ...(inlineDocRuns.length > 0
      ? [
          new Paragraph({
            spacing: { before: 30, after: 0 },
            children: inlineDocRuns,
          }),
        ]
      : []),
  ];

  const mintCellOpts = {
    shading: { fill: SOFT_MINT, type: ShadingType.CLEAR },
    borders: boxBorders(BORDER_DARK),
    margins: { top: 55, bottom: 55, left: 95, right: 95 },
  };

  const topInfoGrid = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      // Row 1: SHIPPER/EXPORTER | INVOICE No, DATE, CONTRACT No, Terms of Delivery
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "SHIPPER / EXPORTER", bold: true, size: 17, font: "Calibri" }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: company.nameEn.toUpperCase(), bold: true, size: 17, font: "Calibri" }),
                ],
              }),
              new Paragraph({
                children: [new TextRun({ text: `Add: ${company.addressEn}`, size: 16, font: "Calibri" })],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `VNBN: ${company.taxId}   Tel: ${company.phone}`,
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                children: [new TextRun({ text: `Email: ${company.email}`, size: 16, font: "Calibri" })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: `${noLabel}: `, bold: true, size: 17, font: "Calibri" }),
                  new TextRun({ text: doc.docNumber, bold: true, size: 17, font: "Calibri" }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: "DATE: ", bold: true, size: 16, font: "Calibri" }),
                  new TextRun({ text: formatDateDdMmYyyy(new Date(doc.issueDate)), size: 16, font: "Calibri" }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: "CONTRACT No.: ", bold: true, size: 16, font: "Calibri" }),
                  new TextRun({
                    text: doc.docType === "SALES_CONTRACT" ? doc.docNumber : "TBA",
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: "Terms of Delivery: ", bold: true, size: 16, font: "Calibri" }),
                  new TextRun({
                    text: `${logistics.termsOfDeliveryLabel} (Incoterms® 2020)`,
                    bold: true,
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      // Row 2: CONSIGNEE/IMPORTER | PAYMENT TERM
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: consigneeParas,
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: `PAYMENT TERM: ${doc.paymentMethod === "LC" ? "Irrevocable L/C" : "TT"}`,
                    bold: true,
                    size: 17,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text:
                      doc.paymentTermText ||
                      "- The Buyer transfers deposit to the Seller; after 15-21 days the Seller will arrange cargo and ship to the Buyer. After shipping, the Buyer transfers the balance upon copy of shipping documents.",
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      // Row 3: NOTIFY PARTY | DOCUMENTS REQUIRED
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "NOTIFY PARTY", bold: true, size: 17, font: "Calibri" }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: doc.notifyParty || "SAME AS CONSIGNEE",
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: docsReqParas,
          }),
        ],
      }),
      // Row 4: PORT OF LOADING & VESSEL | PORT OF DISCHARGE & PLACE OF DELIVERY
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "PORT OF LOADING: ", bold: true, size: 16, font: "Calibri" }),
                  new TextRun({
                    text: logistics.portOfLoading,
                    bold: !isTbaValue(logistics.portOfLoading),
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: "VESSEL/VOYAGE/FLAG: ", bold: true, size: 16, font: "Calibri" }),
                  new TextRun({
                    text: logistics.vesselVoyageFlag,
                    bold: !isTbaValue(logistics.vesselVoyageFlag),
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            ...mintCellOpts,
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "PORT OF DISCHARGE: ", bold: true, size: 16, font: "Calibri" }),
                  new TextRun({
                    text: logistics.portOfDischarge,
                    bold: !isTbaValue(logistics.portOfDischarge),
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: "PLACE OF DELIVERY: ", bold: true, size: 16, font: "Calibri" }),
                  new TextRun({
                    text: logistics.placeOfDelivery,
                    bold: !isTbaValue(logistics.placeOfDelivery),
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // 3. Main Goods Table (#1C6A34 Header, Green `No.` column, Green `TOTAL` row)
  const totalAmountNum = Number(doc.totalAmount);
  const depositExpNum = Number(doc.depositExpectedAmount);
  const depositActualNum =
    doc.overrideDepositActual && doc.depositActualReceived !== null
      ? Number(doc.depositActualReceived)
      : depositExpNum;
  const balanceDueNum = Number(doc.balanceDueAmount);
  const shortfallNum = Math.max(0, Math.round((depositExpNum - depositActualNum) * 100) / 100);

  const itemHeaderRow = new TableRow({
    tableHeader: true,
    children: [
      { text: "No.", w: 6, align: AlignmentType.CENTER },
      { text: "Description of goods / services", w: 46, align: AlignmentType.LEFT },
      { text: "Unit", w: 10, align: AlignmentType.CENTER },
      { text: "Quantity", w: 12, align: AlignmentType.RIGHT },
      { text: `Unit price (${doc.currency})`, w: 13, align: AlignmentType.RIGHT },
      { text: `Amount (${doc.currency})`, w: 13, align: AlignmentType.RIGHT },
    ].map(
      (col) =>
        new TableCell({
          width: { size: col.w, type: WidthType.PERCENTAGE },
          shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
          borders: boxBorders(BORDER_DARK),
          margins: { top: 65, bottom: 65, left: 65, right: 65 },
          children: [
            new Paragraph({
              alignment: col.align,
              children: [
                new TextRun({ text: col.text, bold: true, color: "FFFFFF", size: 16, font: "Calibri" }),
              ],
            }),
          ],
        })
    ),
  });

  const itemRows = doc.lines.map((line, idx) => {
    const descParas: Paragraph[] = [
      new Paragraph({
        children: [new TextRun({ text: line.itemName, bold: true, size: 16, font: "Calibri" })],
      }),
    ];
    if (line.specification) {
      descParas.push(
        new Paragraph({
          children: [new TextRun({ text: line.specification, color: "334155", size: 15, font: "Calibri" })],
        })
      );
    }
    return new TableRow({
      children: [
        // Exact template parity: `No.` column shaded forest green with bold white number
        new TableCell({
          shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
          borders: boxBorders(BORDER_DARK),
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 60, bottom: 60, left: 50, right: 50 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                new TextRun({ text: String(idx + 1), bold: true, color: "FFFFFF", size: 16, font: "Calibri" }),
              ],
            }),
          ],
        }),
        new TableCell({
          borders: boxBorders(BORDER_DARK),
          margins: { top: 55, bottom: 55, left: 75, right: 75 },
          children: descParas,
        }),
        new TableCell({
          borders: boxBorders(BORDER_DARK),
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 55, bottom: 55, left: 55, right: 55 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: line.unitLabel, size: 16, font: "Calibri" })],
            }),
          ],
        }),
        new TableCell({
          borders: boxBorders(BORDER_DARK),
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 55, bottom: 55, left: 55, right: 55 },
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({
                  text: Number(line.quantity).toLocaleString("en-US", { maximumFractionDigits: 3 }),
                  size: 16,
                  font: "Calibri",
                }),
              ],
            }),
          ],
        }),
        new TableCell({
          borders: boxBorders(BORDER_DARK),
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 55, bottom: 55, left: 55, right: 55 },
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ text: formatUsdAmount(Number(line.unitPrice)), size: 16, font: "Calibri" })],
            }),
          ],
        }),
        new TableCell({
          borders: boxBorders(BORDER_DARK),
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 55, bottom: 55, left: 55, right: 55 },
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({
                  text: formatUsdAmount(Number(line.lineTotal)),
                  bold: true,
                  size: 16,
                  font: "Calibri",
                }),
              ],
            }),
          ],
        }),
      ],
    });
  });

  // Forest Green TOTAL row matching template screenshot
  const totalRow = new TableRow({
    children: [
      new TableCell({
        columnSpan: 5,
        shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
        borders: boxBorders(BORDER_DARK),
        margins: { top: 65, bottom: 65, left: 80, right: 80 },
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `${logistics.totalRowLabel}`,
                bold: true,
                color: "FFFFFF",
                size: 17,
                font: "Calibri",
              }),
            ],
          }),
        ],
      }),
      new TableCell({
        shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
        borders: boxBorders(BORDER_DARK),
        margins: { top: 65, bottom: 65, left: 65, right: 65 },
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: formatUsdAmount(totalAmountNum),
                bold: true,
                color: "FFFFFF",
                size: 17,
                font: "Calibri",
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const extraFinancialRows: TableRow[] = [];
  if (
    (doc.docType === "PROFORMA_INVOICE" ||
      doc.docType === "COMMERCIAL_INVOICE" ||
      doc.docType === "SALES_CONTRACT") &&
    (depositExpNum > 0 || doc.overrideDepositActual)
  ) {
    const depLabel =
      doc.docType === "COMMERCIAL_INVOICE" && doc.overrideDepositActual
        ? `LESS: DEPOSIT ACTUALLY RECEIVED (Expected ${formatUsdAmount(depositExpNum)}, Bank Fee Shortfall ${formatUsdAmount(shortfallNum)})`
        : doc.depositMode === "PERCENT"
          ? `DEPOSIT (${Number(doc.depositRateOrFixed)}%)`
          : "DEPOSIT AMOUNT";

    extraFinancialRows.push(
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 5,
            borders: boxBorders(BORDER_DARK),
            margins: { top: 50, bottom: 50, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: depLabel, bold: true, size: 16, font: "Calibri" })],
              }),
            ],
          }),
          new TableCell({
            borders: boxBorders(BORDER_DARK),
            margins: { top: 50, bottom: 50, left: 65, right: 65 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: formatUsdAmount(depositActualNum), bold: true, size: 16, font: "Calibri" })],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 5,
            shading: { fill: SOFT_MINT, type: ShadingType.CLEAR },
            borders: boxBorders(BORDER_DARK),
            margins: { top: 55, bottom: 55, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `BALANCE DUE (${doc.currency})`,
                    bold: true,
                    color: DARK_INK,
                    size: 17,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            shading: { fill: SOFT_MINT, type: ShadingType.CLEAR },
            borders: boxBorders(BORDER_DARK),
            margins: { top: 55, bottom: 55, left: 65, right: 65 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: formatUsdAmount(balanceDueNum),
                    bold: true,
                    color: FOREST_GREEN,
                    size: 17,
                    font: "Calibri",
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  const itemsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [itemHeaderRow, ...itemRows, totalRow, ...extraFinancialRows],
  });

  const wordsAmount =
    doc.docType === "COMMERCIAL_INVOICE" && depositExpNum > 0
      ? balanceDueNum
      : totalAmountNum;

  const bodyChildren: (Paragraph | Table)[] = [
    new Paragraph({ spacing: { before: 40, after: 40 }, children: [] }),
    topInfoGrid,
    new Paragraph({ spacing: { before: 80, after: 40 }, children: [] }),
    itemsTable,
    new Paragraph({
      spacing: { before: 80, after: 40 },
      children: [
        new TextRun({ text: "Say in words: ", bold: true, size: 16, font: "Calibri" }),
        new TextRun({
          text: `${usdToEnglishWords(wordsAmount, true)}.`,
          size: 16,
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 30, after: 40 },
      children: [
        new TextRun({
          text: `Country of origin: ${doc.countryOfOrigin || "Vietnam"}. Goods: ${
            doc.goodsDescription ||
            "wood charcoal in 100% new cartons; packaging design provided and approved by the Consignee."
          }`,
          size: 16,
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 30, after: 80 },
      children: [
        new TextRun({
          text: "Key notes: All expenses and charges relating to payment inside Vietnam are at the Seller's account. All expenses and banking charges outside Vietnam are at the Buyer's account.",
          italics: true,
          size: 15,
          font: "Calibri",
        }),
      ],
    }),
  ];

  // 4. Official 2-Column BANK ACCOUNT Table (#1C6A34 Header — typo "ACCOUT" fixed)
  if (
    doc.bankAccount &&
    (doc.docType === "PROFORMA_INVOICE" ||
      doc.docType === "COMMERCIAL_INVOICE" ||
      doc.docType === "SALES_CONTRACT")
  ) {
    const bank = doc.bankAccount;
    const bankPairs: [string, string][] = [
      ["BENEFICIARY", bank.beneficiaryEn],
      ["BANK NAME", bank.bankNameEn],
      ["SWIFT CODE", bank.swiftCode || ""],
      ["ACCOUNT No.", bank.accountNumber],
      ["BANK ADDRESS", bank.bankAddressEn || ""],
    ].filter(([, val]) => Boolean(val)) as [string, string][];

    const bankTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 2,
              shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
              borders: boxBorders(BORDER_DARK),
              margins: { top: 45, bottom: 45, left: 80, right: 80 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: "BANK ACCOUNT",
                      bold: true,
                      color: "FFFFFF",
                      size: 16,
                      font: "Calibri",
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        ...bankPairs.map(
          ([k, v]) =>
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 28, type: WidthType.PERCENTAGE },
                  borders: boxBorders(BORDER_DARK),
                  margins: { top: 40, bottom: 40, left: 80, right: 80 },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: k, bold: true, size: 16, font: "Calibri" })],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 72, type: WidthType.PERCENTAGE },
                  borders: boxBorders(BORDER_DARK),
                  margins: { top: 40, bottom: 40, left: 80, right: 80 },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: v, size: 16, font: "Calibri" })],
                    }),
                  ],
                }),
              ],
            })
        ),
      ],
    });
    bodyChildren.push(bankTable);
  }

  // Optional editable Sales Contract clauses
  if (doc.docType === "SALES_CONTRACT" && Array.isArray(doc.clausesJson)) {
    const clauses = doc.clausesJson as unknown as ContractClauseItem[];
    for (const c of clauses) {
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 70, after: 20 },
          children: [new TextRun({ text: c.title, bold: true, size: 16, font: "Calibri" })],
        }),
        new Paragraph({
          spacing: { after: 35 },
          children: [new TextRun({ text: c.body, size: 15, font: "Calibri" })],
        })
      );
    }
  }

  // 5. FOR AND ON BEHALF OF THE SELLER + Official Red Stamp & Director Signature
  const showStamp = doc.showSampleStamp !== false;
  const sellerSigChildren: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 40 },
      children: [
        new TextRun({
          text: "FOR AND ON BEHALF OF THE SELLER",
          bold: true,
          size: 16,
          font: "Calibri",
        }),
      ],
    }),
  ];

  if (showStamp && stampSigBuf) {
    sellerSigChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 20, after: 20 },
        children: [
          new ImageRun({
            data: stampSigBuf,
            transformation: { width: 195, height: 92 },
            type: "png",
          }),
        ],
      })
    );
  } else {
    sellerSigChildren.push(new Paragraph({ spacing: { before: 650 }, children: [] }));
  }

  sellerSigChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `${company.representativeNameEn} – ${company.representativeTitleEn}`,
          bold: true,
          size: 16,
          font: "Calibri",
        }),
      ],
    })
  );

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 52, type: WidthType.PERCENTAGE },
            borders: noBorders(),
            children:
              doc.docType === "SALES_CONTRACT"
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 120 },
                      children: [
                        new TextRun({ text: "FOR AND ON BEHALF OF THE BUYER", bold: true, size: 16, font: "Calibri" }),
                      ],
                    }),
                    new Paragraph({ spacing: { before: 650 }, children: [] }),
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: cp.representativeName || "Authorized Signature",
                          bold: true,
                          size: 16,
                          font: "Calibri",
                        }),
                      ],
                    }),
                  ]
                : [],
          }),
          new TableCell({
            width: { size: 48, type: WidthType.PERCENTAGE },
            borders: noBorders(),
            children: sellerSigChildren,
          }),
        ],
      }),
    ],
  });
  bodyChildren.push(sigTable);

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 480, right: 560, bottom: 480, left: 560 },
          },
        },
        headers: {
          default: new Header({
            children: headerChildren,
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        shading: { fill: FOREST_GREEN, type: ShadingType.CLEAR },
                        borders: noBorders(),
                        margins: { top: 80, bottom: 80, left: 100, right: 100 },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({
                                text: "Thank you for partnership with Viet Argo – www.vietargo.com",
                                color: "FFFFFF",
                                bold: true,
                                size: 18,
                                font: "Calibri",
                              }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        },
        children: bodyChildren,
      },
    ],
  });

  const arrayBuf = await Packer.toBuffer(wordDoc);
  return Buffer.from(arrayBuf);
}
