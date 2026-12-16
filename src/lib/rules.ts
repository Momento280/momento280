import { format, parseISO } from "date-fns";
import { enGB, es } from "date-fns/locale";
import { getLang, tr } from "@/lib/i18n";

export const dateLocale = () => (getLang() === "en" ? enGB : es);

const DAY_MS = 86_400_000;

/** A lead card shows a red badge when it has gone more than this many days without activity. */
export const STALE_AFTER_DAYS = 3;

export function daysSince(iso: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS));
}

export function daysWithoutActivity(
  lead: { last_contact_at: string | null; created_at: string },
  now: Date = new Date(),
): number {
  return daysSince(lead.last_contact_at ?? lead.created_at, now);
}

export function isStaleLead(
  lead: { status: string; last_contact_at: string | null; created_at: string },
  now: Date = new Date(),
): boolean {
  if (lead.status === "aceptado" || lead.status === "descartado") return false;
  return daysWithoutActivity(lead, now) > STALE_AFTER_DAYS;
}

type BudgetLine = { quantity: number; unit_price: number; rejected?: boolean | null };

/** What a budget line costs, whether or not the client has struck it out. */
export function lineTotal(i: { quantity: number; unit_price: number }): number {
  return Math.round(i.quantity * i.unit_price * 100) / 100;
}

/** Total of a budget. Lines the client struck out ("descartadas") do not count. */
export function budgetTotal(items: BudgetLine[]): number {
  const cents = items.reduce(
    (sum, i) => (i.rejected ? sum : sum + Math.round(i.quantity * i.unit_price * 100)),
    0,
  );
  return cents / 100;
}

/** Replaces the [nombre] and [fecha_boda] variables of an email template. */
export function renderTemplate(
  text: string,
  vars: { nombre: string; fecha_boda: string | null },
): string {
  return text
    .replaceAll("[nombre]", vars.nombre)
    .replaceAll("[fecha_boda]", vars.fecha_boda ? formatDate(vars.fecha_boda) : "vuestra boda");
}

/** Days from today (local) until a YYYY-MM-DD date; negative when past. */
export function daysUntil(dateStr: string, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = parseISO(dateStr).getTime();
  return Math.round((target - today) / DAY_MS);
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return tr("Sin fecha");
  return format(parseISO(dateStr), getLang() === "en" ? "d MMMM yyyy" : "d 'de' MMMM 'de' yyyy", {
    locale: dateLocale(),
  });
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return tr("Sin fecha");
  return format(parseISO(dateStr), "d MMM yyyy", { locale: dateLocale() });
}

export function formatDateTime(iso: string): string {
  return format(new Date(iso), "d MMM yyyy · HH:mm", { locale: dateLocale() });
}

export function formatEUR(n: number): string {
  return new Intl.NumberFormat(getLang() === "en" ? "en-GB" : "es-ES", {
    style: "currency",
    currency: "EUR",
  }).format(n);
}

export type LeadEmailKey = "primer_contacto" | "recordatorio" | "presupuesto_enviado";

/** Days without activity after which an open lead gets each automatic email. */
export const FIRST_EMAIL_AFTER_DAYS = 3;
export const REMINDER_EMAIL_AFTER_DAYS = 7;

/**
 * Which automatic follow-up email an open lead is due today, if any.
 * Each email goes out at most once per lead, and never two on the same day.
 */
export function followupEmailDue(
  lead: {
    status: string;
    email: string | null;
    last_contact_at: string | null;
    created_at: string;
  },
  alreadySent: string[],
  now: Date = new Date(),
): "primer_contacto" | "recordatorio" | null {
  if (!lead.email || lead.status === "aceptado" || lead.status === "descartado") return null;
  const days = daysWithoutActivity(lead, now);
  if (days >= REMINDER_EMAIL_AFTER_DAYS)
    return alreadySent.includes("recordatorio") ? null : "recordatorio";
  if (days >= FIRST_EMAIL_AFTER_DAYS)
    return alreadySent.includes("primer_contacto") ? null : "primer_contacto";
  return null;
}

/** Hour of the day (0-23) in Spain for a given instant. */
export function madridHour(now: Date = new Date()): number {
  const text = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return Number(text);
}

/** Momento280's starting hourly rate in €; the one in use is saved in the cost settings. */
export const HOUR_RATE = 60;

type CostLike = {
  quantity: number;
  unit_price: number;
  work_hours?: number | null;
  hour_rate?: number | null;
};

/** What the estimated work hours of a cost add to it. */
export function workHoursCost(hours: number, rate: number): number {
  return Math.round(hours * rate * 100) / 100;
}

/** A cost is what is bought (quantity × unit price) plus its estimated work hours at the hourly rate. */
export function itemCostTotal(costs: CostLike[]): number {
  const cents = costs.reduce(
    (sum, c) =>
      sum +
      Math.round(c.quantity * c.unit_price * 100) +
      Math.round((c.work_hours ?? 0) * (c.hour_rate ?? 0) * 100),
    0,
  );
  return cents / 100;
}

/** Work hours suggested for a piece type, from the studio's settings; 0 when the type has none. */
export function defaultWorkHours(category: string | null | undefined, defaults: unknown): number {
  if (!defaults || typeof defaults !== "object") return 0;
  const hours = Number((defaults as Record<string, unknown>)[category || "otros"]);
  return Number.isFinite(hours) && hours > 0 ? hours : 0;
}

/** A whole quantity of 1 or more typed into a budget line, or null when it is not one. */
export function lineQuantity(text: string): number | null {
  const n = Number(text.trim());
  return Number.isInteger(n) && n >= 1 && n <= 100000 ? n : null;
}

export function marginEur(pvp: number, cost: number): number {
  return pvp - cost;
}

export function marginPct(pvp: number, cost: number): number {
  if (pvp === 0) return 0;
  return ((pvp - cost) / pvp) * 100;
}

/** Green above 30 %, yellow from 20 % to 30 %, red below 20 %. */
export function marginTone(pct: number): "green" | "yellow" | "red" {
  if (pct > 30) return "green";
  if (pct >= 20) return "yellow";
  return "red";
}

export function formatPct(pct: number): string {
  return getLang() === "en" ? `${pct.toFixed(1)}%` : `${pct.toFixed(1).replace(".", ",")} %`;
}

export type Margin = { pvp: number; cost: number; margin: number; pct: number };

export function marginOf(pvp: number, cost: number): Margin {
  return { pvp, cost, margin: marginEur(pvp, cost), pct: marginPct(pvp, cost) };
}

type MarginItem = { id: string; quantity: number; unit_price: number; rejected?: boolean | null };
type MarginCost = CostLike & { budget_item_id: string };

/**
 * Margin of each group of budget lines (a wedding, a product type…).
 * A group with no costs recorded is left out: its margin is unknown, not 100 %.
 * Lines the client struck out are left out with their costs: they will not be produced.
 */
