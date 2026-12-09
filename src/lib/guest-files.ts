import { parseGuestLine, type GuestDraft } from "@/lib/rules";

/** What an uploaded guest list turned into: a sheet whose columns still need mapping, or guests already read. */
export type ParsedGuestFile = { kind: "sheet"; headers: string[]; rows: string[][] } | { kind: "list"; guests: GuestDraft[] };

const cell = (v: unknown) => (v == null ? "" : String(v).trim());

function sheetFrom(matrix: unknown[][]): ParsedGuestFile {
  const rows = matrix.map((r) => r.map(cell)).filter((r) => r.some(Boolean));
  const [headers = [], ...rest] = rows;
  return { kind: "sheet", headers, rows: rest };
}

export function linesToGuests(lines: string[]): GuestDraft[] {
  return lines.map(parseGuestLine).filter((g): g is GuestDraft => g !== null);
}

async function readSpreadsheet(file: File, isCsv: boolean): Promise<ParsedGuestFile> {
  const XLSX = await import("xlsx");
  const wb = isCsv ? XLSX.read(await file.text(), { type: "string" }) : XLSX.read(await file.arrayBuffer(), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0] ?? ""];
  if (!ws) return { kind: "sheet", headers: [], rows: [] };
  return sheetFrom(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: "" }));
}

async function readWord(file: File): Promise<ParsedGuestFile> {
  const mod = await import("mammoth");
  const mammoth = "default" in mod && mod.default ? mod.default : mod;
  const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const doc = new DOMParser().parseFromString(value, "text/html");
  const table = doc.querySelector("table");
  if (table) {
    return sheetFrom(Array.from(table.querySelectorAll("tr")).map((tr) => Array.from(tr.querySelectorAll("td,th")).map((td) => td.textContent ?? "")));
  }
  return { kind: "list", guests: linesToGuests(Array.from(doc.querySelectorAll("p,li")).map((e) => e.textContent ?? "")) };
}

export type GuestFileKind = "sheet" | "word" | "image" | null;

export function guestFileKind(file: File): GuestFileKind {
  const name = file.name.toLowerCase();
  if (/\.(xlsx|xls|csv)$/.test(name)) return "sheet";
  if (/\.docx$/.test(name)) return "word";
  if (/\.(jpe?g|png|webp|heic)$/.test(name) || file.type.startsWith("image/")) return "image";
  return null;
}

export async function readGuestFile(file: File): Promise<ParsedGuestFile> {
  return guestFileKind(file) === "word" ? readWord(file) : readSpreadsheet(file, file.name.toLowerCase().endsWith(".csv"));
}

/** Shrinks a photo so it can be sent for reading. */
export async function imageToDataUrl(file: File, max = 1800): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export async function buildSheetBlob(rows: string[][], format: "xlsx" | "csv", sheetName = "Invitados"): Promise<Blob> {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet(rows);
  if (format === "csv") {
    return new Blob(["\uFEFF", XLSX.utils.sheet_to_csv(ws, { FS: ";" })], { type: "text/csv;charset=utf-8" });
  }
  ws["!cols"] = [{ wch: 30 }, { wch: 18 }, { wch: 18 }, { wch: 28 }, { wch: 36 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const data = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new Blob([data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export const GUEST_TEMPLATE_ROWS = [
  ["Nombre completo", "Mesa", "Menú (Normal/Vegetariano/Vegano/Celíaco/Otro)", "Alergias", "Notas"],
  ["Ana Ruiz Martí", "Mesa 1", "Normal", "", "Madrina"],
  ["Pau Soler Vidal", "Mesa 1", "Vegetariano", "Frutos secos", ""],
  ["Carla Gómez Pons", "Mesa 2", "Celíaco", "Gluten", "Silla de ruedas"],
];

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
