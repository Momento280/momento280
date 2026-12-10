import { imageToDataUrl, readSheetMatrices } from "@/lib/guest-files";
import { readBudgetMatrix, type BudgetDraft } from "@/lib/rules";

export type BudgetFileKind = "sheet" | "pdf" | "image" | null;
export const BUDGET_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv,application/pdf,image/jpeg,image/png";

export function budgetFileKind(file: File): BudgetFileKind {
  const name = file.name.toLowerCase();
  if (/\.(xlsx|xls|csv)$/.test(name)) return "sheet";
  if (/\.pdf$/.test(name) || file.type === "application/pdf") return "pdf";
  if (/\.(jpe?g|png)$/.test(name) || file.type === "image/jpeg" || file.type === "image/png") return "image";
  return null;
}

/** Budget lines of a spreadsheet: the first sheet that has any. */
export async function readBudgetSheet(file: File): Promise<BudgetDraft[]> {
  for (const matrix of await readSheetMatrices(file)) {
    const lines = readBudgetMatrix(matrix);
    if (lines.length > 0) return lines;
  }
  return [];
}

const MAX_PAGES = 8;
const MAX_SCANNED_PAGES = 3;

/** What a PDF holds, ready to be read: its text line by line, or pictures of its first pages when it is a scan. */
export async function readBudgetPdf(file: File): Promise<{ text: string; images: string[] }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const loading = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const doc = await loading.promise;
  try {
    const lines: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      // Words that share a height on the page form one row; a wide gap between two of them is a column break.
      const rows = new Map<number, { x: number; end: number; text: string }[]>();
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        const x = Number(item.transform[4] ?? 0);
        const y = Math.round(Number(item.transform[5] ?? 0) / 3);
        const row = rows.get(y) ?? [];
        row.push({ x, end: x + item.width, text: item.str.trim() });
        rows.set(y, row);
      }
      for (const [, row] of [...rows].sort((a, b) => b[0] - a[0])) {
        row.sort((a, b) => a.x - b.x);
        lines.push(row.map((w, i) => (i === 0 ? "" : w.x - (row[i - 1]?.end ?? w.x) > 12 ? " | " : " ") + w.text).join(""));
      }
    }
    const text = lines.join("\n").slice(0, 40_000);
    if ((text.match(/\p{L}/gu) ?? []).length >= 40) return { text, images: [] };
    const images: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, MAX_SCANNED_PAGES); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2.5, 1700 / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      images.push(canvas.toDataURL("image/jpeg", 0.85));
    }
    return { text: "", images };
  } finally {
    void loading.destroy();
  }
}

export async function readBudgetImage(file: File): Promise<{ text: string; images: string[] }> {
  return { text: "", images: [await imageToDataUrl(file)] };
}
