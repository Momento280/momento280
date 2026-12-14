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
  { value: "entregado", label: "Entregado" },
];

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

export const ROLE_LABELS: Record<string, string> = {
  admin: "Equipo Momento280",
  planner: "Wedding planner",
  cliente: "Novios",
};

export function labelOf(options: Option[], value: string | null | undefined): string {
  return options.find((o) => o.value === value)?.label ?? value ?? "";
}
