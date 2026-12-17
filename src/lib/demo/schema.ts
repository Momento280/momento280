/* eslint-disable @typescript-eslint/no-explicit-any */
// The shape of the app's tables, as far as the in-browser demo needs it: column names (so a new
// row has every column), the values the database fills in by itself, and how tables point at
// each other. COLUMNS mirrors src/integrations/supabase/types.ts.

export type Row = Record<string, any>;

export const COLUMNS: Record<string, string[]> = {
  allergens: ["created_at", "icon", "id", "name", "wedding_id"],
  appointments: ["appointment_type", "attendees", "created_at", "created_by", "description", "end_at", "id", "location", "reminder_sent", "start_at", "title", "updated_at", "wedding_id"],
  budget_changes: ["created_at", "description", "id", "user_id", "user_name", "wedding_id"],
  budget_item_costs: ["budget_item_id", "cost_type", "created_at", "description", "hour_rate", "id", "notes", "quantity", "supplier_id", "unit_label", "unit_price", "updated_at", "work_hours"],
  budget_items: ["category", "created_at", "description", "id", "name", "position", "product_id", "quantity", "rejected", "unit_price", "wedding_id"],
  budgets: ["accepted_at", "iva_included", "sent_at", "source_file_name", "source_file_path", "status", "wedding_id"],
  cost_settings: ["default_hours", "hour_rate", "id", "updated_at"],
  design_comments: ["author_id", "author_name", "author_role", "body", "created_at", "design_id", "id", "wedding_id"],
  design_modifications: ["created_at", "description", "design_id", "id", "requested_by", "requested_by_name", "resolved_at", "status", "wedding_id"],
  designs: ["created_at", "created_by", "file_path", "file_type", "id", "image_path", "name", "status", "version", "wedding_id"],
  email_templates: ["body", "id", "key", "name", "subject", "updated_at"],
  guests: ["allergen_ids", "allergies", "created_at", "full_name", "id", "menu", "menu_id", "notes", "table_id", "wedding_id"],
  invoice_counters: ["last_number", "year"],
  invoice_items: ["category", "description", "id", "invoice_id", "name", "position", "quantity", "unit_price"],
  invoices: ["budget_id", "client_address", "client_name", "client_nif", "created_at", "due_at", "id", "invoice_number", "issued_at", "iva_included", "notes", "status"],
  lead_activities: ["author_id", "author_name", "description", "id", "lead_id", "occurred_at", "type"],
  lead_emails: ["created_at", "id", "lead_id", "sent_at", "status", "template"],
  leads: ["contact_name", "created_at", "discard_reason", "email", "email_subject", "followup_email_sent_at", "gmail_message_id", "guests_estimate", "id", "images", "internal_notes", "is_demo", "last_contact_at", "message", "next_followup_at", "phone", "planner_id", "received_at", "source", "status", "status_changed_at", "wedding_date"],
  milestones: ["auto_key", "created_at", "done", "due_date", "id", "title", "wedding_id"],
  notifications: ["body", "created_at", "dedupe_key", "emailed_at", "entity", "entity_id", "id", "read_at", "title", "type", "user_id"],
  products: ["base_price", "category", "created_at", "description", "id", "image_path", "name"],
  profiles: ["created_at", "email", "full_name", "id", "lang", "phone"],
  prospect_budget_items: ["category", "created_at", "description", "id", "name", "position", "prospect_id", "quantity", "rejected", "unit_price"],
  prospect_item_costs: ["cost_type", "created_at", "description", "hour_rate", "id", "notes", "prospect_item_id", "quantity", "supplier_id", "unit_label", "unit_price", "updated_at", "work_hours"],
  prospects: ["accepted_at", "assigned_to", "budget_viewed_at", "contact_email", "contact_name", "contact_phone", "created_at", "first_reminder_sent_at", "guests", "id", "notes", "public_token", "second_reminder_sent_at", "sent_at", "source", "status", "status_changed_at", "vat_percentage", "venue", "wedding_date", "wedding_id"],
  seating_changes: ["created_at", "description", "id", "user_id", "user_name", "wedding_id"],
  seating_tables: ["id", "name", "position", "wedding_id"],
  studio_settings: ["address", "email", "iban", "id", "legal_name", "nif", "phone", "updated_at"],
  supplier_prices: ["category", "created_at", "description", "id", "notes", "product_name", "supplier_id", "unit_label", "unit_price", "updated_at", "valid_from"],
  suppliers: ["created_at", "email", "id", "name", "phone", "type"],
  user_roles: ["id", "role", "user_id"],
  wedding_billing: ["client_address", "client_name", "client_nif", "updated_at", "wedding_id"],
  wedding_clients: ["user_id", "wedding_id"],
  wedding_logistics: ["address", "notes", "pickup_time", "setup_date", "setup_time", "updated_at", "updated_by", "wedding_id"],
  wedding_menus: ["created_at", "description", "id", "name", "position", "wedding_id"],
  wedding_notes: ["notes", "updated_at", "wedding_id"],
  wedding_suppliers: ["id", "notes", "status", "supplier_id", "wedding_id"],
  weddings: ["briefing", "couple_photo_path", "created_at", "guests", "id", "lead_id", "moodboard", "name", "planner_id", "planner_notes", "status", "venue", "wedding_date"],
};

