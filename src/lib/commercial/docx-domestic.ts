import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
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
import { vndToVietnameseWords } from "./number-to-words";
import type { CounterpartySnapshot } from "./schemas";

export interface DomesticDocxPayload {
  doc: CommercialDocument & {
    lines: CommercialDocumentLine[];
    bankAccount: CompanyBankAccount | null;
  };
  company: CompanyProfile;
}

interface PartyBlock {
  name: string;
  address: string;
  taxId?: string | null;
  phone: string;
  repName: string;
  repTitle: string;
  repIdCardNo?: string | null;
  repIdCardDate?: string | null;
  repIdCardPlace?: string | null;
  businessRegFirstDate?: string | null;
  bankText?: string | null;
}

function makeBorder() {
  return { style: BorderStyle.SINGLE, size: 4, color: "334155" };
}

function cellBorders() {
  const b = makeBorder();
  return { top: b, bottom: b, left: b, right: b };
}

function noBorders() {
  const n = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  return { top: n, bottom: n, left: n, right: n };
}

function formatVnDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `ngày ${dd} tháng ${mm} năm ${d.getFullYear()}`;
}

function formatVnd(n: number): string {
  return Math.round(n).toLocaleString("vi-VN");
}

function renderPartyParagraphs(roleTitle: string, p: PartyBlock): Paragraph[] {
  const out: Paragraph[] = [
    new Paragraph({
      spacing: { before: 100, after: 40 },
      children: [
        new TextRun({ text: `${roleTitle}: ${p.name.toUpperCase()}`, bold: true, size: 22, font: "Times New Roman" }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `Địa chỉ: ${p.address}`, size: 21, font: "Times New Roman" }),
      ],
    }),
  ];
  if (p.taxId) {
    out.push(
      new Paragraph({
        children: [new TextRun({ text: `Mã số thuế / ĐKKD: ${p.taxId}`, size: 21, font: "Times New Roman" })],
      })
    );
  }
  if (p.businessRegFirstDate) {
    out.push(
      new Paragraph({
        children: [new TextRun({ text: `Đăng ký lần đầu: ${p.businessRegFirstDate}`, size: 21, font: "Times New Roman" })],
      })
    );
  }
  out.push(
    new Paragraph({
      children: [
        new TextRun({
          text: `Đại diện: ${p.repName}   –   Chức vụ: ${p.repTitle}`,
          bold: true,
          size: 21,
          font: "Times New Roman",
        }),
      ],
    })
  );
  if (p.repIdCardNo) {
    out.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `CCCD số: ${p.repIdCardNo}${p.repIdCardDate ? `   cấp ngày ${p.repIdCardDate}` : ""}${p.repIdCardPlace ? `   tại ${p.repIdCardPlace}` : ""}`,
            size: 21,
            font: "Times New Roman",
          }),
        ],
      })
    );
  }
  out.push(
    new Paragraph({
      children: [new TextRun({ text: `Điện thoại: ${p.phone}`, size: 21, font: "Times New Roman" })],
    })
  );
  if (p.bankText) {
    out.push(
      new Paragraph({
        children: [new TextRun({ text: `Tài khoản ngân hàng: ${p.bankText}`, size: 21, font: "Times New Roman" })],
      })
    );
  }
  return out;
}

function makeSignatureTable(seller: PartyBlock, buyer: PartyBlock): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders(),
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 160 },
                children: [new TextRun({ text: "ĐẠI DIỆN BÊN A (BÊN BÁN)", bold: true, size: 21, font: "Times New Roman" })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: "(Ký, ghi rõ họ tên và đóng dấu)", italics: true, size: 19, font: "Times New Roman" })],
              }),
              new Paragraph({ spacing: { before: 650 }, children: [] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: seller.repName, bold: true, size: 21, font: "Times New Roman" })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders(),
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 160 },
                children: [new TextRun({ text: "ĐẠI DIỆN BÊN B (BÊN MUA)", bold: true, size: 21, font: "Times New Roman" })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: "(Ký, ghi rõ họ tên và đóng dấu)", italics: true, size: 19, font: "Times New Roman" })],
              }),
              new Paragraph({ spacing: { before: 650 }, children: [] }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: buyer.repName, bold: true, size: 21, font: "Times New Roman" })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

