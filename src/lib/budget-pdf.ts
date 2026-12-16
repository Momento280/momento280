import { PRODUCT_CATEGORIES, labelOf } from "@/lib/labels";
import {
  DEFAULT_VAT_PERCENTAGE,
  budgetSections,
  budgetTotal,
  formatDate,
  lineTotal,
  vatAt,
  vatLabel,
} from "@/lib/rules";
import { tr } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";

export type PdfLine = {
  name: string;
  description: string | null;
  quantity: number;
  unit_price: number;
  category: string | null;
  rejected?: boolean | null;
};

// The PDF's built-in fonts lack the narrow spaces Intl uses, so amounts are written by hand.
export function money(n: number): string {
  const [int = "0", dec = "00"] = Math.abs(n).toFixed(2).split(".");
  return `${n < 0 ? "-" : ""}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${dec} €`;
}

export const GOLD: [number, number, number] = [201, 169, 110];
export const INK: [number, number, number] = [34, 34, 34];
export const GREY: [number, number, number] = [150, 150, 150];

export type BudgetPdfInput = {
  title: string;
  date: string | null;
  items: PdfLine[];
  withVat: boolean;
  /** VAT percentage when `withVat`; 21 when not given. */
  vatPercentage?: number;
};

export type PaymentDetails = { holder: string; iban: string };

/** The PDF libraries, loaded by the caller: the browser and the server load different builds. */
export type PdfLibs = {
  jsPDF: typeof import("jspdf").jsPDF;
  autoTable: typeof import("jspdf-autotable").default;
};

/** Builds the budget as a PDF from its lines and starts the download. Browser only. */
export async function downloadBudgetPdf(o: BudgetPdfInput & { filename: string }): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = buildBudgetPdf({ jsPDF, autoTable }, o, await paymentDetails());
  saveBlob(doc.output("blob"), o.filename);
}

