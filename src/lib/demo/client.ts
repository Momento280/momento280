/* eslint-disable @typescript-eslint/no-explicit-any */
import { FKS, PRIMARY_KEYS, newRow, type Row } from "./schema";
import { DEMO_FILES, DEMO_USERS, seedDemo } from "./seed";
import { demoRole, demoStartedAt, exitDemo, onDemoReset } from "./mode";

// A stand-in for the database client while the demo is on: the same calls the app makes
// (from().select()…, rpc(), storage, auth), answered from example data kept in this browser tab.
// It never sends a request, so a demo visitor cannot read or change real data.

type Db = Record<string, Row[]>;
type Result = { data: any; error: { message: string } | null; count: null; status: number };

const DB_KEY = "momento280.demo.db";
let db: Db | null = null;
/** Files added during the visit: stored path -> address of the file in this tab. */
const uploads: Record<string, string> = {};

function load(): Db {
  if (db) return db;
  const seeded = seedDemo(new Date(demoStartedAt()));
  try {
    const raw = window.sessionStorage.getItem(DB_KEY);
    if (raw) {
      db = JSON.parse(raw) as Db;
      return db;
    }
  } catch {
    // Unreadable copy: start from the example data again.
  }
  db = seeded;
  return db;
}

let saving: ReturnType<typeof setTimeout> | undefined;
function save() {
  clearTimeout(saving);
  saving = setTimeout(() => {
    try {
      if (db) window.sessionStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      // Without storage the changes last until the page is reloaded.
    }
  }, 50);
}

