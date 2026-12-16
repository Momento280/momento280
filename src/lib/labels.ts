import { pick } from "@/lib/i18n";

export type Option = { value: string; label: string };
type Both = { es: string; en: string };

/** An option with both wordings; `label` gives the one for the current language. */
function opt(value: string, es: string, en: string): Option & Both {
  return {
    value,
    es,
    en,
    get label() {
      return pick(es, en);
    },
  };
}

export const LEAD_STATUSES: Option[] = [
  opt("nuevo", "Nuevo", "New"),
  opt("contactado", "Contactado", "Contacted"),
  opt("presupuesto_enviado", "Presupuesto enviado", "Quote sent"),
  opt("esperando_respuesta", "Esperando respuesta", "Awaiting reply"),
  opt("aceptado", "Aceptado", "Accepted"),
  opt("descartado", "Descartado", "Discarded"),
];

export const LEAD_SOURCES: Option[] = [
  opt("web", "Formulario", "Form"),
  opt("instagram", "Instagram", "Instagram"),
  opt("whatsapp", "WhatsApp", "WhatsApp"),
  opt("email", "Email", "Email"),
  opt("planner", "Planner", "Planner"),
  opt("otro", "Otro", "Other"),
];

export const ACTIVITY_TYPES: Option[] = [
  opt("llamada", "Llamada", "Call"),
  opt("email", "Email enviado", "Email sent"),
  opt("whatsapp", "WhatsApp enviado", "WhatsApp sent"),
  opt("reunion", "Reunión", "Meeting"),
  opt("nota", "Nota interna", "Internal note"),
];

export const WEDDING_STATUSES: Option[] = [
  opt("presupuesto_solicitado", "Presupuesto solicitado", "Quote requested"),
  opt("presupuesto_aceptado", "Presupuesto aceptado", "Quote accepted"),
  opt("en_diseno", "En diseño", "In design"),
  opt("disenos_aprobados", "Diseños aprobados", "Designs approved"),
  opt("en_produccion", "En producción", "In production"),
  opt("montaje", "Montaje", "Set-up"),
  opt("entregado", "Entregado", "Delivered"),
  opt("cancelada", "Cancelada", "Cancelled"),
];

/** A cancelled wedding is off the usual path: it is a status, not a step. */
export const CANCELLED_STATUS = "cancelada";
export const WEDDING_STEPS: Option[] = WEDDING_STATUSES.filter((s) => s.value !== CANCELLED_STATUS);

export const PROSPECT_STATUSES: Option[] = [
  opt("nuevo", "Nuevo", "New"),
  opt("presupuesto_enviado", "Presupuesto enviado", "Quote sent"),
  opt("seguimiento", "Seguimiento", "Follow-up"),
  opt("aceptado", "Aceptado", "Accepted"),
  opt("rechazado", "Rechazado", "Rejected"),
  opt("sin_respuesta", "Sin respuesta", "No reply"),
];

export const PROSPECT_SOURCES: Option[] = [
  opt("email", "Email", "Email"),
  opt("instagram", "Instagram", "Instagram"),
  opt("web", "Web", "Website"),
  opt("referido", "Referido", "Referral"),
  opt("whatsapp", "WhatsApp", "WhatsApp"),
  opt("otro", "Otro", "Other"),
];

export const BUDGET_STATUSES: Option[] = [
  opt("borrador", "Borrador", "Draft"),
  opt("enviado", "Enviado", "Sent"),
  opt("aceptado", "Aceptado", "Accepted"),
  opt("pagado_75", "Pagado 75%", "75% paid"),
  opt("pagado_100", "Pagado 100%", "100% paid"),
];

export const PRODUCT_CATEGORIES: Option[] = [
  opt("welcome", "Welcome", "Welcome"),
  opt("seating_plan", "Seating plan", "Seating plan"),
  opt("minutas", "Minutas", "Menu cards"),
  opt("meseros", "Meseros", "Table numbers"),
  opt("senalizacion", "Señalización", "Signage"),
  opt("otros", "Otros", "Other"),
];

/** Categories of a supplier price: what is bought, not the piece it ends up in. */
export const SUPPLIER_PRICE_CATEGORIES: (Option & Both)[] = [
  opt("impresion", "Impresión", "Printing"),
  opt("carpinteria", "Carpintería", "Carpentry"),
  opt("transporte", "Transporte", "Transport"),
  opt("materiales", "Materiales", "Materials"),
  opt("metacrilato", "Metacrilato", "Acrylic"),
  opt("sobres", "Sobres", "Envelopes"),
  opt("foam_lona", "Foam/Lona", "Foam/Banner"),
  opt("soportes", "Soportes", "Stands"),
  opt("otros", "Otros", "Other"),
];

export const DESIGN_STATUSES: Option[] = [
  opt("propuesta", "Propuesta", "Proposal"),
  opt("en_revision", "En revisión", "In review"),
  opt("cambios_solicitados", "Cambios solicitados", "Changes requested"),
  opt("aprobado", "Aprobado", "Approved"),
];