/**
 * Generates VietArgo's unified Domestic Bundle (.docx, low-ink monochrome):
 * 1. HỢP ĐỒNG NGUYÊN TẮC (auto-swaps VietArgo between Bên Bán / Bên Mua)
 * 2. BẢNG BÁO GIÁ & XÁC NHẬN ĐƠN HÀNG (with Vietnamese amount-in-words)
 * 3. BIÊN BẢN GIAO NHẬN HÀNG HÓA (with corrected legal wording on Page 6)
 */
export async function generateDomesticBundleDocxBuffer(
  payload: DomesticDocxPayload
): Promise<Buffer> {
  const { doc, company } = payload;
  const cp = (doc.counterpartySnapshot || {}) as unknown as CounterpartySnapshot;

  const bankSummary = doc.bankAccount
    ? `${doc.bankAccount.accountNumber} tại ${doc.bankAccount.bankNameVn || doc.bankAccount.bankNameEn}`
    : null;

  const vietArgoParty: PartyBlock = {
    name: company.nameVn,
    address: company.addressVn,
    taxId: company.taxId,
    phone: company.phone,
    repName: company.representativeNameVn,
    repTitle: company.representativeTitleVn,
    repIdCardNo: company.repIdCardNo,
    repIdCardDate: company.repIdCardDate,
    repIdCardPlace: company.repIdCardPlace,
    bankText: bankSummary,
  };

  const counterparty: PartyBlock = {
    name: cp.companyName || "ĐỐI TÁC",
    address: cp.address || "",
    taxId: cp.taxOrRegNumber || null,
    phone: cp.phone || "",
    repName: cp.representativeName || "",
    repTitle: cp.repTitle || "Đại diện",
    repIdCardNo: cp.repIdCardNo || null,
    repIdCardDate: cp.repIdCardDate || null,
    repIdCardPlace: cp.repIdCardPlace || null,
    businessRegFirstDate: cp.businessRegFirstDate || null,
  };

  // Auto-swap Bên A (Bên Bán) and Bên B (Bên Mua)
  const seller = doc.vietArgoSide === "SELLER" ? vietArgoParty : counterparty;
  const buyer = doc.vietArgoSide === "SELLER" ? counterparty : vietArgoParty;

  const paymentDays = doc.paymentDays ?? (doc.vietArgoSide === "SELLER" ? 30 : 180);
  const issueDateStr = formatVnDate(new Date(doc.issueDate));
  const isService = doc.domesticCategory === "SERVICE_BUY";
  const contractHeading = isService
    ? "HỢP ĐỒNG NGUYÊN TẮC CUNG CẤP DỊCH VỤ"
    : "HỢP ĐỒNG NGUYÊN TẮC MUA BÁN HÀNG HÓA";

  const totalAmountNum = Number(doc.totalAmount);
  const subtotalNum = Number(doc.subtotalAmount);
  const taxNum = Number(doc.taxAmount);

  // Item table used in Quotation & Delivery Receipt
  const buildItemsTable = (includePrices: boolean) => {
    const headers = includePrices
      ? ["STT", "Tên hàng hóa / Dịch vụ", "ĐVT", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)"]
      : ["STT", "Tên hàng hóa / Dịch vụ", "Quy cách", "ĐVT", "Số lượng thực giao", "Ghi chú"];

    const headerRow = new TableRow({
      tableHeader: true,
      children: headers.map(
        (h) =>
          new TableCell({
            borders: cellBorders(),
            margins: { top: 60, bottom: 60, left: 60, right: 60 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: h, bold: true, size: 20, font: "Times New Roman" })],
              }),
            ],
          })
      ),
    });

    const rows = doc.lines.map((line, idx) => {
      const cells = includePrices
        ? [
            { t: String(idx + 1), a: AlignmentType.CENTER },
            { t: `${line.itemName}${line.specification ? ` (${line.specification})` : ""}`, a: AlignmentType.LEFT },
            { t: line.unitLabel, a: AlignmentType.CENTER },
            { t: Number(line.quantity).toLocaleString("vi-VN"), a: AlignmentType.RIGHT },
            { t: formatVnd(Number(line.unitPrice)), a: AlignmentType.RIGHT },
            { t: formatVnd(Number(line.lineTotal)), a: AlignmentType.RIGHT },
          ]
        : [
            { t: String(idx + 1), a: AlignmentType.CENTER },
            { t: line.itemName, a: AlignmentType.LEFT },
            { t: line.specification || "Theo tiêu chuẩn", a: AlignmentType.LEFT },
            { t: line.unitLabel, a: AlignmentType.CENTER },
            { t: Number(line.quantity).toLocaleString("vi-VN"), a: AlignmentType.RIGHT },
            { t: "Đạt yêu cầu", a: AlignmentType.CENTER },
          ];
      return new TableRow({
        children: cells.map(
          (c) =>
            new TableCell({
              borders: cellBorders(),
              margins: { top: 55, bottom: 55, left: 60, right: 60 },
              children: [
                new Paragraph({
                  alignment: c.a,
                  children: [new TextRun({ text: c.t, size: 20, font: "Times New Roman" })],
                }),
              ],
            })
        ),
      });
    });

    const extra: TableRow[] = [];
    if (includePrices) {
      if (taxNum > 0) {
        extra.push(
          new TableRow({
            children: [
              new TableCell({
                columnSpan: 5,
                borders: cellBorders(),
                margins: { top: 55, bottom: 55, left: 60, right: 60 },
                children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "Cộng tiền hàng (chưa thuế)", bold: true, size: 20, font: "Times New Roman" })] })],
              }),
              new TableCell({
                borders: cellBorders(),
                margins: { top: 55, bottom: 55, left: 60, right: 60 },
                children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: formatVnd(subtotalNum), bold: true, size: 20, font: "Times New Roman" })] })],
              }),
            ],
          }),
          new TableRow({
            children: [
              new TableCell({
                columnSpan: 5,
                borders: cellBorders(),
                margins: { top: 55, bottom: 55, left: 60, right: 60 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text:
                          doc.taxMode === "PERCENT"
                            ? `Thuế GTGT (${Number(doc.taxValue)}%)`
                            : "Thuế GTGT (Số tiền cố định)",
                        bold: true,
                        size: 20,
                        font: "Times New Roman",
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                borders: cellBorders(),
                margins: { top: 55, bottom: 55, left: 60, right: 60 },
                children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: formatVnd(taxNum), bold: true, size: 20, font: "Times New Roman" })] })],
              }),
            ],
          })
        );
      }
      extra.push(
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 5,
              borders: cellBorders(),
              margins: { top: 65, bottom: 65, left: 60, right: 60 },
              children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "TỔNG CỘNG THANH TOÁN (VNĐ)", bold: true, size: 21, font: "Times New Roman" })] })],
            }),
            new TableCell({
              borders: cellBorders(),
              margins: { top: 65, bottom: 65, left: 60, right: 60 },
              children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: formatVnd(totalAmountNum), bold: true, size: 21, font: "Times New Roman" })] })],
            }),
          ],
        })
      );
    }

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...rows, ...extra],
    });
  };

  const children: (Paragraph | Table)[] = [
    // --- PART 1: HỢP ĐỒNG NGUYÊN TẮC ---
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", bold: true, size: 22, font: "Times New Roman" })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      children: [new TextRun({ text: "Độc lập – Tự do – Hạnh phúc", bold: true, underline: {}, size: 21, font: "Times New Roman" })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 40 },
      children: [new TextRun({ text: contractHeading, bold: true, size: 26, font: "Times New Roman" })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new TextRun({ text: `Số: ${doc.docNumber}`, bold: true, italics: true, size: 21, font: "Times New Roman" })],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: `Hôm nay, ${issueDateStr}, tại ${company.addressVn}, chúng tôi gồm có:`,
          italics: true,
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    ...renderPartyParagraphs("BÊN A (BÊN BÁN)", seller),
    ...renderPartyParagraphs("BÊN B (BÊN MUA)", buyer),
    new Paragraph({
      spacing: { before: 120, after: 60 },
      children: [
        new TextRun({
          text: "Sau khi bàn bạc, hai bên thống nhất ký kết Hợp đồng nguyên tắc với các điều khoản sau:",
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 80, after: 30 },
      children: [new TextRun({ text: "ĐIỀU 1: ĐỐI TƯỢNG HỢP ĐỒNG & CHẤT LƯỢNG", bold: true, size: 21, font: "Times New Roman" })],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: isService
            ? "Bên A đồng ý cung cấp và Bên B đồng ý sử dụng dịch vụ theo từng Báo giá / Đơn đặt hàng xác nhận kèm theo Hợp đồng này. Không chốt tổng giá trị cố định; thanh toán theo khối lượng nghiệm thu thực tế từng đợt."
            : "Bên A đồng ý bán và Bên B đồng ý mua hàng hóa theo từng Bảng báo giá / Đơn đặt hàng và Biên bản giao nhận hàng hóa thực tế từng chuyến kèm theo Hợp đồng này.",
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 80, after: 30 },
      children: [new TextRun({ text: "ĐIỀU 2: GIÁ CẢ & PHƯƠNG THỨC THANH TOÁN", bold: true, size: 21, font: "Times New Roman" })],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Đơn giá được xác nhận theo Bảng báo giá từng đợt. Bên B thanh toán cho Bên A bằng hình thức chuyển khoản ngân hàng trong vòng ${paymentDays} ngày kể từ ngày nhận đủ hàng hóa và hóa đơn tài chính hợp lệ.`,
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 80, after: 30 },
      children: [new TextRun({ text: "ĐIỀU 3: GIAO NHẬN & NGHIỆM THU", bold: true, size: 21, font: "Times New Roman" })],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: "Việc giao nhận hàng hóa được lập thành Biên bản giao nhận hàng hóa có xác nhận của đại diện hai bên làm căn cứ xuất hóa đơn và thanh toán.",
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 80, after: 30 },
      children: [new TextRun({ text: "ĐIỀU 4: HIỆU LỰC HỢP ĐỒNG", bold: true, size: 21, font: "Times New Roman" })],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: "Hợp đồng có hiệu lực 01 năm kể từ ngày ký và được lập thành 02 bản có giá trị pháp lý như nhau, mỗi bên giữ 01 bản.",
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    makeSignatureTable(seller, buyer),

    // --- PART 2: BẢNG BÁO GIÁ & XÁC NHẬN ĐƠN HÀNG ---
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [new TextRun({ text: "PHỤ LỤC 01: BẢNG BÁO GIÁ & XÁC NHẬN ĐƠN HÀNG", bold: true, size: 24, font: "Times New Roman" })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new TextRun({ text: `(Đính kèm Hợp đồng số ${doc.docNumber} – ${issueDateStr})`, italics: true, size: 20, font: "Times New Roman" })],
    }),
    new Paragraph({
      spacing: { after: 80 },
      children: [
        new TextRun({ text: `Bên Bán: ${seller.name}   |   Bên Mua: ${buyer.name}`, bold: true, size: 20, font: "Times New Roman" }),
      ],
    }),
    buildItemsTable(true),
    new Paragraph({
      spacing: { before: 100, after: 80 },
      children: [
        new TextRun({ text: "Bằng chữ: ", bold: true, size: 21, font: "Times New Roman" }),
        new TextRun({ text: vndToVietnameseWords(totalAmountNum), italics: true, bold: true, size: 21, font: "Times New Roman" }),
      ],
    }),
    makeSignatureTable(seller, buyer),

    // --- PART 3: BIÊN BẢN GIAO NHẬN HÀNG HÓA (FIXED LEGAL WORDING) ---
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [new TextRun({ text: "BIÊN BẢN GIAO NHẬN HÀNG HÓA", bold: true, size: 25, font: "Times New Roman" })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [new TextRun({ text: `(Theo Hợp đồng số ${doc.docNumber} – ${issueDateStr})`, italics: true, size: 20, font: "Times New Roman" })],
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: `Hôm nay, ${issueDateStr}, đại diện Bên Bán (${seller.name}) và Bên Mua (${buyer.name}) tiến hành bàn giao và nghiệm thu hàng hóa cụ thể như sau:`,
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    buildItemsTable(false),
    new Paragraph({
      spacing: { before: 120, after: 80 },
      children: [
        // Corrected legal wording per Phase 9 spec (fixes reversed Bên Bán/Bên Mua text in legacy template)
        new TextRun({
          text: `Bên Mua (${buyer.name}) xác nhận đã nhận đủ hàng hóa do Bên Bán (${seller.name}) giao đúng chủng loại, số lượng và quy cách như bảng trên.`,
          bold: true,
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: "Biên bản được lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản làm cơ sở thanh toán.",
          size: 21,
          font: "Times New Roman",
        }),
      ],
    }),
    makeSignatureTable(seller, buyer),
  ];

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 800, right: 850, bottom: 800, left: 950 },
          },
        },
        children,
      },
    ],
  });

  const arrayBuf = await Packer.toBuffer(wordDoc);
  return Buffer.from(arrayBuf);
}