/* Files added during the visit are kept in the browser too, so they are still there after a reload. */
const FILES_DB = "momento280-demo-files";
function fileStore(mode: IDBTransactionMode): Promise<IDBObjectStore | null> {
  return new Promise((resolve) => {
    try {
      const open = indexedDB.open(FILES_DB, 1);
      open.onupgradeneeded = () => open.result.createObjectStore("files");
      open.onsuccess = () => resolve(open.result.transaction("files", mode).objectStore("files"));
      open.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
const settled = (req: IDBRequest) =>
  new Promise<void>((resolve) => {
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
  });
async function keepFile(path: string, body: Blob | null) {
  const store = await fileStore("readwrite");
  if (store) await settled(body ? store.put(body, path) : store.delete(path));
}
let restoring: Promise<void> | null = null;
/** Brings back the files of this visit once per page load. */
function restoreFiles(): Promise<void> {
  restoring ??= (async () => {
    const store = await fileStore("readonly");
    if (!store) return;
    await new Promise<void>((resolve) => {
      const cursor = store.openCursor();
      cursor.onerror = () => resolve();
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (!c) return resolve();
        const path = String(c.key);
        if (!uploads[path] && c.value instanceof Blob) uploads[path] = URL.createObjectURL(c.value);
        c.continue();
      };
    });
  })();
  return restoring;
}

onDemoReset(() => {
  clearTimeout(saving);
  db = null;
  restoring = null;
  void fileStore("readwrite").then((store) => store?.clear());
  for (const [path, url] of Object.entries(uploads)) {
    URL.revokeObjectURL(url);
    delete uploads[path];
  }
  try {
    window.sessionStorage.removeItem(DB_KEY);
  } catch {
    // Nothing was stored.
  }
});

const rows = (table: string): Row[] => (load()[table] ??= []);
const clone = <T,>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const nowIso = () => new Date().toISOString();
const same = (a: unknown, b: unknown) =>
  a === b || (a != null && b != null && String(a) === String(b));

/* ---------- Who is looking, and what they may see (mirrors the database's access rules) ---------- */

function me() {
  const role = demoRole();
  return { ...DEMO_USERS[role], role };
}
const isAdmin = () => demoRole() === "admin";

function staff(weddingId: unknown): boolean {
  if (isAdmin()) return true;
  const w = rows("weddings").find((x) => x["id"] === weddingId);
  return demoRole() === "planner" && w?.["planner_id"] === me().id;
}
function access(weddingId: unknown): boolean {
  if (staff(weddingId)) return true;
  return rows("wedding_clients").some(
    (c) => c["wedding_id"] === weddingId && c["user_id"] === me().id,
  );
}
function budgetVisible(weddingId: unknown): boolean {
  if (staff(weddingId)) return true;
  const b = rows("budgets").find((x) => x["wedding_id"] === weddingId);
  return !!b && b["status"] !== "borrador" && access(weddingId);
}
const invoiceVisible = (i: Row | undefined) =>
  !!i && (isAdmin() || (i["status"] !== "borrador" && access(i["budget_id"])));

const TEAM_ONLY = new Set([
  "budget_changes",
  "budget_item_costs",
  "cost_settings",
  "email_templates",
  "invoice_counters",
  "lead_activities",
  "lead_emails",
  "leads",
  "products",
  "prospect_budget_items",
  "prospect_item_costs",
  "prospects",
  "supplier_prices",
  "suppliers",
  "wedding_notes",
  "wedding_suppliers",
]);
const BY_WEDDING = new Set([
  "design_comments",
  "design_modifications",
  "designs",
  "guests",
  "milestones",
  "seating_tables",
  "wedding_billing",
  "wedding_menus",
]);

/** Whether the current point of view may read a row. */
export function demoVisible(table: string, row: Row): boolean {
  if (isAdmin()) return true;
  if (TEAM_ONLY.has(table)) return false;
  if (BY_WEDDING.has(table)) return access(row["wedding_id"]);
  switch (table) {
    case "weddings":
      return access(row["id"]);
    case "allergens":
      return row["wedding_id"] == null || access(row["wedding_id"]);
    case "appointments":
      return row["wedding_id"] != null && access(row["wedding_id"]);
    case "budgets":
    case "budget_items":
      return budgetVisible(row["wedding_id"]);
    case "invoices":
      return invoiceVisible(row);
    case "invoice_items":
      return invoiceVisible(rows("invoices").find((i) => i["id"] === row["invoice_id"]));
    case "notifications":
      return row["user_id"] === me().id;
    case "profiles":
      return row["id"] === me().id;
    case "user_roles":
      return row["user_id"] === me().id;
    case "seating_changes":
    case "wedding_logistics":
      return staff(row["wedding_id"]);
    case "wedding_clients":
      return row["user_id"] === me().id || staff(row["wedding_id"]);
    case "studio_settings":
      return rows("invoices").some((i) => invoiceVisible(i));
    default:
      return false;
  }
}

/* ---------- What the database does by itself around a change ---------- */

function notify(userId: string, type: string, title: string, body: string, entity: string, entityId: string) {
  rows("notifications").push(
    newRow("notifications", { user_id: userId, type, title, body, entity, entity_id: entityId }),
  );
}
const notifyTeam = (type: string, title: string, body: string, entity: string, entityId: string) =>
  notify(DEMO_USERS.admin.id, type, title, body, entity, entityId);

function logSeating(weddingId: unknown, description: string) {
  rows("seating_changes").push(
    newRow("seating_changes", {
      wedding_id: weddingId,
      user_id: me().id,
      user_name: me().name,
      description,
    }),
  );
}
const nameOf = (table: string, id: unknown, fallback: string) =>
  rows(table).find((r) => r["id"] === id)?.["name"] ?? fallback;
const nextPosition = (table: string, col: string, owner: unknown) =>
  rows(table)
    .filter((r) => r[col] === owner)
    .reduce((max, r) => Math.max(max, Number(r["position"]) || 0), 0) + 1;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const MILESTONE_DAYS: Record<string, number> = { guest_list: 15, final_art: 7, delivery: 2 };

function numberInvoice(row: Row) {
  if (row["status"] === "borrador" || row["invoice_number"]) return;
  const yy = String(row["issued_at"] ?? "").slice(2, 4);
  const last = rows("invoices")
    .map((i) => String(i["invoice_number"] ?? ""))
    .filter((n) => n.startsWith(`F${yy}`))
    .reduce((max, n) => Math.max(max, Number(n.slice(3)) || 0), 0);
  row["invoice_number"] = `F${yy}${String(last + 1).padStart(4, "0")}`;
}

let quiet = false;
/** Runs a bulk change without one history line per guest. */
function quietly<T>(run: () => T): T {
  quiet = true;
  try {
    return run();
  } finally {
    quiet = false;
  }
}

function insertRow(table: string, values: Row): Row {
  const row = newRow(table, values);
  const user = me();
  switch (table) {
    case "budget_items": {
      if (!row["position"]) row["position"] = nextPosition(table, "wedding_id", row["wedding_id"]);
      if (!row["category"])
        row["category"] =
          rows("products").find((p) => p["id"] === row["product_id"])?.["category"] ?? "otros";
      if (!rows("budgets").some((b) => b["wedding_id"] === row["wedding_id"]))
        rows("budgets").push(newRow("budgets", { wedding_id: row["wedding_id"] }));
      break;
    }
    case "prospect_budget_items":
      if (!row["position"]) row["position"] = nextPosition(table, "prospect_id", row["prospect_id"]);
      if (!row["category"]) row["category"] = "otros";
      break;
    case "designs":
      row["version"] =
        rows("designs")
          .filter(
            (d) =>
              d["wedding_id"] === row["wedding_id"] &&
              String(d["name"]).toLowerCase() === String(row["name"]).toLowerCase(),
          )
          .reduce((max, d) => Math.max(max, Number(d["version"]) || 0), 0) + 1;
      row["created_by"] = user.id;
      row["file_path"] ??= row["image_path"];
      break;
    case "design_comments":
      row["author_id"] = user.id;
      row["author_name"] = user.name;
      row["author_role"] = user.role;
      break;
    case "design_modifications":
      row["requested_by"] = user.id;
      row["requested_by_name"] = user.name;
      break;
    case "lead_activities": {
      row["author_id"] = user.id;
      row["author_name"] = user.name;
      const lead = rows("leads").find((l) => l["id"] === row["lead_id"]);
      if (lead) lead["last_contact_at"] = row["occurred_at"];
      break;
    }
    case "appointments":
      row["created_by"] ??= user.id;
      break;
    case "wedding_logistics":
      row["updated_by"] = user.id;
      break;
    case "invoices":
      row["invoice_number"] = null;
      numberInvoice(row);
      break;
    case "guests":
      if (!quiet)
        logSeating(
          row["wedding_id"],
          `Añadió a ${row["full_name"]} en ${nameOf("seating_tables", row["table_id"], "sin mesa")}`,
        );
      break;
    case "seating_tables":
      if (!quiet) logSeating(row["wedding_id"], `Creó la mesa ${row["name"]}`);
      break;
  }
  rows(table).push(row);
  if (table === "weddings") {
    const date = String(row["wedding_date"]);
    const auto: [string, string][] = [
      ["Recibir listado de invitados", "guest_list"],
      ["Artes finales listos", "final_art"],
      ["Entrega de material", "delivery"],
    ];
    for (const [title, auto_key] of auto)
      rows("milestones").push(
        newRow("milestones", {
          wedding_id: row["id"],
          title,
          due_date: addDays(date, -(MILESTONE_DAYS[auto_key] ?? 0)),
          auto_key,
        }),
      );
    rows("budgets").push(newRow("budgets", { wedding_id: row["id"] }));
    rows("wedding_notes").push(newRow("wedding_notes", { wedding_id: row["id"] }));
    ["Normal", "Vegetariano", "Vegano", "Celíaco", "Otro"].forEach((name, i) =>
      rows("wedding_menus").push(
        newRow("wedding_menus", { wedding_id: row["id"], name, position: i + 1 }),
      ),
    );
  }
  return row;
}

function updateRow(table: string, row: Row, patch: Row) {
  const old = { ...row };
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) row[k] = v;
  const changed = (col: string) => !same(old[col], row[col]) && old[col] !== row[col];
  switch (table) {
    case "weddings":
      if (changed("wedding_date"))
        for (const m of rows("milestones"))
          if (m["wedding_id"] === row["id"] && m["auto_key"])
            m["due_date"] = addDays(
              String(row["wedding_date"]),
              -(MILESTONE_DAYS[String(m["auto_key"])] ?? 2),
            );
      break;
    case "leads":
      if (changed("status")) row["status_changed_at"] = nowIso();
      break;
    case "prospects":
      if (changed("status")) {
        row["status_changed_at"] = nowIso();
        if (row["status"] === "aceptado") row["accepted_at"] ??= nowIso();
      }
      break;
    case "budgets":
      if (changed("status")) {
        if (row["status"] === "enviado") row["sent_at"] = nowIso();
        if (row["status"] === "aceptado") row["accepted_at"] ??= nowIso();
      }
      break;
    case "invoices":
      numberInvoice(row);
      break;
    case "wedding_logistics":
      row["updated_by"] = me().id;
      row["updated_at"] = nowIso();
      break;
    case "guests":
      if (quiet) break;
      if (changed("table_id"))
        logSeating(
          row["wedding_id"],
          `Movió a ${row["full_name"]} de ${nameOf("seating_tables", old["table_id"], "sin mesa")} a ${nameOf("seating_tables", row["table_id"], "sin mesa")}`,
        );
      if (changed("menu_id"))
        logSeating(
          row["wedding_id"],
          `Cambió el menú de ${row["full_name"]}: ${nameOf("wedding_menus", old["menu_id"], "sin menú")} → ${nameOf("wedding_menus", row["menu_id"], "sin menú")}`,
        );
      if (changed("full_name"))
        logSeating(row["wedding_id"], `Renombró a ${old["full_name"]} como ${row["full_name"]}`);
      break;
  }
}

function deleteRow(table: string, row: Row) {
  const list = rows(table);
  const at = list.indexOf(row);
  if (at < 0) return;
  list.splice(at, 1);
  if (!quiet && table === "guests") logSeating(row["wedding_id"], `Quitó a ${row["full_name"]}`);
  if (!quiet && table === "seating_tables")
    logSeating(row["wedding_id"], `Eliminó la mesa ${row["name"]}`);
  for (const fk of FKS) {
    if (fk.to !== table) continue;
    const key = row[fk.toCol];
    for (const child of rows(fk.from).filter((r) => r[fk.col] === key)) {
      if (fk.del === "cascade") quietly(() => deleteRow(fk.from, child));
      else child[fk.col] = null;
    }
  }
}

/* ---------- Reading: the subset of the query language the app uses ---------- */

type Embed = { alias: string; table: string; inner: boolean; cols: string };

function splitTop(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function parseSelect(cols: string): { all: boolean; plain: string[]; embeds: Embed[] } {
  const out = { all: false, plain: [] as string[], embeds: [] as Embed[] };
  for (const part of splitTop(cols)) {
    const m = /^(?:(\w+):)?(\w+)(?:!(\w+))?\((.*)\)$/s.exec(part);
    if (m) {
      const table = m[2] ?? "";
      out.embeds.push({ alias: m[1] ?? table, table, inner: m[3] === "inner", cols: m[4] ?? "*" });
    } else if (part === "*") out.all = true;
    else out.plain.push(part);
  }
  return out;
}

function shape(table: string, row: Row, cols: string): Row {
  const sel = parseSelect(cols);
  const out: Row = {};
  if (sel.all) Object.assign(out, row);
  for (const c of sel.plain) out[c] = row[c] ?? null;
  for (const e of sel.embeds) {
    const one = FKS.find((f) => f.from === table && f.to === e.table);
    const many = FKS.find((f) => f.from === e.table && f.to === table);
    if (one) {
      const target = rows(e.table).find((r) => r[one.toCol] === row[one.col]);
      out[e.alias] = target ? shape(e.table, target, e.cols) : null;
    } else if (many) {
      out[e.alias] = rows(e.table)
        .filter((r) => r[many.col] === row[many.toCol])
        .map((r) => shape(e.table, r, e.cols));
    } else out[e.alias] = null;
  }
  return out;
}

const at = (row: Row, path: string): unknown =>
  path.split(".").reduce<any>((v, k) => (v == null ? v : v[k]), row);
const lessThan = (a: any, b: any) => a != null && b != null && a < b;

function test(op: string, value: unknown, wanted: unknown): boolean {
  switch (op) {
    case "eq":
      return same(value, wanted);
    case "neq":
      return !same(value, wanted);
    case "is":
      return wanted === null || wanted === "null" ? value == null : value === wanted;
    case "in": {
      const list = Array.isArray(wanted)
        ? wanted
        : String(wanted).replace(/^\(|\)$/g, "").split(",");
      return list.some((w) => same(value, w));
    }
    case "gt":
      return lessThan(wanted, value);
    case "gte":
      return lessThan(wanted, value) || same(value, wanted);
    case "lt":
      return lessThan(value, wanted);
    case "lte":
      return lessThan(value, wanted) || same(value, wanted);
    default:
      return true;
  }
}

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private cols = "*";
  private returning = false;
  private payload: any;
  private conflict: string[] = [];
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private max: number | null = null;
  private one: "single" | "maybe" | null = null;

  constructor(private readonly table: string) {}

  select(cols = "*") {
    this.cols = cols;
    if (this.op !== "select") this.returning = true;
    return this;
  }
  insert(values: any) {
    this.op = "insert";
    this.payload = values;
    return this;
  }
  update(values: any) {
    this.op = "update";
    this.payload = values;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  upsert(values: any, options?: { onConflict?: string }) {
    this.op = "upsert";
    this.payload = values;
    this.conflict = options?.onConflict
      ? options.onConflict.split(",").map((c) => c.trim())
      : (PRIMARY_KEYS[this.table] ?? ["id"]);
    return this;
  }
  private where(col: string, op: string, wanted: unknown) {
    this.filters.push((r) => test(op, at(r, col), wanted));
    return this;
  }
  eq(col: string, v: unknown) {
    return this.where(col, "eq", v);
  }
  neq(col: string, v: unknown) {
    return this.where(col, "neq", v);
  }
  is(col: string, v: unknown) {
    return this.where(col, "is", v);
  }
  in(col: string, v: unknown[]) {
    return this.where(col, "in", v);
  }
  gt(col: string, v: unknown) {
    return this.where(col, "gt", v);
  }
  gte(col: string, v: unknown) {
    return this.where(col, "gte", v);
  }
  lt(col: string, v: unknown) {
    return this.where(col, "lt", v);
  }
  lte(col: string, v: unknown) {
    return this.where(col, "lte", v);
  }
  filter(col: string, op: string, v: unknown) {
    return this.where(col, op, v);
  }
  not(col: string, op: string, v: unknown) {
    this.filters.push((r) => !test(op, at(r, col), v));
    return this;
  }
  match(values: Row) {
    for (const [k, v] of Object.entries(values)) this.where(k, "eq", v);
    return this;
  }
  /** `a.is.null,b.eq.x`: any of the comma-separated conditions. */
  or(conditions: string) {
    const tests = splitTop(conditions).map((c) => {
      const [col = "", op = "eq", ...rest] = c.split(".");
      const wanted = rest.join(".");
      return (r: Row) => test(op, at(r, col), wanted === "null" ? null : wanted);
    });
    this.filters.push((r) => tests.some((t) => t(r)));
    return this;
  }
  order(col: string, options?: { ascending?: boolean }) {
    this.orders.push({ col, asc: options?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }

  private matching(): Row[] {
    return rows(this.table).filter(
      (r) => demoVisible(this.table, r) && this.filters.every((f) => f(r)),
    );
  }

  private run(): Result {
    let found: Row[];
    if (this.op === "select") {
      const sel = parseSelect(this.cols);
      // Filters may name columns the caller did not ask for, so they run on the whole row.
      found = rows(this.table)
        .filter((r) => demoVisible(this.table, r))
        .map((r) => ({ raw: r, full: { ...r, ...shape(this.table, r, this.cols) } }))
        .filter(({ full }) => sel.embeds.every((e) => !e.inner || full[e.alias] != null))
        .filter(({ full }) => this.filters.every((f) => f(full)))
        .map(({ raw }) => raw);
    } else if (this.op === "insert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      found = list.map((v: Row) => insertRow(this.table, v));
    } else if (this.op === "upsert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      found = list.map((v: Row) => {
        const existing = rows(this.table).find((r) =>
          this.conflict.every((c) => v[c] != null && same(r[c], v[c])),
        );
        if (!existing) return insertRow(this.table, v);
        updateRow(this.table, existing, v);
        return existing;
      });
    } else if (this.op === "update") {
      if (this.table === "studio_settings" || this.table === "cost_settings")
        return fail("Los ajustes del estudio no se pueden cambiar en modo demo.");
      found = this.matching();
      for (const r of found) updateRow(this.table, r, this.payload as Row);
    } else {
      found = this.matching();
      for (const r of found) deleteRow(this.table, r);
    }
    if (this.op !== "select") {
      save();
      if (!this.returning) return ok(null);
    }
    const sorted = [...found];
    for (const o of [...this.orders].reverse())
      sorted.sort((a, b) => {
        const x = a[o.col];
        const y = b[o.col];
        const cmp = x == null ? (y == null ? 0 : 1) : y == null ? -1 : x < y ? -1 : x > y ? 1 : 0;
        return o.asc ? cmp : -cmp;
      });
    const limited = this.max == null ? sorted : sorted.slice(0, this.max);
    const data = clone(limited.map((r) => shape(this.table, r, this.cols)));
    if (!this.one) return ok(data);
    if (data.length === 1) return ok(data[0]);
    if (data.length === 0 && this.one === "maybe") return ok(null);
    return fail("No se ha encontrado exactamente una fila.");
  }

  then<A = Result, B = never>(
    resolve?: ((value: Result) => A | PromiseLike<A>) | null,
    reject?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return new Promise<Result>((done) => {
      try {
        done(this.run());
      } catch (e) {
        done(fail(e instanceof Error ? e.message : "Error"));
      }
    }).then(resolve, reject);
  }
}

const ok = (data: any): Result => ({ data, error: null, count: null, status: 200 });
const fail = (message: string): Result => ({ data: null, error: { message }, count: null, status: 400 });

/* ---------- The database functions the app calls ---------- */

const find = (table: string, id: unknown) => rows(table).find((r) => r["id"] === id);
function must(table: string, id: unknown, message: string): Row {
  const row = find(table, id);
  if (!row) throw new Error(message);
  return row;
}
const CATEGORIES = ["welcome", "seating_plan", "minutas", "meseros", "senalizacion", "otros"];
const clampNumber = (v: unknown, min: number, max: number, fallback: number) =>
  Math.max(min, Math.min(max, Number.isFinite(Number(v)) && v != null ? Number(v) : fallback));

function importLines(table: string, ownerCol: string, owner: unknown, list: Row[], replace: boolean) {
  if (replace)
    for (const r of rows(table).filter((x) => x[ownerCol] === owner)) deleteRow(table, r);
  let n = 0;
  for (const r of list) {
    const name = String(r["name"] ?? "").trim().slice(0, 300);
    if (!name) continue;
    insertRow(table, {
      [ownerCol]: owner,
      name,
      category: CATEGORIES.includes(String(r["category"])) ? r["category"] : "otros",
      quantity: Math.round(clampNumber(r["quantity"], 1, 100000, 1)),
      unit_price: clampNumber(r["unit_price"], 0, 10000000, 0),
    });
    n++;
  }
  return n;
}

function reorder(table: string, ownerCol: string, owner: unknown, ids: string[]) {
  ids.forEach((id, i) => {
    const row = find(table, id);
    if (row && row[ownerCol] === owner) row["position"] = i + 1;
  });
}

const prospectByToken = (token: unknown) =>
  rows("prospects").find((p) => p["public_token"] === token);

/** Whether a public budget link belongs to an example prospect of the running demo. */
export const demoHasToken = (token: string) => !!prospectByToken(token);

const RPC: Record<string, (a: Row) => unknown> = {
  has_role: (a) => a["_role"] === demoRole(),
  generate_reminders: () => null,
  create_wedding_request: (a) => {
    const name = String(a["_name"] ?? "").trim();
    if (!name || !a["_wedding_date"])
      throw new Error("Faltan los nombres de los novios o la fecha de la boda");
    const { files: _files, ...briefing } = (a["_briefing"] ?? {}) as Row;
    const w = insertRow("weddings", {
      name: name.slice(0, 200),
      wedding_date: a["_wedding_date"],
      guests: a["_guests"] ?? null,
      venue: String(a["_venue"] ?? "").trim() || null,
      planner_id: me().id,
      briefing,
      planner_notes: String(a["_planner_notes"] ?? "").trim() || null,
    });
    notifyTeam(
      "wedding_request",
      `Nueva petición de boda: ${w["name"]}`,
      `${me().name} ha creado la boda con su briefing y espera presupuesto.`,
      "wedding",
      w["id"],
    );
    return w["id"];
  },
  add_briefing_files: (a) => {
    const w = must("weddings", a["_wedding_id"], "Boda no encontrada");
    w["moodboard"] = [...(w["moodboard"] ?? []), ...((a["_moodboard"] as string[]) ?? [])];
    const briefing = (w["briefing"] ?? {}) as Row;
    w["briefing"] = {
      ...briefing,
      files: [...((briefing["files"] as string[]) ?? []), ...((a["_files"] as string[]) ?? [])],
    };
    return null;
  },
  convert_prospect_to_wedding: (a) => {
    const p = must("prospects", a["_prospect_id"], "Prospecto no encontrado");
    if (p["wedding_id"]) throw new Error("Este prospecto ya se convirtió en boda");
    const name = String(a["_name"] ?? "").trim();
    if (!name || !a["_wedding_date"]) throw new Error("Faltan el nombre o la fecha de la boda");
    const w = insertRow("weddings", {
      name,
      wedding_date: a["_wedding_date"],
      guests: a["_guests"] ?? null,
      status: "presupuesto_aceptado",
      venue: p["venue"] || null,
    });
    const lines = rows("prospect_budget_items")
      .filter((i) => i["prospect_id"] === p["id"])
      .sort((x, y) => x["position"] - y["position"]);
    lines.forEach((l, i) => {
      const item = insertRow("budget_items", {
        wedding_id: w["id"],
        name: l["name"],
        category: l["category"],
        description: l["description"],
        quantity: l["quantity"],
        unit_price: l["unit_price"],
        rejected: l["rejected"],
        position: i + 1,
      });
      for (const c of rows("prospect_item_costs").filter((x) => x["prospect_item_id"] === l["id"])) {
        const { id: _id, prospect_item_id: _owner, created_at: _c, updated_at: _u, ...cost } = c;
        insertRow("budget_item_costs", { ...cost, budget_item_id: item["id"] });
      }
    });
    const notes = rows("wedding_notes").find((n) => n["wedding_id"] === w["id"]);
    if (notes)
      notes["notes"] = [
        `Contacto: ${[p["contact_name"], p["contact_email"], p["contact_phone"]].filter(Boolean).join(" · ")}`,
        p["venue"] ? `Lugar: ${p["venue"]}` : "",
        p["notes"],
      ]
        .filter(Boolean)
        .join("\n");
    updateRow("prospects", p, { status: "aceptado", wedding_id: w["id"] });
    return w["id"];
  },
  create_invoice: (a) => {
    const wid = a["_wedding_id"];
    const b = rows("budgets").find((x) => x["wedding_id"] === wid);
    if (!b || !["aceptado", "pagado_75", "pagado_100"].includes(b["status"]))
      throw new Error("El presupuesto no está aceptado");
    const client = String(a["_client_name"] ?? "").trim();
    if (!client) throw new Error("Falta el nombre del cliente");
    const inv = insertRow("invoices", {
      budget_id: wid,
      client_name: client,
      client_nif: String(a["_client_nif"] ?? "").trim(),
      client_address: String(a["_client_address"] ?? "").trim(),
      issued_at: a["_issued_at"] || undefined,
      due_at: a["_due_at"] ?? null,
      iva_included: a["_iva_included"] ?? true,
      notes: String(a["_notes"] ?? "").trim() || null,
    });
    rows("budget_items")
      .filter((i) => i["wedding_id"] === wid && !i["rejected"])
      .sort((x, y) => x["position"] - y["position"])
      .forEach((i, n) =>
        insertRow("invoice_items", {
          invoice_id: inv["id"],
          name: i["name"],
          description: i["description"],
          category: i["category"] ?? "otros",
          quantity: i["quantity"],
          unit_price: i["unit_price"],
          position: n + 1,
        }),
      );
    return inv["id"];
  },
  delete_all_guests: (a) => {
    const wid = a["_wedding_id"];
    const guests = rows("guests").filter((g) => g["wedding_id"] === wid);
    const tables = a["_remove_tables"]
      ? rows("seating_tables").filter((t) => t["wedding_id"] === wid)
      : [];
    quietly(() => {
      for (const g of guests) deleteRow("guests", g);
      for (const t of tables) deleteRow("seating_tables", t);
    });
    if (guests.length || tables.length)
      logSeating(
        wid,
        `Eliminó todos los invitados (${guests.length})${tables.length ? ` y las mesas (${tables.length})` : ""}`,
      );
    return guests.length;
  },
  delete_wedding: (a) => {
    const w = must("weddings", a["_wedding_id"], "Boda no encontrada");
    quietly(() => deleteRow("weddings", w));
    const list = rows("notifications");
    for (const n of list.filter((x) => x["entity_id"] === w["id"])) list.splice(list.indexOf(n), 1);
    return null;
  },
  get_prospect_by_token: (a) => {
    const p = prospectByToken(a["p_token"]);
    if (!p) return null;
    if (p["status"] === "rechazado") return { unavailable: true };
    return {
      unavailable: false,
      contact_name: p["contact_name"],
      wedding_date: p["wedding_date"],
      venue: p["venue"],
      status: p["status"],
      accepted_at: p["accepted_at"],
      vat_percentage: p["vat_percentage"],
      items: rows("prospect_budget_items")
        .filter((i) => i["prospect_id"] === p["id"])
        .sort((x, y) => x["position"] - y["position"])
        .map(({ id, category, name, description, quantity, unit_price, rejected }) => ({
          id,
          category,
          name,
          description,
          quantity,
          unit_price,
          rejected,
        })),
    };
  },
  mark_prospect_viewed: (a) => {
    const p = prospectByToken(a["p_token"]);
    // As in the real app, the team looking at its own link does not count as the client seeing it.
    if (p && !isAdmin()) p["budget_viewed_at"] = nowIso();
    return null;
  },
  strike_prospect_item: (a) => {
    const p = prospectByToken(a["p_token"]);
    const item = find("prospect_budget_items", a["item_id"]);
    if (!p || !item || item["prospect_id"] !== p["id"] || p["status"] === "aceptado")
      throw new Error("Este presupuesto ya no se puede cambiar");
    item["rejected"] = !!a["struck"];
    return null;
  },
  accept_prospect_budget: (a) => {
    const p = prospectByToken(a["p_token"]);
    if (!p || p["status"] === "rechazado") throw new Error("Este presupuesto ya no está disponible");
    if (p["status"] === "aceptado") return null;
    updateRow("prospects", p, { status: "aceptado" });
    notifyTeam(
      "prospect_accepted",
      `${p["contact_name"]} ha aceptado su presupuesto`,
      "Lo ha aceptado desde el enlace público. Ya puedes convertirlo en boda.",
      "prospect",
      p["id"],
    );
    return null;
  },
  import_budget_items: (a) => {
    const wid = a["_wedding_id"];
    must("weddings", wid, "Boda no encontrada");
    const n = importLines("budget_items", "wedding_id", wid, (a["_rows"] as Row[]) ?? [], !!a["_replace"]);
    const b = rows("budgets").find((x) => x["wedding_id"] === wid);
    if (b && a["_file_path"]) {
      b["source_file_path"] = a["_file_path"];
      b["source_file_name"] = String(a["_file_name"] ?? "").slice(0, 200);
    }
    return n;
  },
  import_prospect_items: (a) => {
    must("prospects", a["_prospect_id"], "Prospecto no encontrado");
    return importLines(
      "prospect_budget_items",
      "prospect_id",
      a["_prospect_id"],
      (a["_rows"] as Row[]) ?? [],
      !!a["_replace"],
    );
  },
  import_guests: (a) => {
    const wid = a["_wedding_id"];
    const byName = (table: string, name: string) =>
      rows(table).find(
        (r) => r["wedding_id"] === wid && String(r["name"]).toLowerCase() === name.toLowerCase(),
      );
    const firstMenu = rows("wedding_menus")
      .filter((m) => m["wedding_id"] === wid)
      .sort((x, y) => x["position"] - y["position"])[0];
    const known = new Set(
      rows("allergens")
        .filter((x) => x["wedding_id"] == null || x["wedding_id"] === wid)
        .map((x) => x["id"]),
    );
    let n = 0;
    quietly(() => {
      for (const r of (a["_rows"] as Row[]) ?? []) {
        const full_name = String(r["full_name"] ?? "").trim().slice(0, 200);
        if (!full_name) continue;
        const tableName = String(r["table"] ?? "").trim().slice(0, 80);
        const table = tableName
          ? (byName("seating_tables", tableName) ??
            insertRow("seating_tables", {
              wedding_id: wid,
              name: tableName,
              position: nextPosition("seating_tables", "wedding_id", wid),
            }))
          : null;
        const menuName = String(r["menu"] ?? "").trim().slice(0, 80);
        const menu = menuName
          ? (byName("wedding_menus", menuName) ??
            insertRow("wedding_menus", {
              wedding_id: wid,
              name: menuName,
              position: nextPosition("wedding_menus", "wedding_id", wid),
            }))
          : firstMenu;
        insertRow("guests", {
          wedding_id: wid,
          table_id: table?.["id"] ?? null,
          full_name,
          menu_id: menu?.["id"] ?? null,
          allergen_ids: ((r["allergen_ids"] as string[]) ?? []).filter((id) => known.has(id)),
          allergies: String(r["allergies"] ?? "").trim().slice(0, 300) || null,
          notes: String(r["notes"] ?? "").trim().slice(0, 500) || null,
        });
        n++;
      }
    });
    if (n > 0) {
      logSeating(wid, `Importó ${n} invitados desde un archivo`);
      if (!isAdmin())
        notifyTeam(
          "guests_imported",
          "Lista de invitados importada",
          `${me().name} ha importado ${n} invitados en ${nameOf("weddings", wid, "la boda")}.`,
          "wedding",
          String(wid),
        );
    }
    return n;
  },
  reorder_budget_items: (a) => {
    reorder("budget_items", "wedding_id", a["_wedding_id"], (a["_ids"] as string[]) ?? []);
    return null;
  },
  reorder_prospect_items: (a) => {
    reorder("prospect_budget_items", "prospect_id", a["_prospect_id"], (a["_ids"] as string[]) ?? []);
    return null;
  },
  set_budget_item_quantity: (a) => {
    const item = must("budget_items", a["_item_id"], "Línea no encontrada");
    const quantity = Math.round(Number(a["_quantity"]));
    if (!(quantity >= 1)) throw new Error("Cantidad no válida");
    const description = `${item["name"]}: cantidad de ${item["quantity"]} a ${quantity}`;
    item["quantity"] = quantity;
    rows("budget_changes").push(
      newRow("budget_changes", {
        wedding_id: item["wedding_id"],
        user_id: me().id,
        user_name: me().name,
        description,
      }),
    );
    notifyTeam(
      "budget_quantity",
      `Cambio de cantidad en ${nameOf("weddings", item["wedding_id"], "una boda")}`,
      `${me().name} · ${description}`,
      "wedding",
      item["wedding_id"],
    );
    return null;
  },
  set_budget_item_rejected: (a) => {
    must("budget_items", a["_item_id"], "Línea no encontrada")["rejected"] = !!a["_rejected"];
    return null;
  },
  set_couple_photo: (a) => {
    must("weddings", a["_wedding_id"], "Boda no encontrada")["couple_photo_path"] = a["_path"] ?? null;
    return null;
  },
  set_design_status: (a) => {
    const d = must("designs", a["_design_id"], "No tienes acceso a este diseño");
    d["status"] = a["_status"];
    if (!isAdmin())
      notifyTeam(
        "design_status",
        a["_status"] === "aprobado" ? "Diseño aprobado" : "Cambios solicitados en un diseño",
        `${me().name} · ${d["name"]} v${d["version"]} · ${nameOf("weddings", d["wedding_id"], "")}`,
        "wedding",
        d["wedding_id"],
      );
    return null;
  },
};

/* ---------- Actions that send a real email in the app: here they only change the example data ---------- */

export function demoSendProspectBudget(prospectId: string): string {
  const p = must("prospects", prospectId, "Prospecto no encontrado");
  updateRow("prospects", p, {
    status: p["status"] === "aceptado" ? "aceptado" : "presupuesto_enviado",
    sent_at: nowIso(),
    first_reminder_sent_at: null,
    second_reminder_sent_at: null,
  });
  save();
  return String(p["contact_email"] ?? "");
}

export function demoSendProspectReminder(prospectId: string): string {
  const p = must("prospects", prospectId, "Prospecto no encontrado");
  if (!p["first_reminder_sent_at"])
    updateRow("prospects", p, { first_reminder_sent_at: nowIso(), status: "seguimiento" });
  else updateRow("prospects", p, { second_reminder_sent_at: nowIso() });
  save();
  return String(p["contact_email"] ?? "");
}

export function demoSaveUser(d: {
  id: string | null;
  full_name: string;
  email?: string;
  phone: string;
  role: string;
}): void {
  const existing = d.id ? find("profiles", d.id) : undefined;
  if (existing) {
    existing["full_name"] = d.full_name.trim();
    existing["phone"] = d.phone.trim() || null;
    const role = rows("user_roles").find((r) => r["user_id"] === existing["id"]);
    if (role && role["role"] !== "admin") role["role"] = d.role;
  } else {
    const profile = insertRow("profiles", {
      full_name: d.full_name.trim(),
      email: (d.email ?? "").trim(),
      phone: d.phone.trim() || null,
    });
    insertRow("user_roles", { user_id: profile["id"], role: d.role });
  }
  save();
}

/** Whether the demo holds something to show or download for a stored path. */
export const demoHasFile = (path: string) => !!(uploads[path] ?? DEMO_FILES[path]);

/* ---------- The client ---------- */

type RealClient = { rpc: (name: string, args?: Row) => PromiseLike<any> };
const TOKEN_RPCS = new Set([
  "get_prospect_by_token",
  "mark_prospect_viewed",
  "strike_prospect_item",
  "accept_prospect_budget",
]);

function storageBucket() {
  load();
  const url = (path: string) => uploads[path] ?? DEMO_FILES[path] ?? "";
  const known = () => [...Object.keys(DEMO_FILES), ...Object.keys(uploads)];
  return {
    createSignedUrls: async (paths: string[]) => (await restoreFiles(), {
      data: paths.map((path) => ({ path, signedUrl: url(path), error: null })),
      error: null,
    }),
    createSignedUrl: async (path: string) =>
      (await restoreFiles(), url(path))
        ? { data: { signedUrl: url(path) }, error: null }
        : { data: null, error: { message: "Archivo de ejemplo sin contenido" } },
    upload: async (path: string, body: Blob) => {
      uploads[path] = URL.createObjectURL(body);
      await keepFile(path, body);
      return { data: { path }, error: null };
    },
    copy: async (from: string, to: string) => {
      await restoreFiles();
      if (url(from)) uploads[to] = url(from);
      return { data: { path: to }, error: null };
    },
    remove: async (paths: string[]) => {
      for (const p of paths) {
        delete uploads[p];
        await keepFile(p, null);
      }
      return { data: [], error: null };
    },
    list: async (folder: string) => {
      await restoreFiles();
      const names = new Map<string, boolean>();
      for (const p of known()) {
        if (!p.startsWith(`${folder}/`)) continue;
        const [name = "", ...rest] = p.slice(folder.length + 1).split("/");
        names.set(name, rest.length === 0);
      }
      return {
        data: [...names].map(([name, isFile]) => ({ name, id: isFile ? name : null })),
        error: null,
      };
    },
  };
}

/** The demo's database client. `real` answers public budget links that are not part of the demo. */
export function createDemoClient(real: RealClient) {
  const user = () => ({ id: me().id, email: me().email });
  const channel = {
    on: () => channel,
    subscribe: () => channel,
    unsubscribe: async () => "ok",
    // The real client may be asked to drop this stand-in once the demo has ended.
    teardown: () => undefined,
    topic: "demo",
  };
  return {
    from: (table: string) => new Query(table),
    rpc: (name: string, args: Row = {}) => {
      if (TOKEN_RPCS.has(name) && !prospectByToken(args["p_token"])) return real.rpc(name, args);
      return Promise.resolve().then((): Result => {
        const fn = RPC[name];
        if (!fn) return fail("No disponible en modo demo.");
        try {
          const data = fn(args);
          save();
          return ok(clone(data) ?? null);
        } catch (e) {
          return fail(e instanceof Error ? e.message : "Error");
        }
      });
    },
    storage: { from: () => storageBucket() },
    auth: {
      getUser: async () => ({ data: { user: user() }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      signOut: async () => {
        exitDemo();
        return { error: null };
      },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
    },
    channel: () => channel,
    removeChannel: async () => "ok",
  };
}