const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

/** What the database sets on a new row when the app leaves a column out. */
export const DEFAULTS: Record<string, () => Row> = {
  allergens: () => ({ id: uuid(), created_at: now() }),
  appointments: () => ({
    id: uuid(),
    appointment_type: "otro",
    attendees: [],
    reminder_sent: false,
    created_at: now(),
    updated_at: now(),
  }),
  budget_changes: () => ({ id: uuid(), created_at: now() }),
  budget_item_costs: () => ({
    id: uuid(),
    quantity: 1,
    unit_price: 0,
    work_hours: 0,
    hour_rate: 60,
    created_at: now(),
    updated_at: now(),
  }),
  budget_items: () => ({
    id: uuid(),
    position: 0,
    quantity: 1,
    unit_price: 0,
    rejected: false,
    created_at: now(),
  }),
  budgets: () => ({ status: "borrador", iva_included: false }),
  cost_settings: () => ({ id: true, hour_rate: 60, default_hours: {}, updated_at: now() }),
  design_comments: () => ({ id: uuid(), created_at: now() }),
  design_modifications: () => ({ id: uuid(), status: "pending", created_at: now() }),
  designs: () => ({
    id: uuid(),
    file_type: "image",
    status: "propuesta",
    version: 1,
    created_at: now(),
  }),
  email_templates: () => ({ id: uuid(), updated_at: now() }),
  guests: () => ({ id: uuid(), menu: "normal", allergen_ids: [], created_at: now() }),
  invoice_counters: () => ({ last_number: 0 }),
  invoice_items: () => ({ id: uuid(), position: 0, quantity: 1, unit_price: 0 }),
  invoices: () => ({
    id: uuid(),
    client_nif: "",
    client_address: "",
    issued_at: today(),
    iva_included: true,
    status: "borrador",
    created_at: now(),
  }),
  lead_activities: () => ({ id: uuid(), occurred_at: now() }),
  lead_emails: () => ({ id: uuid(), status: "pendiente", created_at: now() }),
  leads: () => ({
    id: uuid(),
    images: [],
    is_demo: false,
    source: "otro",
    status: "nuevo",
    created_at: now(),
    status_changed_at: now(),
  }),
  milestones: () => ({ id: uuid(), done: false, created_at: now() }),
  notifications: () => ({ id: uuid(), created_at: now() }),
  products: () => ({ id: uuid(), base_price: 0, category: "otros", created_at: now() }),
  profiles: () => ({ id: uuid(), email: "", full_name: "", lang: "es", created_at: now() }),
  prospect_budget_items: () => ({
    id: uuid(),
    position: 0,
    quantity: 1,
    unit_price: 0,
    rejected: false,
    created_at: now(),
  }),
  prospect_item_costs: () => ({
    id: uuid(),
    quantity: 1,
    unit_price: 0,
    work_hours: 0,
    hour_rate: 60,
    created_at: now(),
    updated_at: now(),
  }),
  prospects: () => ({
    id: uuid(),
    notes: "",
    public_token: uuid(),
    source: "otro",
    status: "nuevo",
    vat_percentage: 21,
    created_at: now(),
    status_changed_at: now(),
  }),
  seating_changes: () => ({ id: uuid(), created_at: now() }),
  seating_tables: () => ({ id: uuid(), position: 0 }),
  studio_settings: () => ({ id: true, legal_name: "Momento280", updated_at: now() }),
  supplier_prices: () => ({
    id: uuid(),
    category: "otros",
    unit_label: "unidades",
    unit_price: 0,
    created_at: now(),
    updated_at: now(),
  }),
  suppliers: () => ({ id: uuid(), type: "otro", created_at: now() }),
  user_roles: () => ({ id: uuid() }),
  wedding_billing: () => ({
    client_name: "",
    client_nif: "",
    client_address: "",
    updated_at: now(),
  }),
  wedding_logistics: () => ({ updated_at: now() }),
  wedding_menus: () => ({ id: uuid(), position: 0, created_at: now() }),
  wedding_notes: () => ({ notes: "", updated_at: now() }),
  wedding_suppliers: () => ({ id: uuid(), status: "pendiente" }),
  weddings: () => ({
    id: uuid(),
    moodboard: [],
    status: "presupuesto_solicitado",
    created_at: now(),
  }),
};

