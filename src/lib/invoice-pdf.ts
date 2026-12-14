import { GOLD, GREY, INK, money, pdfSlug, saveBlob } from "@/lib/budget-pdf";
import { budgetTotal, formatDate, lineTotal, vatBreakdown } from "@/lib/rules";
import { tr } from "@/lib/i18n";

export type InvoicePdf = {
  number: string | null;
  issuedAt: string;
  dueAt: string | null;
  weddingName: string;
  client: { name: string; nif: string; address: string };
  studio: {
    legal_name: string;
    nif: string | null;
    address: string | null;
    email: string | null;
    phone: string | null;
    iban: string | null;
  };
  items: { name: string; description: string | null; quantity: number; unit_price: number }[];
  withVat: boolean;
  notes: string | null;
};

/** Builds an invoice as a PDF, in the same style as the budget, and starts the download. Browser only. */
export async function downloadInvoicePdf(o: InvoicePdf): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 16;
  const right = doc.internal.pageSize.getWidth() - 16;
  const mid = left + (right - left) / 2 + 4;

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
  doc.text(tr("Fecha de emisión: {0}", { 0: formatDate(o.issuedAt) }), right, 18, {
    align: "right",
  });
  if (o.dueAt)
    doc.text(tr("Vencimiento: {0}", { 0: formatDate(o.dueAt) }), right, 22.5, { align: "right" });
  doc
    .setDrawColor(...GOLD)
    .setLineWidth(0.4)
    .line(left, 25.5, right, 25.5);
  doc
    .setTextColor(...GREY)
    .setFontSize(10)
    .text(tr("FACTURA"), left, 35);
  doc
    .setTextColor(...INK)
    .setFontSize(20)
    .text(o.number ?? tr("BORRADOR"), left, 44);
  doc
    .setFontSize(10)
    .setTextColor(90, 90, 90)
    .text(doc.splitTextToSize(o.weddingName, right - left), left, 51);

  const block = (title: string, lines: (string | null | undefined)[], x: number) => {
    doc
      .setFontSize(8.5)
      .setTextColor(...GREY)
      .text(title, x, 62);
    doc.setFontSize(10).setTextColor(...INK);
    let y = 68;
    for (const line of lines.filter((l): l is string => !!l && l.trim() !== "")) {
      const wrapped = doc.splitTextToSize(line, right - mid - 2) as string[];
      doc.text(wrapped, x, y);
      y += 5 * wrapped.length;
    }
    return y;
  };
  const s = o.studio;
  const yStudio = block(
    tr("EMISOR"),
    [s.legal_name, s.nif ? `NIF: ${s.nif}` : null, s.address, s.email, s.phone],
    left,
  );
  const yClient = block(
    tr("CLIENTE"),
    [o.client.name, o.client.nif ? `NIF/CIF: ${o.client.nif}` : null, o.client.address],
    mid,
  );
  const startY = Math.max(yStudio, yClient) + 4;

  autoTable(doc, {
    startY,
    margin: { left, right: 16 },
    head: [
      [
        tr("Concepto"),
        { content: tr("Cant."), styles: { halign: "right" } },
        { content: tr("Precio unitario"), styles: { halign: "right" } },
        { content: tr("Importe"), styles: { halign: "right" } },
      ],
    ],
    body: o.items.map((i) => [
      `${i.name}${i.description ? `\n${i.description}` : ""}`,
      { content: String(i.quantity), styles: { halign: "right" } },
      { content: money(i.unit_price), styles: { halign: "right" } },
      { content: money(lineTotal(i)), styles: { halign: "right" } },
    ]),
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

  const totals = vatBreakdown(budgetTotal(o.items), o.withVat);
  const bold = { fontStyle: "bold" as const, fontSize: 12 };
  const rows = o.withVat
    ? [
        [tr("Base imponible"), money(totals.subtotal)],
        [tr("IVA (21%)"), money(totals.vat)],
        [
          { content: tr("Total factura"), styles: bold },
          { content: money(totals.total), styles: bold },
        ],
      ]
    : [
        [
          { content: tr("Total factura"), styles: bold },
          { content: money(totals.total), styles: bold },
        ],
      ];
  const lastY = () =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? startY;
  autoTable(doc, {
    startY: lastY() + 6,
    margin: { left: right - 80, right: 16 },
    body: rows,
    theme: "plain",
    styles: { font: "helvetica", fontSize: 10, textColor: INK, cellPadding: 1.8 },
    columnStyles: { 0: { halign: "right" }, 1: { halign: "right", cellWidth: 36 } },
    pageBreak: "avoid",
  });

  let y = lastY() + 12;
  if (y > doc.internal.pageSize.getHeight() - 40) {
    doc.addPage();
    y = 24;
  }
  doc
    .setDrawColor(...GOLD)
    .setLineWidth(0.3)
    .line(left, y, right, y);
  doc
    .setFontSize(8.5)
    .setTextColor(...GREY)
    .text(tr("FORMA DE PAGO"), left, y + 7);
  doc
    .setFontSize(10)
    .setTextColor(...INK)
    .text(
      s.iban
        ? tr("Transferencia bancaria · IBAN {0}", { 0: s.iban })
        : tr("Transferencia bancaria"),
      left,
      y + 13,
    );
  if (!o.withVat)
    doc
      .setFontSize(8.5)
      .setTextColor(...GREY)
      .text(tr("Importes sin IVA."), right, y + 7, { align: "right" });
  if (o.notes) {
    doc
      .setFontSize(8.5)
      .setTextColor(...GREY)
      .text(tr("NOTAS"), left, y + 22);
    doc
      .setFontSize(9.5)
      .setTextColor(...INK)
      .text(doc.splitTextToSize(o.notes, right - left), left, y + 28);
  }

  saveBlob(
    doc.output("blob"),
    `Factura-${o.number ?? "borrador"}-${pdfSlug(o.weddingName) || "Momento280"}.pdf`,
  );
}