export function marginsByGroup<T extends MarginItem>(
  items: T[],
  costs: MarginCost[],
  groupOf: (item: T) => string,
  opts: { onlyItemsWithCosts?: boolean } = {},
): Map<string, Margin> {
  const costsByItem = new Map<string, MarginCost[]>();
  for (const c of costs)
    costsByItem.set(c.budget_item_id, [...(costsByItem.get(c.budget_item_id) ?? []), c]);
  const groups = new Map<string, { items: T[]; costs: MarginCost[] }>();
  for (const item of items) {
    if (item.rejected) continue;
    const itemCosts = costsByItem.get(item.id) ?? [];
    if (opts.onlyItemsWithCosts && itemCosts.length === 0) continue;
    const key = groupOf(item);
    const g = groups.get(key) ?? { items: [], costs: [] };
    g.items.push(item);
    g.costs.push(...itemCosts);
    groups.set(key, g);
  }
  const result = new Map<string, Margin>();
  for (const [key, g] of groups) {
    if (g.costs.length === 0) continue;
    result.set(key, marginOf(budgetTotal(g.items), itemCostTotal(g.costs)));
  }
  return result;
}

/** Planners and couples can no longer change the seating this many days (or fewer) before the wedding. */
export const SEATING_LOCK_DAYS = 5;

export function seatingLocked(weddingDate: string, now: Date = new Date()): boolean {
  return daysUntil(weddingDate, now) <= SEATING_LOCK_DAYS;
}

/** The team can always edit the seating; planners and couples only until the lock. */
export function canEditSeating(
  role: "admin" | "planner" | "cliente",
  weddingDate: string,
  now: Date = new Date(),
): boolean {
  return role === "admin" || !seatingLocked(weddingDate, now);
}

export type GuestField = "full_name" | "table" | "menu" | "allergies" | "notes";
export type GuestDraft = Record<GuestField, string>;
export const GUEST_FIELDS: { value: GuestField; label: string }[] = [
  {
    value: "full_name",
    get label() {
      return tr("Nombre completo");
    },
  },
  {
    value: "table",
    get label() {
      return tr("Mesa");
    },
  },
  {
    value: "menu",
    get label() {
      return tr("Menú");
    },
  },
  {
    value: "allergies",
    get label() {
      return tr("Alergias");
    },
  },
  {
    value: "notes",
    get label() {
      return tr("Notas");
    },
  },
];

const FIELD_WORDS: Record<GuestField, string[]> = {
  full_name: ["nombre", "invitad", "name", "guest", "nom", "apellido", "asistente", "comensal"],
  table: ["mesa", "tabla", "table", "grupo", "taula"],
  menu: ["menu", "dieta", "plato"],
  allergies: ["alergi", "alergen", "intoleranc", "allerg"],
  notes: ["nota", "observaci", "comentario", "notes", "comment"],
};
const NAME_HEADER = /\b(nombres?|invitad[oa]s?|names?|guests?|noms?|asistentes?|comensal(es)?)\b/;
const SURNAME_HEADER = /\b(apellidos?|surnames?|last ?names?|cognoms?)\b/;
/** The most specific headers are matched first, so "Nombre de la mesa" is a table and not a name. */
const GUESS_ORDER: GuestField[] = ["table", "menu", "allergies", "notes", "full_name"];

/** Lower-case text without accents, for comparing what people type. */
export function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Which column of an imported file holds each guest field, guessed from the header row. */
export function guessGuestColumns(headers: string[]): Partial<Record<GuestField, number>> {
  const out: Partial<Record<GuestField, number>> = {};
  const used = new Set<number>();
  const cells = headers.map(plain);
  for (const field of GUESS_ORDER) {
    const free = (idx: number) => !used.has(idx);
    let i = -1;
    if (field === "full_name")
      i = cells.findIndex((h, idx) => free(idx) && NAME_HEADER.test(h) && !SURNAME_HEADER.test(h));
    if (i < 0)
      i = cells.findIndex((h, idx) => free(idx) && FIELD_WORDS[field].some((w) => h.includes(w)));
    if (i >= 0) {
      out[field] = i;
      used.add(i);
    }
  }
  return out;
}

/** "3" and "mesa 3" both become "Mesa 3"; any other name is kept as written. */
export function normalizeTableName(raw: string): string {
  const text = raw.trim().replace(/\s+/g, " ");
  const n = /^(?:mesa\s*)?(\d+)$/i.exec(text);
  return n ? `Mesa ${Number(n[1])}` : text;
}

