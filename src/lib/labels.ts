export type Option = { value: string; label: string };

export const LEAD_STATUSES: Option[] = [
  { value: "nuevo", label: "Nuevo" },
  { value: "contactado", label: "Contactado" },
  { value: "presupuesto_enviado", label: "Presupuesto enviado" },
  { value: "esperando_respuesta", label: "Esperando respuesta" },
  { value: "aceptado", label: "Aceptado" },
  { value: "descartado", label: "Descartado" },
];

export const LEAD_SOURCES: Option[] = [
  { value: "web", label: "Formulario" },
  { value: "instagram", label: "Instagram" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "planner", label: "Planner" },
  { value: "otro", label: "Otro" },
];

export const ACTIVITY_TYPES: Option[] = [
  { value: "llamada", label: "Llamada" },
  { value: "email", label: "Email enviado" },
  { value: "whatsapp", label: "WhatsApp enviado" },
  { value: "reunion", label: "Reunión" },
  { value: "nota", label: "Nota interna" },
];

export const WEDDING_STATUSES: Option[] = [
  { value: "presupuesto_solicitado", label: "Presupuesto solicitado" },
  { value: "presupuesto_aceptado", label: "Presupuesto aceptado" },
  { value: "en_diseno", label: "En diseño" },
  { value: "disenos_aprobados", label: "Diseños aprobados" },
  { value: "en_produccion", label: "En producción" },
  { value: "montaje", label: "Montaje" },
  { value: "entregado", label: "Entregado" },
  { value: "cancelada", label: "Cancelada" },
];

/** A cancelled wedding is off the usual path: it is a status, not a step. */
export const CANCELLED_STATUS = "cancelada";
export const WEDDING_STEPS: Option[] = WEDDING_STATUSES.filter((s) => s.value !== CANCELLED_STATUS);

export const PROSPECT_STATUSES: Option[] = [
  { value: "nuevo", label: "Nuevo" },
  { value: "presupuesto_enviado", label: "Presupuesto enviado" },
  { value: "seguimiento", label: "Seguimiento" },
  { value: "aceptado", label: "Aceptado" },
  { value: "rechazado", label: "Rechazado" },
  { value: "sin_respuesta", label: "Sin respuesta" },
];

export const PROSPECT_SOURCES: Option[] = [
  { value: "email", label: "Email" },
  { value: "instagram", label: "Instagram" },
  { value: "web", label: "Web" },
  { value: "referido", label: "Referido" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "otro", label: "Otro" },
];

export const BUDGET_STATUSES: Option[] = [
  { value: "borrador", label: "Borrador" },
  { value: "enviado", label: "Enviado" },
  { value: "aceptado", label: "Aceptado" },
  { value: "pagado_75", label: "Pagado 75%" },
  { value: "pagado_100", label: "Pagado 100%" },
];

export const PRODUCT_CATEGORIES: Option[] = [
  { value: "welcome", label: "Welcome" },
  { value: "seating_plan", label: "Seating plan" },
  { value: "minutas", label: "Minutas" },
  { value: "meseros", label: "Meseros" },
  { value: "senalizacion", label: "Señalización" },
  { value: "otros", label: "Otros" },
];

export const DESIGN_STATUSES: Option[] = [
  { value: "propuesta", label: "Propuesta" },
  { value: "en_revision", label: "En revisión" },
  { value: "cambios_solicitados", label: "Cambios solicitados" },
  { value: "aprobado", label: "Aprobado" },
];

export const MENUS: Option[] = [
  { value: "normal", label: "Normal" },
  { value: "vegetariano", label: "Vegetariano" },
  { value: "vegano", label: "Vegano" },
  { value: "celiaco", label: "Celíaco" },
  { value: "otro", label: "Otro" },
];

export const SUPPLIER_TYPES: Option[] = [
  { value: "metacrilato", label: "Metacrilato" },
  { value: "carpinteria", label: "Carpintería" },
  { value: "papeleria", label: "Papelería" },
  { value: "imprenta", label: "Imprenta" },
  { value: "transporte", label: "Transporte" },
  { value: "otro", label: "Otro" },
];

export const SUPPLIER_STATUSES: Option[] = [
  { value: "pendiente", label: "Pendiente de pedir" },
  { value: "pedido", label: "Pedido" },
  { value: "recibido", label: "Recibido" },
];

export const MODIFICATION_STATUSES: Option[] = [
  { value: "pending", label: "Pendiente" },
  { value: "in_progress", label: "En curso" },
  { value: "completed", label: "Completada" },
  { value: "rejected", label: "Rechazada" },
];

export const COST_TYPES: Option[] = [
  { value: "proveedor", label: "Proveedor" },
  { value: "horas", label: "Horas Momento280" },
  { value: "material", label: "Material propio" },
];

export const UNIT_LABELS: Option[] = [
  { value: "horas", label: "Horas" },
  { value: "unidades", label: "Unidades" },
  { value: "metros", label: "Metros" },
  { value: "planchas", label: "Planchas" },
  { value: "m2", label: "m²" },
];

export const APPOINTMENT_TYPES: Option[] = [
  { value: "visita_tecnica", label: "Visita técnica" },
  { value: "degustacion", label: "Degustación" },
  { value: "reunion_diseno", label: "Reunión de diseño" },
  { value: "entrega", label: "Entrega" },
  { value: "otro", label: "Otro" },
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

export const ROLE_LABELS: Record<string, string> = {
  admin: "Equipo Momento280",
  planner: "Wedding planner",
  cliente: "Novios",
};

export function labelOf(options: Option[], value: string | null | undefined): string {
  return options.find((o) => o.value === value)?.label ?? value ?? "";
}

export const INVOICE_STATUSES: Option[] = [
  { value: "borrador", label: "Borrador" },
  { value: "emitida", label: "Emitida" },
  { value: "pagada", label: "Pagada" },
  { value: "vencida", label: "Vencida" },
];