/** Tables whose rows are not identified by `id`. */
export const PRIMARY_KEYS: Record<string, string[]> = {
  budgets: ["wedding_id"],
  wedding_billing: ["wedding_id"],
  wedding_logistics: ["wedding_id"],
  wedding_notes: ["wedding_id"],
  wedding_clients: ["wedding_id", "user_id"],
  invoice_counters: ["year"],
};

export type ForeignKey = {
  from: string;
  col: string;
  to: string;
  toCol: string;
  /** What happens to the rows pointing at a deleted row. */
  del: "cascade" | "null";
};

export const FKS: ForeignKey[] = [
  { from: "allergens", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "appointments", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "appointments", col: "created_by", to: "profiles", toCol: "id", del: "null" },
  { from: "budget_changes", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "budget_item_costs", col: "budget_item_id", to: "budget_items", toCol: "id", del: "cascade" },
  { from: "budget_item_costs", col: "supplier_id", to: "suppliers", toCol: "id", del: "null" },
  { from: "budget_items", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "budget_items", col: "product_id", to: "products", toCol: "id", del: "null" },
  { from: "budgets", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "design_comments", col: "design_id", to: "designs", toCol: "id", del: "cascade" },
  { from: "design_comments", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "design_modifications", col: "design_id", to: "designs", toCol: "id", del: "cascade" },
  { from: "design_modifications", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "designs", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "guests", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "guests", col: "table_id", to: "seating_tables", toCol: "id", del: "null" },
  { from: "guests", col: "menu_id", to: "wedding_menus", toCol: "id", del: "null" },
  { from: "invoice_items", col: "invoice_id", to: "invoices", toCol: "id", del: "cascade" },
  { from: "invoices", col: "budget_id", to: "budgets", toCol: "wedding_id", del: "cascade" },
  { from: "lead_activities", col: "lead_id", to: "leads", toCol: "id", del: "cascade" },
  { from: "lead_emails", col: "lead_id", to: "leads", toCol: "id", del: "cascade" },
  { from: "leads", col: "planner_id", to: "profiles", toCol: "id", del: "null" },
  { from: "milestones", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "notifications", col: "user_id", to: "profiles", toCol: "id", del: "cascade" },
  { from: "prospect_budget_items", col: "prospect_id", to: "prospects", toCol: "id", del: "cascade" },
  { from: "prospect_item_costs", col: "prospect_item_id", to: "prospect_budget_items", toCol: "id", del: "cascade" },
  { from: "prospect_item_costs", col: "supplier_id", to: "suppliers", toCol: "id", del: "null" },
  { from: "prospects", col: "assigned_to", to: "profiles", toCol: "id", del: "null" },
  { from: "prospects", col: "wedding_id", to: "weddings", toCol: "id", del: "null" },
  { from: "seating_changes", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "seating_tables", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "supplier_prices", col: "supplier_id", to: "suppliers", toCol: "id", del: "cascade" },
  { from: "user_roles", col: "user_id", to: "profiles", toCol: "id", del: "cascade" },
  { from: "wedding_billing", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "wedding_clients", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "wedding_clients", col: "user_id", to: "profiles", toCol: "id", del: "cascade" },
  { from: "wedding_logistics", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "wedding_menus", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "wedding_notes", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "wedding_suppliers", col: "wedding_id", to: "weddings", toCol: "id", del: "cascade" },
  { from: "wedding_suppliers", col: "supplier_id", to: "suppliers", toCol: "id", del: "cascade" },
  { from: "weddings", col: "lead_id", to: "leads", toCol: "id", del: "null" },
  { from: "weddings", col: "planner_id", to: "profiles", toCol: "id", del: "null" },
];

/** A complete new row: every column present, database defaults applied, then the given values. */
export function newRow(table: string, values: Row): Row {
  const row: Row = {};
  for (const c of COLUMNS[table] ?? []) row[c] = null;
  Object.assign(row, DEFAULTS[table]?.() ?? {});
  for (const [k, v] of Object.entries(values)) if (v !== undefined) row[k] = v;
  return row;
}
