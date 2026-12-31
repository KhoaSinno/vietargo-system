import fs from "node:fs";
import path from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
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

const BRAND_GREEN = "217D3D";
const BRAND_LIGHT = "EEF7F1";
const BORDER_GRAY = "CBD5E1";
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
      return { title: "PROFORMA INVOICE", noLabel: "PI No" };
    case "COMMERCIAL_INVOICE":
      return { title: "COMMERCIAL INVOICE", noLabel: "INVOICE No" };
    case "SALES_CONTRACT":
      return { title: "SALES CONTRACT", noLabel: "CONTRACT No" };
    default:
      return { title: "PRICE QUOTATION", noLabel: "QUOTATION No" };
  }
}

function formatEnDate(d: Date): string {
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "2-digit",
  });
}

function tryReadLogo(): Buffer | null {
  const candidates = [
    path.join(process.cwd(), "public", "images", "logo_long.png"),
    path.join(process.cwd(), "public", "logo_long.png"),
    path.join(process.cwd(), "public", "images", "logo_vietargo.png"),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p);
    } catch {
      // ignore
    }
  }
  return null;
}

function makeBorder(color = BORDER_GRAY) {
  return { style: BorderStyle.SINGLE, size: 4, color };
}

function cellBorders(color = BORDER_GRAY) {
  const b = makeBorder(color);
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

  const logoBuf = tryReadLogo();

  // Corporate green header band matching VietArgo template (typos fixed: IMPORT, PROFORMA, BANK ACCOUNT, partnership)
  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 28, type: WidthType.PERCENTAGE },
            shading: { fill: BRAND_GREEN, type: ShadingType.CLEAR },
            borders: noBorders(),
            margins: { top: 100, bottom: 100, left: 140, right: 80 },
            children: [
              logoBuf
                ? new Paragraph({
                    children: [
                      new ImageRun({
                        data: logoBuf,
                        transformation: { width: 135, height: 42 },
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
                        size: 28,
                        font: "Calibri",
                      }),
                    ],
                  }),
            ],
          }),
          new TableCell({
            width: { size: 72, type: WidthType.PERCENTAGE },
            shading: { fill: BRAND_GREEN, type: ShadingType.CLEAR },
            borders: noBorders(),
            margins: { top: 80, bottom: 80, left: 80, right: 140 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: company.nameEn.toUpperCase(),
                    bold: true,
                    color: "FFFFFF",
                    size: 20,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Address: ${company.addressEn}`,
                    color: "F1F5F9",
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `VNBN / Tax ID: ${company.taxId}  |  Tel: ${company.phone}  |  ATTN: ${company.attnName}`,
                    color: "F1F5F9",
                    size: 16,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Email: ${company.email}  |  Web: ${company.website}`,
                    color: "F1F5F9",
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

  // Consignee / Importer lines (omit empty optional fields per ss.md)
  const consigneeParas: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({ text: "CONSIGNEE / IMPORTER", bold: true, color: BRAND_GREEN, size: 18, font: "Calibri" }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: (cp.companyName || "ABCD COMPANY LIMITED").toUpperCase(), bold: true, size: 19, font: "Calibri" }),
      ],
    }),
  ];
  if (cp.address) {
    consigneeParas.push(
      new Paragraph({
        children: [
          new TextRun({ text: `Address: ${cp.address}`, size: 17, font: "Calibri" }),
        ],
      })
    );
  }
  if (cp.representativeName) {
    consigneeParas.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Attn: ${cp.representativeName}${cp.repTitle ? ` (${cp.repTitle})` : ""}`,
            size: 17,
            font: "Calibri",
          }),
        ],
      })
    );
  }
  if (cp.phone) {
    consigneeParas.push(
      new Paragraph({
        children: [new TextRun({ text: `Tel: ${cp.phone}`, size: 17, font: "Calibri" })],
      })
    );
  }
  if (cp.email) {
    consigneeParas.push(
      new Paragraph({
        children: [new TextRun({ text: `Email: ${cp.email}`, size: 17, font: "Calibri" })],
      })
    );
  }
  if (cp.website) {
    consigneeParas.push(
      new Paragraph({
        children: [new TextRun({ text: `Website: ${cp.website}`, size: 17, font: "Calibri" })],
      })
    );
  }
  if (cp.taxOrRegNumber) {
    consigneeParas.push(
      new Paragraph({
        children: [new TextRun({ text: `Business Reg. / Tax ID: ${cp.taxOrRegNumber}`, size: 17, font: "Calibri" })],
      })
    );
  }

  // Right metadata box
  const metaParas: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({ text: `${noLabel}: `, bold: true, size: 18, font: "Calibri" }),
        new TextRun({ text: doc.docNumber, bold: true, color: BRAND_GREEN, size: 18, font: "Calibri" }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "DATE: ", bold: true, size: 17, font: "Calibri" }),
        new TextRun({ text: formatEnDate(new Date(doc.issueDate)), size: 17, font: "Calibri" }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "TERMS OF DELIVERY: ", bold: true, size: 17, font: "Calibri" }),
        new TextRun({ text: logistics.termsOfDeliveryLabel, bold: true, size: 17, font: "Calibri" }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "COUNTRY OF ORIGIN: ", bold: true, size: 17, font: "Calibri" }),
        new TextRun({ text: doc.countryOfOrigin || "Vietnam", size: 17, font: "Calibri" }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "PAYMENT METHOD: ", bold: true, size: 17, font: "Calibri" }),
        new TextRun({ text: doc.paymentMethod === "LC" ? "Irrevocable L/C" : "T/T (Telegraphic Transfer)", size: 17, font: "Calibri" }),
      ],
    }),
  ];
  if (doc.validUntilDate && doc.docType === "PRICE_QUOTATION") {
    metaParas.push(
      new Paragraph({
        children: [
          new TextRun({ text: "VALID UNTIL: ", bold: true, size: 17, font: "Calibri" }),
          new TextRun({ text: formatEnDate(new Date(doc.validUntilDate)), size: 17, font: "Calibri" }),
        ],
      })
    );
  }

  const partyMetaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 58, type: WidthType.PERCENTAGE },
            borders: cellBorders(),
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            children: consigneeParas,
          }),
          new TableCell({
            width: { size: 42, type: WidthType.PERCENTAGE },
            borders: cellBorders(),
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            children: metaParas,
          }),
        ],
      }),
    ],
  });

  // Logistics grid (TBA rendered non-bold per ss.md)
  const makeLogCell = (label: string, val: string) =>
    new TableCell({
      width: { size: 50, type: WidthType.PERCENTAGE },
      borders: cellBorders(),
      margins: { top: 55, bottom: 55, left: 100, right: 100 },
      children: [
        new Paragraph({
          children: [
            new TextRun({ text: `${label}: `, bold: true, size: 16, font: "Calibri" }),
            new TextRun({
              text: val,
              bold: !isTbaValue(val),
              color: isTbaValue(val) ? "64748B" : DARK_INK,
              size: 16,
              font: "Calibri",
            }),
          ],
        }),
      ],
    });

  const logisticsTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeLogCell("PORT OF LOADING", logistics.portOfLoading),
          makeLogCell("VESSEL / VOYAGE / FLAG", logistics.vesselVoyageFlag),
        ],
      }),
      new TableRow({
        children: [
          makeLogCell("PORT OF DISCHARGE", logistics.portOfDischarge),
          makeLogCell("PLACE OF DELIVERY", logistics.placeOfDelivery),
        ],
      }),
    ],
  });

  // Line items table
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
      { text: "DESCRIPTION OF GOODS & SPECIFICATION", w: 46, align: AlignmentType.LEFT },
      { text: "UNIT", w: 10, align: AlignmentType.CENTER },
      { text: "QUANTITY", w: 12, align: AlignmentType.RIGHT },
      { text: `UNIT PRICE (${doc.currency})`, w: 13, align: AlignmentType.RIGHT },
      { text: `AMOUNT (${doc.currency})`, w: 13, align: AlignmentType.RIGHT },
    ].map(
      (col) =>
        new TableCell({
          width: { size: col.w, type: WidthType.PERCENTAGE },
          shading: { fill: BRAND_GREEN, type: ShadingType.CLEAR },
          borders: cellBorders(BRAND_GREEN),
          margins: { top: 70, bottom: 70, left: 70, right: 70 },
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
    const descChildren: Paragraph[] = [
      new Paragraph({
        children: [new TextRun({ text: line.itemName, bold: true, size: 17, font: "Calibri" })],
      }),
    ];
    if (line.specification) {
      descChildren.push(
        new Paragraph({
          children: [new TextRun({ text: line.specification, color: "475569", size: 15, font: "Calibri" })],
        })
      );
    }
    return new TableRow({
      children: [
        new TableCell({
          borders: cellBorders(),
          margins: { top: 60, bottom: 60, left: 60, right: 60 },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(idx + 1), size: 16, font: "Calibri" })] })],
        }),
        new TableCell({
          borders: cellBorders(),
          margins: { top: 60, bottom: 60, left: 80, right: 80 },
          children: descChildren,
        }),
        new TableCell({
          borders: cellBorders(),
          margins: { top: 60, bottom: 60, left: 60, right: 60 },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: line.unitLabel, size: 16, font: "Calibri" })] })],
        }),
        new TableCell({
          borders: cellBorders(),
          margins: { top: 60, bottom: 60, left: 60, right: 60 },
          children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: Number(line.quantity).toLocaleString("en-US", { maximumFractionDigits: 3 }), size: 16, font: "Calibri" })] })],
        }),
        new TableCell({
          borders: cellBorders(),
          margins: { top: 60, bottom: 60, left: 60, right: 60 },
          children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: formatUsdAmount(Number(line.unitPrice)), size: 16, font: "Calibri" })] })],
        }),
        new TableCell({
          borders: cellBorders(),
          margins: { top: 60, bottom: 60, left: 60, right: 60 },
          children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: formatUsdAmount(Number(line.lineTotal)), bold: true, size: 16, font: "Calibri" })] })],
        }),
      ],
    });
  });

  // Dynamic TOTAL <INCOTERM> <PORT/PLACE> row
  const totalRow = new TableRow({
    children: [
      new TableCell({
        columnSpan: 5,
        shading: { fill: BRAND_LIGHT, type: ShadingType.CLEAR },
        borders: cellBorders(),
        margins: { top: 70, bottom: 70, left: 80, right: 80 },
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: `${logistics.totalRowLabel} (${doc.currency})`,
                bold: true,
                color: BRAND_GREEN,
                size: 18,
                font: "Calibri",
              }),
            ],
          }),
        ],
      }),
      new TableCell({
        shading: { fill: BRAND_LIGHT, type: ShadingType.CLEAR },
        borders: cellBorders(),
        margins: { top: 70, bottom: 70, left: 70, right: 70 },
        children: [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({
                text: formatUsdAmount(totalAmountNum),
                bold: true,
                color: BRAND_GREEN,
                size: 18,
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
            borders: cellBorders(),
            margins: { top: 55, bottom: 55, left: 80, right: 80 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: depLabel, bold: true, size: 16, font: "Calibri" })],
              }),
            ],
          }),
          new TableCell({
            borders: cellBorders(),
            margins: { top: 55, bottom: 55, left: 70, right: 70 },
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
            shading: { fill: "FFFBF6", type: ShadingType.CLEAR },
            borders: cellBorders(),
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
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
            shading: { fill: "FFFBF6", type: ShadingType.CLEAR },
            borders: cellBorders(),
            margins: { top: 60, bottom: 60, left: 70, right: 70 },
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: formatUsdAmount(balanceDueNum),
                    bold: true,
                    color: "F26B1D",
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

  const bodyChildren: (Paragraph | Table)[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 100 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          color: BRAND_GREEN,
          size: 30,
          font: "Calibri",
        }),
      ],
    }),
    partyMetaTable,
    new Paragraph({ spacing: { before: 60, after: 40 }, children: [] }),
    logisticsTable,
  ];

  if (doc.notifyParty) {
    bodyChildren.push(
      new Paragraph({
        spacing: { before: 70, after: 40 },
        children: [
          new TextRun({ text: "NOTIFY PARTY: ", bold: true, size: 16, font: "Calibri" }),
          new TextRun({ text: doc.notifyParty, size: 16, font: "Calibri" }),
        ],
      })
    );
  }

  if (doc.goodsDescription) {
    bodyChildren.push(
      new Paragraph({
        spacing: { before: 40, after: 60 },
        children: [
          new TextRun({ text: "GOODS: ", bold: true, size: 16, font: "Calibri" }),
          new TextRun({ text: doc.goodsDescription, size: 16, font: "Calibri" }),
        ],
      })
    );
  }

  bodyChildren.push(itemsTable);

  // Say in words
  const wordsAmount =
    doc.docType === "COMMERCIAL_INVOICE" && depositExpNum > 0
      ? balanceDueNum
      : totalAmountNum;
  const wordsLabel =
    doc.docType === "COMMERCIAL_INVOICE" && depositExpNum > 0
      ? "SAY BALANCE DUE IN WORDS: "
      : "SAY IN WORDS: ";

  bodyChildren.push(
    new Paragraph({
      spacing: { before: 80, after: 60 },
      children: [
        new TextRun({ text: wordsLabel, bold: true, size: 16, font: "Calibri" }),
        new TextRun({
          text: usdToEnglishWords(wordsAmount, true),
          italics: true,
          bold: true,
          size: 16,
          font: "Calibri",
        }),
      ],
    })
  );

  if (doc.paymentTermText) {
    bodyChildren.push(
      new Paragraph({
        spacing: { before: 30, after: 60 },
        children: [
          new TextRun({ text: "PAYMENT TERM: ", bold: true, size: 16, font: "Calibri" }),
          new TextRun({ text: doc.paymentTermText, size: 16, font: "Calibri" }),
        ],
      })
    );
  }

  // Corporate Bank Account Block (PI, CI, Sales Contract)
  if (
    doc.bankAccount &&
    (doc.docType === "PROFORMA_INVOICE" ||
      doc.docType === "COMMERCIAL_INVOICE" ||
      doc.docType === "SALES_CONTRACT")
  ) {
    const bank = doc.bankAccount;
    const bankTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { fill: BRAND_LIGHT, type: ShadingType.CLEAR },
              borders: cellBorders(BRAND_GREEN),
              margins: { top: 70, bottom: 70, left: 100, right: 100 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: "SELLER'S BANK ACCOUNT DETAILS",
                      bold: true,
                      color: BRAND_GREEN,
                      size: 17,
                      font: "Calibri",
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({ text: "Beneficiary: ", bold: true, size: 16, font: "Calibri" }),
                    new TextRun({ text: bank.beneficiaryEn, size: 16, font: "Calibri" }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({ text: "Bank Name: ", bold: true, size: 16, font: "Calibri" }),
                    new TextRun({ text: bank.bankNameEn, size: 16, font: "Calibri" }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({ text: `Account No (${bank.currency}): `, bold: true, size: 16, font: "Calibri" }),
                    new TextRun({ text: bank.accountNumber, bold: true, size: 16, font: "Calibri" }),
                    ...(bank.swiftCode
                      ? [
                          new TextRun({ text: "   |   SWIFT Code: ", bold: true, size: 16, font: "Calibri" }),
                          new TextRun({ text: bank.swiftCode, bold: true, size: 16, font: "Calibri" }),
                        ]
                      : []),
                  ],
                }),
                ...(bank.bankAddressEn
                  ? [
                      new Paragraph({
                        children: [
                          new TextRun({ text: "Bank Address: ", bold: true, size: 16, font: "Calibri" }),
                          new TextRun({ text: bank.bankAddressEn, size: 16, font: "Calibri" }),
                        ],
                      }),
                    ]
                  : []),
              ],
            }),
          ],
        }),
      ],
    });
    bodyChildren.push(bankTable);
  }

  // Required Documents — ONLY checked items, compact 3 columns x 2 rows grid
  const rawDocs = Array.isArray(doc.requiredDocsJson)
    ? (doc.requiredDocsJson as unknown as RequiredDocItem[])
    : [];
  const checkedDocs = rawDocs.filter((item) => item && item.checked && item.label);
  if (checkedDocs.length > 0) {
    bodyChildren.push(
      new Paragraph({
        spacing: { before: 90, after: 40 },
        children: [
          new TextRun({
            text: "DOCUMENTS REQUIRED:",
            bold: true,
            color: BRAND_GREEN,
            size: 16,
            font: "Calibri",
          }),
        ],
      })
    );

    const gridRows: TableRow[] = [];
    for (let i = 0; i < checkedDocs.length; i += 3) {
      const slice = checkedDocs.slice(i, i + 3);
      const cells = [0, 1, 2].map((colIdx) => {
        const item = slice[colIdx];
        return new TableCell({
          width: { size: 33, type: WidthType.PERCENTAGE },
          borders: noBorders(),
          margins: { top: 20, bottom: 20, left: 40, right: 40 },
          children: [
            new Paragraph({
              children: item
                ? [
                    new TextRun({
                      text: `${i + colIdx + 1}. ${item.label}`,
                      size: 15,
                      font: "Calibri",
                    }),
                  ]
                : [],
            }),
          ],
        });
      });
      gridRows.push(new TableRow({ children: cells }));
    }
    bodyChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: gridRows,
      })
    );
  }

  // Editable Sales Contract Clauses
  if (doc.docType === "SALES_CONTRACT" && Array.isArray(doc.clausesJson)) {
    const clauses = doc.clausesJson as unknown as ContractClauseItem[];
    for (const c of clauses) {
      bodyChildren.push(
        new Paragraph({
          spacing: { before: 80, after: 20 },
          children: [new TextRun({ text: c.title, bold: true, size: 16, font: "Calibri" })],
        }),
        new Paragraph({
          spacing: { after: 40 },
          children: [new TextRun({ text: c.body, size: 15, font: "Calibri" })],
        })
      );
    }
  }

  // Signature block (FOR AND ON BEHALF OF THE SELLER kept consistent across all export docs)
  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders(),
            children:
              doc.docType === "SALES_CONTRACT"
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 140 },
                      children: [
                        new TextRun({ text: "FOR AND ON BEHALF OF THE BUYER", bold: true, size: 17, font: "Calibri" }),
                      ],
                    }),
                    new Paragraph({ spacing: { before: 500 }, children: [] }),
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
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders(),
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 140 },
                children: [
                  new TextRun({
                    text: "FOR AND ON BEHALF OF THE SELLER",
                    bold: true,
                    color: BRAND_GREEN,
                    size: 17,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: company.nameEn.toUpperCase(),
                    bold: true,
                    size: 15,
                    font: "Calibri",
                  }),
                ],
              }),
              new Paragraph({ spacing: { before: 460 }, children: [] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${company.representativeNameEn} – ${company.representativeTitleEn}`,
                    bold: true,
                    size: 17,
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
  bodyChildren.push(sigTable);

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 550, right: 650, bottom: 550, left: 650 },
          },
        },
        headers: {
          default: new Header({
            children: [headerTable],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                shading: { fill: BRAND_GREEN, type: ShadingType.CLEAR },
                spacing: { before: 60, after: 60 },
                children: [
                  new TextRun({
                    text: "Thank you for your partnership with Viet Argo – www.vietargo.com",
                    color: "FFFFFF",
                    bold: true,
                    size: 16,
                    font: "Calibri",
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