/** One line of a document without bullets, numbering, tick boxes, dot leaders or stray scanning marks. */
export function tidyLine(line: string): string {
  return line
    .replace(/[\u200b\ufeff]/g, "")
    .replace(/[☐☑✓✔□■▪●◦_]+/g, " ")
    .replace(/\[\s?[xX]?\s?\]/g, " ")
    .replace(/\.{3,}|…+/g, " ")
    .replace(/^[\s|:;,.·•*~'"`^-]*(?:\d{1,3}\s?[.)\]:-]\s+)?[\s|·•*~-]*/, "")
    .replace(/[\s|:;,·•*~'"`^-]+$/, "")
    .replace(/[ \u00a0]{2,}/g, " ")
    .trim();
}

const isHeaderCell = (text: string) => {
  const p = plain(text);
  return (
    p.length > 0 &&
    p.length <= 45 &&
    !/\d/.test(p) &&
    GUESS_ORDER.some((f) => FIELD_WORDS[f].some((w) => p.includes(w))) &&
    !MENU_WORDS.test(p)
  );
};

const MENU_WORDS = /^(normal|vegetarian|vegan|celiac|sin gluten|infantil|kosher|halal)/;

/** Reads one free-text line such as "Ana Ruiz - Mesa 3 - Menú vegetariano - Alergia: gluten". */
export function parseGuestLine(line: string): GuestDraft | null {
  const parts = tidyLine(line)
    .split(/\s+[-–—]\s+|[|;\t,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const [name, ...rest] = parts;
  if (!name || plain(name).length < 2) return null;
  // A heading such as "Lista de invitados" is not a guest.
  if (rest.length === 0 && /\b(lista|listado|invitados)\b/.test(plain(name))) return null;
  // Neither is a row of column titles ("Nombre, Mesa, Menú").
  if (parts.every((part) => isHeaderCell(part))) return null;
  const guest: GuestDraft = { full_name: name, table: "", menu: "", allergies: "", notes: "" };
  const add = (key: "allergies" | "notes", text: string) => {
    guest[key] = guest[key] ? `${guest[key]}, ${text}` : text;
  };
  for (const part of rest) {
    const p = plain(part);
    if (/^mesa\b/.test(p) || /^\d+$/.test(p)) guest.table = normalizeTableName(part);
    else if (/^menu\b/.test(p)) guest.menu = part.replace(/^men[uú]\s*:?\s*/i, "");
    else if (/^(alergi|intoleran)/.test(p))
      add("allergies", part.replace(/^\S+(\s+(a|al|a la|a los))?\s*:?\s*/i, ""));
    else if (MENU_WORDS.test(p)) guest.menu = part;
    else add("notes", part);
  }
  return guest;
}

/** The menu of the wedding that a typed text refers to, or the text itself when it is a new menu. */
export function matchMenuName(text: string, menuNames: string[]): string {
  const p = plain(text).replace(/^menu\s*/, "");
  if (!p) return "";
  const found =
    menuNames.find((m) => plain(m) === p) ??
    menuNames.find((m) => p.startsWith(plain(m).slice(0, 5)) && plain(m).length >= 5);
  if (found) return found;
  const clean = text.trim().replace(/^men[uú]\s*/i, "");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Splits typed allergies into the listed allergens they name and the rest ("Otros"). */
export function splitAllergies(
  text: string,
  allergenNames: string[],
): { names: string[]; other: string } {
  const names: string[] = [];
  const other: string[] = [];
  for (const piece of text
    .split(/[,;/+]|\s+y\s+/)
    .map((p) => p.trim())
    .filter(Boolean)) {
    const p = plain(piece);
    const found = allergenNames.find(
      (a) => plain(a) === p || plain(a) === `${p}s` || `${plain(a)}s` === p,
    );
    if (found) {
      if (!names.includes(found)) names.push(found);
    } else if (!/^(no|ninguna|ninguno|-|—)$/.test(p)) other.push(piece);
  }
  return { names, other: other.join(", ") };
}

export function menuSummary(
  guests: { menu_id: string | null }[],
  menus: { id: string; name: string }[],
): { name: string; count: number; pct: number }[] {
  const total = guests.length;
  const rows = menus.map((m) => ({
    name: m.name,
    count: guests.filter((g) => g.menu_id === m.id).length,
  }));
  const known = new Set(menus.map((m) => m.id));
  rows.push({
    name: tr("Sin menú"),
    count: guests.filter((g) => !g.menu_id || !known.has(g.menu_id)).length,
  });
  return rows
    .filter((r) => r.count > 0)
    .map((r) => ({ ...r, pct: Math.round((r.count / total) * 100) }));
}

export function allergenSummary(
  guests: { allergen_ids: string[] }[],
  allergens: { id: string; name: string }[],
): { name: string; count: number }[] {
  return allergens
    .map((a) => ({
      name: a.name,
      count: guests.filter((g) => g.allergen_ids.includes(a.id)).length,
    }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
}

export const guestExportHeader = () => [
  tr("Nombre completo"),
  tr("Mesa asignada"),
  tr("Menú"),
  tr("Alergias"),
  tr("Notas"),
];
export type ExportGuest = {
  full_name: string;
  table: string | null;
  menu: string;
  allergies: string;
  notes: string;
};

/** Rows of the exported guest list: A-Z, or grouped by table with a heading row per table. */
export function guestExportRows(
  guests: ExportGuest[],
  mode: "mesas" | "alfabetico",
  tableOrder: string[],
): string[][] {
  const byName = (a: ExportGuest, b: ExportGuest) => a.full_name.localeCompare(b.full_name, "es");
  const row = (g: ExportGuest) => [
    g.full_name,
    g.table ?? tr("Sin mesa"),
    g.menu,
    g.allergies,
    g.notes,
  ];
  if (mode === "alfabetico") return [guestExportHeader(), ...[...guests].sort(byName).map(row)];
  const rows: string[][] = [guestExportHeader()];
  for (const table of [...tableOrder, null]) {
    const list = guests
      .filter((g) =>
        table === null ? !g.table || !tableOrder.includes(g.table) : g.table === table,
      )
      .sort(byName);
    if (list.length === 0) continue;
    rows.push([`${table ?? tr("Sin mesa")} (${list.length})`, "", "", "", ""], ...list.map(row));
  }
  return rows;
}

/** Calendar date (YYYY-MM-DD) in Spain for a given instant. */
export function madridDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** An appointment gets its reminder on the day before it, Spanish time. */
export function appointmentReminderDue(startAt: string, now: Date = new Date()): boolean {
  return madridDate(new Date(startAt)) === madridDate(new Date(now.getTime() + DAY_MS));
}

/** Modifications each design piece includes in its price; later ones carry an extra charge. */
export const INCLUDED_MODIFICATIONS = 2;

type ModificationLike = { id: string; status: string; created_at: string };
/** Requests the team rejected do not use up an included modification. */
const countedModifications = (mods: ModificationLike[]) =>
  mods
    .filter((m) => m.status !== "rejected")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

export function modificationUsage(mods: ModificationLike[]): {
  used: number;
  extra: number;
  nextIsExtra: boolean;
  label: string;
} {
  const used = countedModifications(mods).length;
  const extra = Math.max(0, used - INCLUDED_MODIFICATIONS);
  const label =
    tr("{used}/{total} modificaciones usadas", {
      used: Math.min(used, INCLUDED_MODIFICATIONS),
      total: INCLUDED_MODIFICATIONS,
    }) + (extra > 0 ? ` · ${extra} ${extra === 1 ? tr("adicional") : tr("adicionales")}` : "");
  return { used, extra, nextIsExtra: used >= INCLUDED_MODIFICATIONS, label };
}

/** The requests beyond the included ones, oldest first. */
export function extraModificationIds(mods: ModificationLike[]): Set<string> {
  return new Set(
    countedModifications(mods)
      .slice(INCLUDED_MODIFICATIONS)
      .map((m) => m.id),
  );
}

/** Image formats a browser can show; TIFF, PSD and the like are images it cannot. */
const SHOWN_IMAGES = ["png", "jpg", "jpeg", "webp", "gif", "avif"];

/** How a design file is stored and shown: images and PDFs preview, any other file only downloads. */
export function designFileType(name: string, mime: string): "image" | "pdf" | "ai" | "file" {
  const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (ext === "ai") return "ai";
  if (SHOWN_IMAGES.includes(ext) || (!ext && /^image\/(png|jpeg|webp|gif|avif)$/.test(mime)))
    return "image";
  return "file";
}

/** Wedding tab a notification of a given type should open. */
export function notificationTab(type: string): string {
  if (type.startsWith("budget") || type.startsWith("invoice")) return "presupuesto";
  if (type.startsWith("design")) return "disenos";
  if (type.startsWith("seating") || type === "guests_imported") return "seating";
  if (type === "deadline" || type === "logistics_updated") return "timeline";
  return "resumen";
}

/** Deleting a wedding needs its name typed back; spaces around and upper/lower case are forgiven. */
export function deletionConfirmed(typed: string, name: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
  return norm(name) !== "" && norm(typed) === norm(name);
}

/** A stored day (YYYY-MM-DD) as that same day in the viewer's calendar, whatever their timezone. */
export function localDay(date: string): Date {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/* ---------- Reading guest lists ---------- */

export type GuestSheet = {
  headers: string[];
  rows: string[][];
  mapping: Partial<Record<GuestField, number>>;
};
/** A guest list as read from a file: a sheet whose columns can still be remapped, or guests already read. */
export type GuestRead = ({ kind: "sheet" } & GuestSheet) | { kind: "list"; guests: GuestDraft[] };

const TABLE_LABEL = /^(?:mesa|table|taula)\s*(?:n[ºo°.]?\s*)?[\wáéíóúüñç]+/i;
const ALLERGY_HINT =
  /alergi|intoleran|gluten|lactosa|frutos secos|marisco|huevo|pescado|celiac|sin alergias/;
const blankGuest = (full_name: string, table = ""): GuestDraft => ({
  full_name,
  table,
  menu: "",
  allergies: "",
  notes: "",
});
const letters = (text: string) => (text.match(/\p{L}/gu) ?? []).length;

/** "Mesa 3", "MESA 3 (8 pax):" or "Sin mesa" on its own: the heading of a group of guests. Returns the table name, "" for no table, or null. */
export function tableHeading(text: string): string | null {
  const t = tidyLine(text)
    .replace(/\s*[([]\s*\d+[^)\]]*[)\]]\s*$/, "")
    .replace(/\s*[-–—:]\s*\d+\s*(pax|personas|invitados|comensales)?\s*$/i, "")
    .replace(/\s*:$/, "")
    .trim();
  if (/^sin mesa$/i.test(t)) return "";
  if (!TABLE_LABEL.test(t) || t.split(/\s+/).length > 4 || /[,;|\t]/.test(t)) return null;
  return normalizeTableName(
    t.replace(/^(table|taula)\b/i, "Mesa").replace(/^mesa\s*n[ºo°.]\s*/i, "Mesa "),
  );
}

function tidyMatrix(matrix: string[][]): string[][] {
  return matrix
    .map((row) =>
      row.map((c) =>
        String(c ?? "")
          .replace(/[\u200b\ufeff]/g, "")
          .replace(/\s+/g, " ")
          .trim(),
      ),
    )
    .filter((row) => row.some((c) => /[\p{L}\p{N}]/u.test(c)));
}

function headerRowIndex(rows: string[][], width: number): number {
  const filled = (row: string[]) => row.filter(Boolean);
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const row = rows[i] ?? [];
    const named = row.some(
      (c) =>
        c.length <= 30 &&
        !/\d/.test(c) &&
        (NAME_HEADER.test(plain(c)) || SURNAME_HEADER.test(plain(c))),
    );
    if (named && (filled(row).length >= 2 || width === 1)) return i;
  }
  // Without a "Nombre" title, a first row made of column titles still counts ("Mesa | Menú | Notas").
  for (let i = 0; i < Math.min(rows.length, 2); i++) {
    const cells = filled(rows[i] ?? []);
    if (
      cells.length >= 2 &&
      cells.filter(isHeaderCell).length >= 2 &&
      !cells.some((c) => tableHeading(c) !== null)
    )
      return i;
    if (cells.length > 1) break;
  }
  return -1;
}

/** Guesses what each column holds from its values, for sheets without a header row. */
function guessColumnsByContent(
  rows: string[][],
  width: number,
): Partial<Record<GuestField, number>> {
  const out: Partial<Record<GuestField, number>> = {};
  const used = new Set<number>();
  const column = (i: number) => rows.map((r) => r[i] ?? "").filter(Boolean);
  const share = (values: string[], test: (v: string) => boolean) =>
    values.length === 0 ? 0 : values.filter(test).length / values.length;
  const pick = (field: GuestField, test: (v: string) => boolean, min: number, minFilled = 0) => {
    for (let i = 0; i < width; i++) {
      const values = column(i);
      if (used.has(i) || values.length === 0 || values.length < rows.length * minFilled) continue;
      if (share(values, test) >= min) {
        out[field] = i;
        used.add(i);
        return;
      }
    }
  };
  pick("table", (v) => /^\d{1,3}$/.test(v) || tableHeading(v) !== null, 0.6);
  pick("menu", (v) => MENU_WORDS.test(plain(v)) || /^menu\b/.test(plain(v)), 0.6);
  pick("allergies", (v) => ALLERGY_HINT.test(plain(v)), 0.5);
  pick("full_name", (v) => letters(v) >= 2 && !/\d/.test(v), 0.6, 0.5);
  pick("notes", (v) => letters(v) >= 2, 0.5);
  return out;
}

/**
 * Turns the cells of a spreadsheet or of a table in a document into a guest sheet.
 * Copes with titles above the header, no header at all, name and surname in two columns,
 * "Mesa 3" rows heading each group, and one column per table.
 */
export function readGuestMatrix(matrix: string[][]): GuestRead {
  let rows = tidyMatrix(matrix);
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  if (rows.length === 0) return { kind: "sheet", headers: [], rows: [], mapping: {} };

  // One column per table: a row of "Mesa 1 | Mesa 2 | Mesa 3" with the names underneath.
  const tablesRow = rows
    .slice(0, 10)
    .findIndex(
      (r) =>
        r.filter(Boolean).length >= 2 && r.filter(Boolean).every((c) => tableHeading(c) !== null),
    );
  if (tablesRow >= 0) {
    const names = rows[tablesRow] ?? [];
    const guests: GuestDraft[] = [];
    names.forEach((label, col) => {
      const table = tableHeading(label);
      if (table === null) return;
      for (const row of rows.slice(tablesRow + 1)) {
        const name = tidyLine(row[col] ?? "");
        if (letters(name) >= 2 && tableHeading(name) === null) guests.push(blankGuest(name, table));
      }
    });
    return { kind: "list", guests };
  }

  const headerAt = headerRowIndex(rows, width);
  let headers: string[];
  let mapping: Partial<Record<GuestField, number>>;
  if (headerAt >= 0) {
    const header = rows[headerAt] ?? [];
    headers = Array.from({ length: width }, (_, i) => header[i] ?? "");
    const same = (row: string[]) =>
      row.length === header.length && row.every((c, i) => plain(c) === plain(header[i] ?? ""));
    rows = rows.slice(headerAt + 1).filter((r) => !same(r));
    mapping = guessGuestColumns(headers);
    // "Nombre" and "Apellidos" in two columns become one full name.
    const surname = headers.findIndex(
      (h, i) => SURNAME_HEADER.test(plain(h)) && i !== mapping.full_name,
    );
    const nameCol = mapping.full_name;
    if (surname >= 0 && nameCol !== undefined) {
      rows = rows.map((r) =>
        r.map((c, i) => (i === nameCol ? `${c} ${r[surname] ?? ""}`.trim() : c)),
      );
    }
  } else {
    // A lone title above the data ("Lista de invitados") is not a guest.
    if (
      width > 1 &&
      rows.length > 1 &&
      (rows[0] ?? []).filter(Boolean).length === 1 &&
      /\b(lista|listado|invitados|boda)\b/.test(plain((rows[0] ?? []).join(" ")))
    )
      rows = rows.slice(1);
    headers = Array.from({ length: width }, (_, i) => `Columna ${i + 1}`);
    const isHeading = (r: string[]) =>
      r.filter(Boolean).length === 1 && tableHeading(r.find(Boolean) ?? "") !== null;
    mapping = guessColumnsByContent(
      rows.filter((r) => !isHeading(r) && (r.filter(Boolean).length > 1 || width === 1)),
      width,
    );
  }

  // Rows such as "Mesa 3 (8)" head a group: they name the table of the guests below them.
  const out: string[][] = [];
  let current: string | null = null;
  let grouped = false;
  for (const row of rows) {
    const cells = row.filter(Boolean);
    const heading = cells.length === 1 ? tableHeading(cells[0] ?? "") : null;
    if (heading !== null) {
      current = heading;
      grouped = true;
      continue;
    }
    out.push([...Array.from({ length: width }, (_, i) => row[i] ?? ""), current ?? ""]);
  }
  if (!grouped) return { kind: "sheet", headers, rows: out.map((r) => r.slice(0, width)), mapping };
  const tableCol = mapping.table;
  if (tableCol === undefined)
    return {
      kind: "sheet",
      headers: [...headers, "Mesa"],
      rows: out,
      mapping: { ...mapping, table: width },
    };
  return {
    kind: "sheet",
    headers,
    rows: out.map((r) =>
      r.map((c, i) => (i === tableCol && !c ? (r[width] ?? "") : c)).slice(0, width),
    ),
    mapping,
  };
}

/** Reads the lines of a document or of a scanned list: a delimited table, groups under "Mesa 3" headings, or one guest per line. */
export function readGuestLines(lines: string[]): GuestRead {
  const clean = lines
    .map((l) => l.replace(/\u00a0/g, " ").trimEnd())
    .filter((l) => /[\p{L}\p{N}]/u.test(l));
  // A header line with separators means the whole text is a table written as text.
  const headerAt = clean
    .slice(0, 6)
    .findIndex(
      (l) => /[\t;|,]/.test(l) && l.split(/[\t;|,]/).filter((c) => isHeaderCell(c)).length >= 2,
    );
  if (headerAt >= 0) {
    const header = clean[headerAt] ?? "";
    const sep = ["\t", ";", "|", ","].find((s) => header.includes(s)) ?? ",";
    return readGuestMatrix(clean.slice(headerAt).map((l) => l.split(sep)));
  }
  const guests: GuestDraft[] = [];
  let current = "";
  for (const line of clean) {
    const heading = tableHeading(line);
    if (heading !== null) {
      current = heading;
      continue;
    }
    // "Mesa 2: Ana Ruiz, Pau Soler, Carla Gómez"
    const inline = /^\s*((?:mesa|table|taula)\s*\S+)\s*[:–—]\s*(.+)$/i.exec(tidyLine(line));
    const inlineTable = inline ? tableHeading(inline[1] ?? "") : null;
    if (inline && inlineTable !== null) {
      for (const name of (inline[2] ?? "").split(/[,;|]|\s+y\s+/).map(tidyLine))
        if (letters(name) >= 2) guests.push(blankGuest(name, inlineTable));
      continue;
    }
    const guest = parseGuestLine(line);
    if (guest && letters(guest.full_name) >= 2)
      guests.push(guest.table || !current ? guest : { ...guest, table: current });
  }
  return { kind: "list", guests };
}

/** Tidies guests read from a photo: scanning marks out, headings and column titles dropped, lines the reader left whole split into their parts. */
export function cleanGuestDrafts(list: GuestDraft[]): GuestDraft[] {
  const out: GuestDraft[] = [];
  let current = "";
  for (const raw of list) {
    const g: GuestDraft = {
      full_name: tidyLine(raw.full_name),
      table: tidyLine(raw.table),
      menu: tidyLine(raw.menu),
      allergies: tidyLine(raw.allergies),
      notes: tidyLine(raw.notes),
    };
    const alone = !g.table && !g.menu && !g.allergies && !g.notes;
    const heading = alone ? tableHeading(g.full_name) : null;
    if (heading !== null) {
      current = heading;
      continue;
    }
    if (letters(g.full_name) < 2 || isHeaderCell(g.full_name)) continue;
    const parsed = alone ? parseGuestLine(g.full_name) : g;
    if (!parsed) continue;
    out.push(parsed.table || !current ? parsed : { ...parsed, table: current });
  }
  return out;
}

/** Whether a row of the import preview deserves a second look: an odd name, or no table or menu when the rest of the file has them. */
export function guestRowDoubt(g: GuestDraft, file: { tables: boolean; menus: boolean }): boolean {
  const name = g.full_name.trim();
  if (letters(name) < 3 || /\d/.test(name) || name.length > 60) return true;
  return (file.tables && !g.table.trim()) || (file.menus && !g.menu.trim());
}

/* ---------- Budget: VAT and importing external budgets ---------- */

export const VAT_RATE = 0.21;

/** Subtotal, VAT and total of a budget. With VAT off, the total is the subtotal. */
export function vatBreakdown(
  subtotal: number,
  included: boolean,
): { subtotal: number; vat: number; total: number } {
  return vatAt(subtotal, included ? VAT_RATE * 100 : 0);
}

/** VAT percentages offered for a prospect's budget; any other is typed by hand. */
export const VAT_PERCENTAGES = [21, 10, 4, 0];
export const DEFAULT_VAT_PERCENTAGE = 21;

/** Subtotal, VAT and total of a budget at a VAT percentage (21 for 21 %). */
export function vatAt(
  subtotal: number,
  percentage: number,
): { subtotal: number; vat: number; total: number } {
  const vat = Math.round(subtotal * percentage) / 100;
  return { subtotal, vat, total: Math.round((subtotal + vat) * 100) / 100 };
}

/** A typed VAT percentage as a number between 0 and 100 with up to two decimals; null when it is not one. */
export function parseVatPercentage(text: string): number | null {
  const t = text.trim().replace("%", "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n <= 100 ? n : null;
}

/** "21" or "10,5": a VAT percentage as written in Spanish, without the sign. */
export const vatPercentText = (percentage: number, lang: "es" | "en" = "es") =>
  lang === "en" ? String(percentage) : String(percentage).replace(".", ",");

/** "IVA (21%)" / "VAT (21%)". */
export const vatLabel = (percentage: number) =>
  tr("IVA ({0}%)", { 0: vatPercentText(percentage, getLang()) });

/** "1.250,50 €", "1,250.50" or "12,5" as a number; null when the text is not an amount. */
export function parseAmount(text: string): number | null {
  let t = text.replace(/[€$\s\u00a0]|eur(os)?/gi, "").replace(/^[x×]/i, "");
  if (!/^-?[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
  const comma = t.lastIndexOf(",");
  const dot = t.lastIndexOf(".");
  if (comma >= 0 && dot >= 0)
    t = comma > dot ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (comma >= 0)
    t = /,\d{3}$/.test(t) && t.indexOf(",") !== comma ? t.replace(/,/g, "") : t.replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export type BudgetField = "concept" | "quantity" | "unit_price" | "total";
export type BudgetDraft = {
  concept: string;
  category: string;
  quantity: number;
  unit_price: number;
};

const BUDGET_WORDS: Record<BudgetField, string[]> = {
  quantity: ["cantidad", "cant", "uds", "unidades", "unid", "qty", "quantity", "ud"],
  unit_price: ["precio unit", "unitario", "p.u", "pvp", "precio", "unit price", "price", "tarifa"],
  total: ["total", "importe", "subtotal", "amount"],
  concept: [
    "concepto",
    "descripcion",
    "producto",
    "articulo",
    "servicio",
    "detalle",
    "item",
    "partida",
    "description",
  ],
};
const BUDGET_ORDER: BudgetField[] = ["quantity", "unit_price", "total", "concept"];
const SUMMARY_ROW =
  /^(sub\s?total|total|iva|i\.v\.a|base imponible|suma|importe total|a pagar|pendiente|pagado|anticipo|senal)\b/;

export function guessBudgetColumns(headers: string[]): Partial<Record<BudgetField, number>> {
  const out: Partial<Record<BudgetField, number>> = {};
  const used = new Set<number>();
  const cells = headers.map(plain);
  for (const field of BUDGET_ORDER) {
    const i = cells.findIndex(
      (h, idx) =>
        !used.has(idx) &&
        h.length <= 40 &&
        BUDGET_WORDS[field].some((w) => (w.length <= 3 ? h === w || h === `${w}.` : h.includes(w))),
    );
    if (i >= 0) {
      out[field] = i;
      used.add(i);
    }
  }
  return out;
}

const CATEGORY_WORDS: [string, string[]][] = [
  ["welcome", ["welcome", "bienvenida"]],
  ["meseros", ["mesero"]],
  ["seating_plan", ["seating", "distribucion", "mesas"]],
  ["minutas", ["minuta", "menu", "carta"]],
  ["senalizacion", ["senalizacion", "senaletica", "cartel"]],
];

/** The product category a budget line most likely belongs to, from the words of its concept; "otros" when none fits. */
export function guessBudgetCategory(concept: string): string {
  const p = plain(concept);
  return (
    CATEGORY_WORDS.find(([, words]) => words.some((w) => new RegExp(`\\b${w}`).test(p)))?.[0] ??
    "otros"
  );
}

/** The sections a budget line may sit in; the database refuses any other category. */
const BUDGET_LINE_CATEGORIES = ["welcome", "seating_plan", "minutas", "meseros", "senalizacion", "otros"];

/**
 * The category of a new budget line. A supplier price is filed by what is bought (printing, carpentry…),
 * which is not a budget section, so such a line is placed by the words of its name instead.
 */
export function budgetLineCategory(category: string | null, name: string): string {
  return category && BUDGET_LINE_CATEGORIES.includes(category) && category !== "otros"
    ? category
    : guessBudgetCategory(name);
}

/**
 * One budget line from what a document says. Quantities are whole units: a line with a fractional
 * quantity, or with only a total, becomes one unit at the line's total. Returns null for rows that
 * are not lines (no concept, no amount, or a totals row).
 */
export function budgetLineFrom(row: {
  concept: string;
  quantity: number | null;
  unit_price: number | null;
  total: number | null;
}): BudgetDraft | null {
  const concept = tidyLine(row.concept);
  if (letters(concept) < 2 || SUMMARY_ROW.test(plain(concept))) return null;
  if (row.unit_price === null && row.total === null) return null;
  const qty = row.quantity !== null && row.quantity > 0 ? row.quantity : 1;
  const total = row.total ?? qty * (row.unit_price ?? 0);
  const cents = (n: number) => Math.round(n * 100) / 100;
  const line = (quantity: number, unit_price: number): BudgetDraft => ({
    concept,
    category: guessBudgetCategory(concept),
    quantity,
    unit_price: Math.max(0, cents(unit_price)),
  });
  if (!Number.isInteger(qty)) return line(1, total);
  const unit = row.unit_price ?? total / qty;
  // When quantity × price does not give the stated total, the total wins.
  if (row.total !== null && Math.abs(qty * cents(unit) - row.total) > 0.01)
    return line(1, row.total);
  return line(qty, unit);
}

/** Reads the rows of a budget spreadsheet: finds the header wherever it is and skips titles and totals. */
export function readBudgetMatrix(matrix: string[][]): BudgetDraft[] {
  const rows = tidyMatrix(matrix);
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  let headerAt = -1;
  let mapping: Partial<Record<BudgetField, number>> = {};
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const guess = guessBudgetColumns(rows[i] ?? []);
    if (Object.keys(guess).length >= 2 && !(rows[i] ?? []).some((c) => parseAmount(c) !== null)) {
      headerAt = i;
      mapping = guess;
      break;
    }
  }
  const data = rows.slice(headerAt + 1);
  if (headerAt < 0 || mapping.concept === undefined) {
    // No usable header: the wordiest column is the concept, and the numeric columns are quantity, price and total in that order.
    const cols = Array.from({ length: width }, (_, i) =>
      data.map((r) => r[i] ?? "").filter(Boolean),
    );
    const numeric = cols.map((c, i) => ({
      i,
      share: c.length ? c.filter((v) => parseAmount(v) !== null).length / c.length : 0,
      n: c.length,
    }));
    const texty = cols
      .map((c, i) => ({
        i,
        score: c.filter((v) => parseAmount(v) === null).reduce((s, v) => s + letters(v), 0),
      }))
      .sort((a, b) => b.score - a.score)[0];
    const nums = numeric
      .filter(
        (c) =>
          c.n > 0 &&
          c.share >= 0.6 &&
          c.i !== texty?.i &&
          mapping.quantity !== c.i &&
          mapping.unit_price !== c.i &&
          mapping.total !== c.i,
      )
      .map((c) => c.i);
    mapping = { ...mapping };
    if (mapping.concept === undefined && texty) mapping.concept = texty.i;
    if (headerAt < 0) {
      const [first, second, third] = nums;
      if (first !== undefined && second !== undefined && third !== undefined)
        mapping = { ...mapping, quantity: first, unit_price: second, total: third };
      else if (first !== undefined && second !== undefined)
        mapping = { ...mapping, quantity: first, total: second };
      else if (first !== undefined) mapping = { ...mapping, total: first };
    }
  }
  const at = (row: string[], field: BudgetField) => {
    const col = mapping[field];
    return col === undefined ? "" : (row[col] ?? "");
  };
  const num = (row: string[], field: BudgetField) =>
    at(row, field) ? parseAmount(at(row, field)) : null;
  return data
    .map((row) =>
      budgetLineFrom({
        concept: at(row, "concept"),
        quantity: num(row, "quantity"),
        unit_price: num(row, "unit_price"),
        total: num(row, "total"),
      }),
    )
    .filter((l): l is BudgetDraft => l !== null);
}

/* ---------- Budget document: lines grouped by category ---------- */

export type BudgetSection<T> = { category: string; items: T[]; subtotal: number };

/**
 * Budget lines grouped by category for the PDF. Lines keep the order given (their position);
 * categories appear in the order of their first line. Struck-out lines stay listed but add nothing.
 */
export function budgetSections<T extends BudgetLine & { category: string | null }>(
  items: T[],
): BudgetSection<T>[] {
  const sections: BudgetSection<T>[] = [];
  for (const item of items) {
    const category = item.category ?? "otros";
    let section = sections.find((s) => s.category === category);
    if (!section) {
      section = { category, items: [], subtotal: 0 };
      sections.push(section);
    }
    section.items.push(item);
  }
  for (const s of sections) s.subtotal = budgetTotal(s.items);
  return sections;
}

/* ---------- Planner's weddings ---------- */

/** Nearest wedding first: upcoming ones by date, then the ones already held, most recent first. */
export function sortByNearestDate<T extends { wedding_date: string }>(
  weddings: T[],
  now: Date = new Date(),
): T[] {
  const upcoming = weddings
    .filter((w) => daysUntil(w.wedding_date, now) >= 0)
    .sort((a, b) => a.wedding_date.localeCompare(b.wedding_date));
  const past = weddings
    .filter((w) => daysUntil(w.wedding_date, now) < 0)
    .sort((a, b) => b.wedding_date.localeCompare(a.wedding_date));
  return [...upcoming, ...past];
}

/* ---------- Prospects ---------- */

/** A prospect waiting for a reply needs a follow-up after more than this many days in the same status. */
export const PROSPECT_FOLLOWUP_DAYS = 7;

type ProspectLike = { status: string; status_changed_at: string };

/** Waiting on the client (budget sent or in follow-up) for more than 7 days. */
export function prospectNeedsFollowup(p: ProspectLike, now: Date = new Date()): boolean {
  if (p.status !== "presupuesto_enviado" && p.status !== "seguimiento") return false;
  return daysSince(p.status_changed_at, now) > PROSPECT_FOLLOWUP_DAYS;
}

/** Address clients open their public budget at. */
export const PUBLIC_APP_URL = "https://app.momento280.com";

/** The link a potential client opens, without an account, to see and accept their budget. */
export function publicBudgetUrl(token: string): string {
  return `${PUBLIC_APP_URL}/presupuesto/${token}`;
}

/** Studio WhatsApp, opened from the public budget with the question already started. */
export function budgetQuestionLink(eventName: string): string {
  const text = `Hola, tengo una consulta sobre el presupuesto para ${eventName}`;
  return `https://wa.me/34687816844?text=${encodeURIComponent(text)}`;
}

/** Accepted prospects over all prospects, as a percentage; null when there are none. */
export function conversionRate(prospects: { status: string }[]): number | null {
  if (prospects.length === 0) return null;
  return (prospects.filter((p) => p.status === "aceptado").length / prospects.length) * 100;
}

/** Initials shown when a wedding has no photo of the couple: one letter per partner ("Tania & Marc" -> "TM"). */
export function coupleInitials(weddingName: string): string {
  const name = weddingName.trim().replace(/^boda\s+(de\s+)?/i, "");
  const partners = name.split(/\s*[&+/]\s*|\s+(?:y|e|i|and)\s+/i).filter(Boolean);
  const parts = partners.length >= 2 ? partners : name.split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => Array.from(p)[0] ?? "")
    .join("")
    .toLocaleUpperCase("es");
}

/* ---------- Invoices ---------- */

/** Budget statuses from which an invoice can be generated: accepted, or already (partly) paid. */
export const INVOICEABLE_BUDGET_STATUSES = ["aceptado", "pagado_75", "pagado_100"];

export function canInvoice(budgetStatus: string | null | undefined): boolean {
  return !!budgetStatus && INVOICEABLE_BUDGET_STATUSES.includes(budgetStatus);
}

/** Days given to pay an invoice when the team does not pick a due date. */
export const INVOICE_DUE_DAYS = 30;

/** A day (YYYY-MM-DD) plus some days, still as YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  const d = localDay(day);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** An issued invoice whose due date has passed shows as overdue ("vencida") until it is marked paid. */
export function invoiceStatus(status: string, dueAt: string | null, today: string): string {
  if (status === "emitida" && dueAt && dueAt < today) return "vencida";
  return status;
}

/* ---------- Supplier prices ---------- */

/** Minimum margin (%) of the sale price suggested from a supplier price. */
export const MIN_SUGGESTED_MARGIN = 30;

/** Product names compared ignoring case, accents and extra spaces. */
export function sameProductName(a: string, b: string): boolean {
  const norm = (s: string) => plain(s).replace(/\s+/g, " ").trim();
  return norm(a) !== "" && norm(a) === norm(b);
}

type PriceLike = {
  id: string;
  supplier_id: string;
  product_name: string;
  unit_price: number;
  valid_from: string | null;
};

/**
 * Supplier prices that apply today to a product name: for each supplier the latest one already in force
 * (no start date counts as always in force), cheapest first.
 */
export function currentSupplierPrices<T extends PriceLike>(
  name: string,
  prices: T[],
  today: string,
): T[] {
  const bySupplier = new Map<string, T>();
  for (const p of prices) {
    if (!sameProductName(p.product_name, name)) continue;
    if (p.valid_from && p.valid_from > today) continue;
    const held = bySupplier.get(p.supplier_id);
    if (!held || (p.valid_from ?? "") > (held.valid_from ?? "")) bySupplier.set(p.supplier_id, p);
  }
  return [...bySupplier.values()].sort((a, b) => a.unit_price - b.unit_price);
}

/** What a supplier sells today: for each product its latest price already in force, by product name. */
export function supplierPriceList<T extends PriceLike>(
  supplierId: string,
  prices: T[],
  today: string,
): T[] {
  const byProduct = new Map<string, T>();
  for (const p of prices) {
    if (p.supplier_id !== supplierId) continue;
    if (p.valid_from && p.valid_from > today) continue;
    const key = plain(p.product_name).replace(/\s+/g, " ").trim();
    const held = byProduct.get(key);
    if (!held || (p.valid_from ?? "") > (held.valid_from ?? "")) byProduct.set(key, p);
  }
  return [...byProduct.values()].sort((a, b) => a.product_name.localeCompare(b.product_name, "es"));
}

/** Lowest sale price, in whole cents, whose margin over the cost is above MIN_SUGGESTED_MARGIN (so it shows green). */
export function suggestedSalePrice(cost: number): number {
  if (cost <= 0) return 0;
  let cents = Math.ceil((cost * 100) / (1 - MIN_SUGGESTED_MARGIN / 100) - 1e-9);
  while (marginPct(cents / 100, cost) <= MIN_SUGGESTED_MARGIN) cents += 1;
  return cents / 100;
}

/* ---------- Supplier price CSV ---------- */

/** Cells of a CSV text: `;` or `,` as separator (whichever the first line uses most), quoted cells, blank lines dropped. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => {
    let n = 0;
    let quoted = false;
    for (const c of firstLine) {
      if (c === '"') quoted = !quoted;
      else if (c === ch && !quoted) n += 1;
    }
    return n;
  };
  const sep = count(";") > 0 && count(";") >= count(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src.charAt(i);
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src.charAt(i + 1) === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (c === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src.charAt(i + 1) === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
}

export type PriceCategory = { value: string; es: string; en: string };
export type PriceImportRow = {
  /** Row in the file, the header being row 1. */
  row: number;
  product: string;
  supplier: string;
  category: string;
  unit_price: number;
  unit_label: string;
  description: string | null;
  notes: string | null;
};
export type PriceImportError = {
  row: number;
  issue: "product" | "supplier" | "category" | "price";
  /** What the file said, empty when the cell was blank. */
  value: string;
};

const PRICE_CSV_FIELDS = [
  ["product", ["producto", "product", "nombre"]],
  ["supplier", ["proveedor", "supplier"]],
  ["category", ["categoria", "category"]],
  ["price", ["precio unitario", "precio", "unit price", "price"]],
  ["unit", ["unidad", "unit"]],
  ["description", ["descripcion", "description"]],
  ["notes", ["notas", "notes"]],
] as const;
type PriceCsvField = (typeof PRICE_CSV_FIELDS)[number][0];

const csvKey = (s: string) =>
  plain(s)
    .replace(/[\s_]+/g, " ")
    .replace(/\s*\/\s*/g, "/");

const PRICE_UNITS: Record<string, string> = {
  unidad: "unidades",
  unidades: "unidades",
  ud: "unidades",
  uds: "unidades",
  u: "unidades",
  unit: "unidades",
  units: "unidades",
  m2: "m2",
  "metro cuadrado": "m2",
  "metros cuadrados": "m2",
  m: "metros",
  ml: "metros",
  metro: "metros",
  metros: "metros",
  "metro lineal": "metros",
  "metros lineales": "metros",
  h: "horas",
  hora: "horas",
  horas: "horas",
  plancha: "planchas",
  planchas: "planchas",
};

/** The unit a price is stored with: one of the app's units when the text names it, units when empty, the text itself otherwise. */
export function priceUnit(text: string): string {
  const key = csvKey(text).replace(/²/g, "2").replace(/\.$/, "");
  if (key === "") return "unidades";
  return PRICE_UNITS[key] ?? text.trim();
}

/** The example file offered for download: the header and two made-up prices. */
export const PRICE_CSV_TEMPLATE = [
  "producto;proveedor;categoria;precio_unitario;unidad;descripcion;notas",
  "Impresión digital A3;Imprenta Ejemplo;Impresión;12,50;unidad;Papel 300 g a una cara;Pedido mínimo 10 unidades",
  "Tablero DM 10 mm;Carpintería Ejemplo;Carpintería;38,00;m²;Cortado a medida;",
].join("\r\n");

/**
 * Supplier prices in a CSV: columns found by their header name (or by position when the first row is not a header);
 * a row without product, supplier, a known category or a valid price is reported instead of imported.
 */
export function readPriceCsv(
  text: string,
  categories: PriceCategory[],
): { rows: PriceImportRow[]; errors: PriceImportError[] } {
  const matrix = parseCsv(text);
  const head = (matrix[0] ?? []).map(csvKey);
  const hasHeader = head.some((h) => h === "producto" || h === "product");
  const index = Object.fromEntries(
    PRICE_CSV_FIELDS.map(([field, names], i) => [
      field,
      hasHeader ? head.findIndex((h) => (names as readonly string[]).includes(h)) : i,
    ]),
  ) as Record<PriceCsvField, number>;
  const rows: PriceImportRow[] = [];
  const errors: PriceImportError[] = [];
  matrix.slice(hasHeader ? 1 : 0).forEach((cells, i) => {
    const row = i + (hasHeader ? 2 : 1);
    const at = (field: PriceCsvField) => cells[index[field]] ?? "";
    const fail = (issue: PriceImportError["issue"], value: string) => {
      errors.push({ row, issue, value });
    };
    if (!at("product")) return fail("product", "");
    if (!at("supplier")) return fail("supplier", "");
    const wanted = csvKey(at("category"));
    const category = categories.find((c) =>
      [c.value, c.es, c.en].some((n) => csvKey(n) === wanted),
    );
    if (!category) return fail("category", at("category"));
    const price = at("price") ? parseAmount(at("price")) : null;
    if (price === null || price < 0) return fail("price", at("price"));
    rows.push({
      row,
      product: at("product"),
      supplier: at("supplier"),
      category: category.value,
      unit_price: price,
      unit_label: priceUnit(at("unit")),
      description: at("description") || null,
      notes: at("notes") || null,
    });
  });
  return { rows, errors };
}

/** Whether a typed address can receive the budget email. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/**
 * Status of a prospect once its budget has been emailed: «Presupuesto enviado», except that an
 * accepted prospect stays accepted when the budget is sent again.
 */
export function prospectStatusAfterSend(status: string): string {
  return status === "aceptado" ? "aceptado" : "presupuesto_enviado";
}

/** Days after the budget email for each automatic step of the prospect follow-up. */
export const PROSPECT_REMINDER_DAYS = { first: 5, second: 10, noReply: 15 } as const;

export type ProspectFollowupStep = "first_reminder" | "second_reminder" | "no_reply";

type FollowupProspect = {
  status: string;
  sent_at: string | null;
  accepted_at: string | null;
  first_reminder_sent_at: string | null;
  second_reminder_sent_at: string | null;
};

/**
 * What the daily follow-up owes a prospect: the first reminder more than 5 days after the budget
 * was emailed, the second after more than 10, and «Sin respuesta» after more than 15 with both
 * reminders sent. Nothing once the client has accepted; opening the link changes nothing.
 */
export function prospectFollowupDue(
  p: FollowupProspect,
  now: Date = new Date(),
): ProspectFollowupStep | null {
  if (p.accepted_at || !p.sent_at) return null;
  const days = (now.getTime() - new Date(p.sent_at).getTime()) / DAY_MS;
  if (p.status === "presupuesto_enviado") {
    return !p.first_reminder_sent_at && days > PROSPECT_REMINDER_DAYS.first
      ? "first_reminder"
      : null;
  }
  if (p.status !== "seguimiento") return null;
  if (!p.second_reminder_sent_at) {
    return days > PROSPECT_REMINDER_DAYS.second ? "second_reminder" : null;
  }
  return days > PROSPECT_REMINDER_DAYS.noReply ? "no_reply" : null;
}

/** Sent more than 5 days ago, no reply and no reminder yet: counted in the panel's red badge. */
export function prospectNeedsAttention(p: FollowupProspect, now: Date = new Date()): boolean {
  return prospectFollowupDue(p, now) === "first_reminder";
}

/** Whether a prospect is waiting on the client, which is when the panel shows its follow-up. */
export function prospectAwaitingReply(p: { status: string }): boolean {
  return p.status === "presupuesto_enviado" || p.status === "seguimiento";
}

/** Reminder a manual send uses: the first text until a reminder has gone out, the second after. */
export function nextReminderKind(p: {
  first_reminder_sent_at: string | null;
}): "first" | "second" {
  return p.first_reminder_sent_at ? "second" : "first";
}

/** How many reminders a prospect has received. */
export function remindersSent(p: {
  first_reminder_sent_at: string | null;
  second_reminder_sent_at: string | null;
}): number {
  return (p.first_reminder_sent_at ? 1 : 0) + (p.second_reminder_sent_at ? 1 : 0);
}

/** WhatsApp chat with a phone as the team typed it; Spanish numbers may come without prefix. */
export function whatsappLink(phone: string | null | undefined): string | null {
  const raw = (phone ?? "").trim();
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (!raw.startsWith("+") && digits.length === 9) digits = `34${digits}`;
  return digits.length >= 9 ? `https://wa.me/${digits}` : null;
}
