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
