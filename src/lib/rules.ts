import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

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

export function budgetTotal(items: { quantity: number; unit_price: number }[]): number {
  const cents = items.reduce((sum, i) => sum + Math.round(i.quantity * i.unit_price * 100), 0);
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
  if (!dateStr) return "Sin fecha";
  return format(parseISO(dateStr), "d 'de' MMMM 'de' yyyy", { locale: es });
}

export function formatShortDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "Sin fecha";
  return format(parseISO(dateStr), "d MMM yyyy", { locale: es });
}

export function formatDateTime(iso: string): string {
  return format(new Date(iso), "d MMM yyyy · HH:mm", { locale: es });
}

export function formatEUR(n: number): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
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
  lead: { status: string; email: string | null; last_contact_at: string | null; created_at: string },
  alreadySent: string[],
  now: Date = new Date(),
): "primer_contacto" | "recordatorio" | null {
  if (!lead.email || lead.status === "aceptado" || lead.status === "descartado") return null;
  const days = daysWithoutActivity(lead, now);
  if (days >= REMINDER_EMAIL_AFTER_DAYS) return alreadySent.includes("recordatorio") ? null : "recordatorio";
  if (days >= FIRST_EMAIL_AFTER_DAYS) return alreadySent.includes("primer_contacto") ? null : "primer_contacto";
  return null;
}

/** Hour of the day (0-23) in Spain for a given instant. */
export function madridHour(now: Date = new Date()): number {
  const text = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" }).format(now);
  return Number(text);
}

/** Momento280's hourly rate in €, used to pre-fill costs of type "horas". */
export const HOUR_RATE = 60;

export function itemCostTotal(costs: { quantity: number; unit_price: number }[]): number {
  const cents = costs.reduce((sum, c) => sum + Math.round(c.quantity * c.unit_price * 100), 0);
  return cents / 100;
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
  return `${pct.toFixed(1).replace(".", ",")} %`;
}

export type Margin = { pvp: number; cost: number; margin: number; pct: number };

export function marginOf(pvp: number, cost: number): Margin {
  return { pvp, cost, margin: marginEur(pvp, cost), pct: marginPct(pvp, cost) };
}

type MarginItem = { id: string; quantity: number; unit_price: number };
type MarginCost = { budget_item_id: string; quantity: number; unit_price: number };

/**
 * Margin of each group of budget lines (a wedding, a product type…).
 * A group with no costs recorded is left out: its margin is unknown, not 100 %.
 */