export const MENUS: Option[] = [
  opt("normal", "Normal", "Standard"),
  opt("vegetariano", "Vegetariano", "Vegetarian"),
  opt("vegano", "Vegano", "Vegan"),
  opt("celiaco", "Celíaco", "Coeliac"),
  opt("otro", "Otro", "Other"),
];

export const SUPPLIER_TYPES: Option[] = [
  opt("metacrilato", "Metacrilato", "Acrylic"),
  opt("carpinteria", "Carpintería", "Carpentry"),
  opt("papeleria", "Papelería", "Stationery"),
  opt("imprenta", "Imprenta", "Printing"),
  opt("transporte", "Transporte", "Transport"),
  opt("otro", "Otro", "Other"),
];

export const SUPPLIER_STATUSES: Option[] = [
  opt("pendiente", "Pendiente de pedir", "To be ordered"),
  opt("pedido", "Pedido", "Ordered"),
  opt("recibido", "Recibido", "Received"),
];

export const MODIFICATION_STATUSES: Option[] = [
  opt("pending", "Pendiente", "Pending"),
  opt("in_progress", "En curso", "In progress"),
  opt("completed", "Completada", "Completed"),
  opt("rejected", "Rechazada", "Rejected"),
];

export const COST_TYPES: Option[] = [
  opt("proveedor", "Proveedor", "Supplier"),
  opt("horas", "Horas Momento280", "Momento280 hours"),
  opt("material", "Material propio", "Own materials"),
];

export const UNIT_LABELS: Option[] = [
  opt("horas", "Horas", "Hours"),
  opt("unidades", "Unidades", "Units"),
  opt("metros", "Metros", "Metres"),
  opt("planchas", "Planchas", "Sheets"),
  opt("m2", "m²", "m²"),
];

export const APPOINTMENT_TYPES: Option[] = [
  opt("visita_tecnica", "Visita técnica", "Site visit"),
  opt("degustacion", "Degustación", "Tasting"),
  opt("reunion_diseno", "Reunión de diseño", "Design meeting"),
  opt("entrega", "Entrega", "Delivery"),
  opt("otro", "Otro", "Other"),
];

/** Calendar colour of each appointment type. */
export const APPOINTMENT_COLORS: Record<string, string> = {
  visita_tecnica: "#3b6fb6",
  degustacion: "#4a9b6e",
  reunion_diseno: "#7b5ea7",
  entrega: "#d98a3d",
  otro: "#8a8a8a",
};

/** Calendar colour of a wedding by status: background and the text that reads on it. */
export const WEDDING_STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  presupuesto_solicitado: { bg: "#8a8a8a", fg: "#ffffff" },
  presupuesto_aceptado: { bg: "#c9a96e", fg: "#2b2418" },
  en_diseno: { bg: "#7b5ea7", fg: "#ffffff" },
  disenos_aprobados: { bg: "#2f8f9d", fg: "#ffffff" },
  en_produccion: { bg: "#3b6fb6", fg: "#ffffff" },
  montaje: { bg: "#d98a3d", fg: "#ffffff" },
  entregado: { bg: "#4a9b6e", fg: "#ffffff" },
  cancelada: { bg: "#c0504d", fg: "#ffffff" },
};

export const ROLE_LABELS: Record<string, Both> = {
  admin: { es: "Equipo Momento280", en: "Momento280 team" },
  planner: { es: "Wedding planner", en: "Wedding planner" },
  cliente: { es: "Novios", en: "Couple" },
};

export function roleLabel(role: string | null | undefined): string {
  const l = role ? ROLE_LABELS[role] : undefined;
  return l ? pick(l.es, l.en) : "";
}

/** The Spanish wording whatever the language in use, for pages that are always in Spanish. */
export function labelEs(options: Option[], value: string | null | undefined): string {
  const o = options.find((x) => x.value === value) as (Option & Partial<Both>) | undefined;
  return o?.es ?? o?.label ?? value ?? "";
}

export function labelOf(options: Option[], value: string | null | undefined): string {
  return options.find((o) => o.value === value)?.label ?? value ?? "";
}

export const INVOICE_STATUSES: Option[] = [
  opt("borrador", "Borrador", "Draft"),
  opt("emitida", "Emitida", "Issued"),
  opt("pagada", "Pagada", "Paid"),
  opt("vencida", "Vencida", "Overdue"),
];

export const BRIEFING_STYLES: Option[] = [
  opt("rustico", "Rústico", "Rustic"),
  opt("minimalista", "Minimalista", "Minimalist"),
  opt("clasico", "Clásico", "Classic"),
  opt("boho", "Boho", "Boho"),
  opt("industrial", "Industrial", "Industrial"),
  opt("romantico", "Romántico", "Romantic"),
];
