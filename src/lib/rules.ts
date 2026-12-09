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