export function marginsByGroup<T extends MarginItem>(
  items: T[],
  costs: MarginCost[],
  groupOf: (item: T) => string,
  opts: { onlyItemsWithCosts?: boolean } = {},
): Map<string, Margin> {
  const costsByItem = new Map<string, MarginCost[]>();
  for (const c of costs) costsByItem.set(c.budget_item_id, [...(costsByItem.get(c.budget_item_id) ?? []), c]);
  const groups = new Map<string, { items: T[]; costs: MarginCost[] }>();
  for (const item of items) {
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
export function canEditSeating(role: "admin" | "planner" | "cliente", weddingDate: string, now: Date = new Date()): boolean {
  return role === "admin" || !seatingLocked(weddingDate, now);
}

export type GuestField = "full_name" | "table" | "menu" | "allergies" | "notes";
export type GuestDraft = Record<GuestField, string>;
export const GUEST_FIELDS: { value: GuestField; label: string }[] = [
  { value: "full_name", label: "Nombre completo" },
  { value: "table", label: "Mesa" },
  { value: "menu", label: "Menú" },
  { value: "allergies", label: "Alergias" },
  { value: "notes", label: "Notas" },
];

const FIELD_WORDS: Record<GuestField, string[]> = {
  full_name: ["nombre", "invitado", "name", "guest"],
  table: ["mesa", "grupo", "table"],
  menu: ["menu", "plato"],
  allergies: ["alergi", "alergen", "intolerancia", "allerg"],
  notes: ["nota", "observacion", "comentario", "notes"],
};

/** Lower-case text without accents, for comparing what people type. */
export function plain(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** Which column of an imported file holds each guest field, guessed from the header row. */
export function guessGuestColumns(headers: string[]): Partial<Record<GuestField, number>> {
  const out: Partial<Record<GuestField, number>> = {};
  const used = new Set<number>();
  for (const { value } of GUEST_FIELDS) {
    const i = headers.findIndex((h, idx) => !used.has(idx) && FIELD_WORDS[value].some((w) => plain(h).includes(w)));
    if (i >= 0) {
      out[value] = i;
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

const MENU_WORDS = /^(normal|vegetarian|vegan|celiac|sin gluten|infantil|kosher|halal)/;

/** Reads one free-text line such as "Ana Ruiz - Mesa 3 - Menú vegetariano - Alergia: gluten". */
export function parseGuestLine(line: string): GuestDraft | null {
  const parts = line
    .replace(/^\s*(?:\d+[.)]|[•*·-])\s*/, "")
    .split(/\s+[-–—]\s+|[|;\t,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const [name, ...rest] = parts;
  if (!name || plain(name).length < 2) return null;
  // A heading such as "Lista de invitados" is not a guest.
  if (rest.length === 0 && /\b(lista|listado|invitados)\b/.test(plain(name))) return null;
  const guest: GuestDraft = { full_name: name, table: "", menu: "", allergies: "", notes: "" };
  const add = (key: "allergies" | "notes", text: string) => {
    guest[key] = guest[key] ? `${guest[key]}, ${text}` : text;
  };
  for (const part of rest) {
    const p = plain(part);
    if (/^mesa\b/.test(p) || /^\d+$/.test(p)) guest.table = normalizeTableName(part);
    else if (/^menu\b/.test(p)) guest.menu = part.replace(/^men[uú]\s*:?\s*/i, "");
    else if (/^(alergi|intoleran)/.test(p)) add("allergies", part.replace(/^\S+(\s+(a|al|a la|a los))?\s*:?\s*/i, ""));
    else if (MENU_WORDS.test(p)) guest.menu = part;
    else add("notes", part);
  }
  return guest;
}

/** The menu of the wedding that a typed text refers to, or the text itself when it is a new menu. */
export function matchMenuName(text: string, menuNames: string[]): string {
  const p = plain(text).replace(/^menu\s*/, "");
  if (!p) return "";
  const found = menuNames.find((m) => plain(m) === p) ?? menuNames.find((m) => p.startsWith(plain(m).slice(0, 5)) && plain(m).length >= 5);
  if (found) return found;
  const clean = text.trim().replace(/^men[uú]\s*/i, "");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Splits typed allergies into the listed allergens they name and the rest ("Otros"). */
export function splitAllergies(text: string, allergenNames: string[]): { names: string[]; other: string } {
  const names: string[] = [];
  const other: string[] = [];
  for (const piece of text.split(/[,;/+]|\s+y\s+/).map((p) => p.trim()).filter(Boolean)) {
    const p = plain(piece);
    const found = allergenNames.find((a) => plain(a) === p || plain(a) === `${p}s` || `${plain(a)}s` === p);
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
  const rows = menus.map((m) => ({ name: m.name, count: guests.filter((g) => g.menu_id === m.id).length }));
  const known = new Set(menus.map((m) => m.id));
  rows.push({ name: "Sin menú", count: guests.filter((g) => !g.menu_id || !known.has(g.menu_id)).length });
  return rows.filter((r) => r.count > 0).map((r) => ({ ...r, pct: Math.round((r.count / total) * 100) }));
}

export function allergenSummary(
  guests: { allergen_ids: string[] }[],
  allergens: { id: string; name: string }[],
): { name: string; count: number }[] {
  return allergens
    .map((a) => ({ name: a.name, count: guests.filter((g) => g.allergen_ids.includes(a.id)).length }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
}

export const GUEST_EXPORT_HEADER = ["Nombre completo", "Mesa asignada", "Menú", "Alergias", "Notas"];
export type ExportGuest = { full_name: string; table: string | null; menu: string; allergies: string; notes: string };

/** Rows of the exported guest list: A-Z, or grouped by table with a heading row per table. */
export function guestExportRows(guests: ExportGuest[], mode: "mesas" | "alfabetico", tableOrder: string[]): string[][] {
  const byName = (a: ExportGuest, b: ExportGuest) => a.full_name.localeCompare(b.full_name, "es");
  const row = (g: ExportGuest) => [g.full_name, g.table ?? "Sin mesa", g.menu, g.allergies, g.notes];
  if (mode === "alfabetico") return [GUEST_EXPORT_HEADER, ...[...guests].sort(byName).map(row)];
  const rows: string[][] = [GUEST_EXPORT_HEADER];
  for (const table of [...tableOrder, null]) {
    const list = guests.filter((g) => (table === null ? !g.table || !tableOrder.includes(g.table) : g.table === table)).sort(byName);
    if (list.length === 0) continue;
    rows.push([`${table ?? "Sin mesa"} (${list.length})`, "", "", "", ""], ...list.map(row));
  }
  return rows;
}

/** Calendar date (YYYY-MM-DD) in Spain for a given instant. */
export function madridDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** An appointment gets its reminder on the day before it, Spanish time. */
export function appointmentReminderDue(startAt: string, now: Date = new Date()): boolean {
  return madridDate(new Date(startAt)) === madridDate(new Date(now.getTime() + DAY_MS));
}

/** Wedding tab a notification of a given type should open. */
export function notificationTab(type: string): string {
  if (type.startsWith("budget")) return "presupuesto";
  if (type.startsWith("design")) return "disenos";
  if (type.startsWith("seating") || type === "guests_imported") return "seating";
  if (type === "deadline") return "timeline";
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