/** Draws the budget: lines by section, totals, payment details and conditions. Browser and server. */
export function buildBudgetPdf(
  { jsPDF, autoTable }: PdfLibs,
  o: BudgetPdfInput,
  payment?: Partial<PaymentDetails>,
): import("jspdf").jsPDF {
  const pay = {
    holder: payment?.holder?.trim() || PAYMENT_HOLDER,
    iban: payment?.iban?.trim() || PAYMENT_IBAN,
  };
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 16;
  const right = doc.internal.pageSize.getWidth() - 16;

  doc
    .setFont("helvetica", "normal")
    .setFontSize(10)
    .setTextColor(...GOLD)
    .setCharSpace(1.2);
  doc.text("MOMENTO280", left, 18);
  doc
    .setCharSpace(0)
    .setTextColor(...GREY)
    .setFontSize(9);
  doc.text(
    tr("Emitido el {0}", { 0: formatDate(new Date().toISOString().slice(0, 10)) }),
    right,
    18,
    { align: "right" },
  );
  doc
    .setDrawColor(...GOLD)
    .setLineWidth(0.4)
    .line(left, 21.5, right, 21.5);
  doc
    .setTextColor(...GREY)
    .setFontSize(10)
    .text(tr("PRESUPUESTO"), left, 31);
  doc
    .setTextColor(...INK)
    .setFontSize(20)
    .text(doc.splitTextToSize(o.title, right - left), left, 40);
  doc
    .setFontSize(10)
    .setTextColor(90, 90, 90)
    .text(
      o.date
        ? tr("Fecha de la boda: {0}", { 0: formatDate(o.date) })
        : tr("Fecha de la boda: por confirmar"),
      left,
      47,
    );

  type Cell = string | { content: string; colSpan?: number; styles?: Record<string, unknown> };
  const body: Cell[][] = [];
  for (const section of budgetSections(o.items)) {
    body.push([
      {
        content: labelOf(PRODUCT_CATEGORIES, section.category).toUpperCase(),
        colSpan: 4,
        styles: { fillColor: [247, 242, 233], textColor: INK, fontStyle: "bold", fontSize: 8.5 },
      },
    ]);
    for (const i of section.items) {
      const styles = i.rejected ? { textColor: GREY } : {};
      const concept = `${i.name}${i.rejected ? `  (${tr("descartado")})` : ""}${i.description ? `\n${i.description}` : ""}`;
      body.push([
        { content: concept, styles },
        { content: String(i.quantity), styles: { ...styles, halign: "right" } },
        { content: money(i.unit_price), styles: { ...styles, halign: "right" } },
        {
          content: i.rejected
            ? `${tr("Descartado")}\n(${money(lineTotal(i))})`
            : money(lineTotal(i)),
          styles: { ...styles, halign: "right" },
        },
      ]);
    }
    body.push([
      {
        content: tr("Subtotal {0}", { 0: labelOf(PRODUCT_CATEGORIES, section.category) }),
        colSpan: 3,
        styles: { halign: "right", textColor: [90, 90, 90], fontSize: 9 },
      },
      {
        content: money(section.subtotal),
        styles: { halign: "right", fontStyle: "bold", fontSize: 9 },
      },
    ]);
  }

  autoTable(doc, {
    startY: 54,
    margin: { left, right: 16 },
    head: [
      [
        tr("Concepto"),
        { content: tr("Cant."), styles: { halign: "right" } },
        { content: tr("Precio unitario"), styles: { halign: "right" } },
        { content: tr("Importe"), styles: { halign: "right" } },
      ],
    ],
    body,
    theme: "plain",
    styles: {
      font: "helvetica",
      fontSize: 10,
      textColor: INK,
      cellPadding: { top: 2.4, bottom: 2.4, left: 2, right: 2 },
      lineColor: [228, 228, 228],
      lineWidth: { bottom: 0.1 },
    },
    headStyles: { textColor: GREY, fontSize: 8.5, fontStyle: "normal" },
    columnStyles: { 1: { cellWidth: 18 }, 2: { cellWidth: 32 }, 3: { cellWidth: 32 } },
    rowPageBreak: "avoid",
  });

  const percentage = o.withVat ? (o.vatPercentage ?? DEFAULT_VAT_PERCENTAGE) : 0;
  const totals = vatAt(budgetTotal(o.items), percentage);
  const rows: Cell[][] = o.withVat
    ? [
        [tr("Subtotal"), money(totals.subtotal)],
        [vatLabel(percentage), money(totals.vat)],
        [
          { content: tr("Total con IVA"), styles: { fontStyle: "bold", fontSize: 12 } },
          { content: money(totals.total), styles: { fontStyle: "bold", fontSize: 12 } },
        ],
      ]
    : [
        [
          { content: tr("Total"), styles: { fontStyle: "bold", fontSize: 12 } },
          { content: money(totals.total), styles: { fontStyle: "bold", fontSize: 12 } },
        ],
      ];
  const after =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 54;
  autoTable(doc, {
    startY: after + 6,
    margin: { left: right - 80, right: 16 },
    body: rows,
    theme: "plain",
    styles: { font: "helvetica", fontSize: 10, textColor: INK, cellPadding: 1.8 },
    columnStyles: { 0: { halign: "right" }, 1: { halign: "right", cellWidth: 36 } },
    pageBreak: "avoid",
  });
  if (!o.withVat) {
    const y =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? after) +
      5;
    doc
      .setFontSize(8.5)
      .setTextColor(...GREY)
      .text(tr("Importes sin IVA."), right, y, { align: "right" });
  }

  const last =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? after;
  const bottom = doc.internal.pageSize.getHeight() - 16;
  let y = last + (o.withVat ? 12 : 17);

  /** Writes a titled block in one piece, on a new page when it does not fit in the current one. */
  const block = (title: string, rows: string[], size: number, numbered: boolean) => {
    const indent = numbered ? 5 : 0;
    const lineHeight = size * 0.3528 * 1.35;
    doc.setFont("helvetica", "normal").setFontSize(size);
    const wrapped = rows.map((row) => doc.splitTextToSize(row, right - left - indent) as string[]);
    const height =
      lineHeight * 1.6 + wrapped.reduce((sum, w) => sum + w.length * lineHeight + 0.8, 0);
    if (y + height > bottom) {
      doc.addPage();
      y = 22;
    }
    doc
      .setFontSize(size + 1)
      .setTextColor(...GOLD)
      .text(title, left, y);
    y += lineHeight * 1.6;
    doc.setFontSize(size).setTextColor(...GREY);
    wrapped.forEach((lines, i) => {
      if (numbered) doc.text(`${i + 1}.`, left, y);
      doc.text(lines, left + indent, y, { lineHeightFactor: 1.35 });
      y += lines.length * lineHeight + 0.8;
    });
    y += 7;
  };

  block(
    tr("Datos de pago"),
    [
      tr("Titular: {0}", { 0: pay.holder }),
      tr("Banco: {0}", { 0: PAYMENT_BANK }),
      `IBAN: ${pay.iban}`,
    ],
    9,
    false,
  );
  block(tr("Condiciones"), budgetConditions(), 8, true);

  return doc;
}

const PAYMENT_HOLDER = "MOMENTO 280 S.L.";
const PAYMENT_BANK = "BBVA";
const PAYMENT_IBAN = "ES24 0182 2372 3102 0163 4006";

/** The studio's account from its settings; the built-in one when the reader may not see the settings. */
async function paymentDetails(): Promise<Partial<PaymentDetails>> {
  try {
    const { data } = await supabase
      .from("studio_settings")
      .select("legal_name, iban")
      .maybeSingle();
    return { holder: data?.legal_name ?? "", iban: data?.iban ?? "" };
  } catch {
    return {};
  }
}

/** The conditions printed at the end of every budget, in the reader's language. */
export function budgetConditions(): string[] {
  return [
    tr("Para confirmar el pedido se requiere el abono del 75% del importe total."),
    tr("El 25% restante deberá abonarse como mínimo 15 días antes de la fecha del evento."),
    tr("Este presupuesto tiene una validez de 30 días desde la fecha de emisión."),
    tr("Cualquier modificación sobre el diseño aprobado podrá suponer un coste adicional."),
    tr(
      "En caso de cancelación con más de 60 días de antelación se retendrá el 50% de la señal; con menos de 60 días se retendrá el 100%.",
    ),
    tr(
      "MOMENTO 280 S.L. se reserva el derecho a utilizar fotografías del evento con fines promocionales, salvo indicación expresa del cliente.",
    ),
    tr(
      "El transporte y montaje no están incluidos en el presupuesto salvo que se indique expresamente.",
    ),
  ];
}

/** Starts the download of a file built in the browser. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function pdfSlug(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function budgetPdfName(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `Presupuesto-${slug || "Momento280"}.pdf`;
}
