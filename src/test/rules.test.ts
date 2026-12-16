import { describe, expect, it } from "vitest";
import {
  HOUR_RATE,
  budgetTotal,
  daysWithoutActivity,
  followupEmailDue,
  isStaleLead,
  itemCostTotal,
  madridHour,
  marginEur,
  marginPct,
  marginTone,
  marginsByGroup,
  renderTemplate,
} from "@/lib/rules";

const now = new Date("2026-12-09T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();

describe("lead inactivity", () => {
  it("counts days from the last contact, or from entry when there is none", () => {
    expect(daysWithoutActivity({ last_contact_at: daysAgo(5), created_at: daysAgo(9) }, now)).toBe(5);
    expect(daysWithoutActivity({ last_contact_at: null, created_at: daysAgo(2) }, now)).toBe(2);
  });

  it("flags a lead only after more than 3 days without activity", () => {
    const lead = (d: number) => ({ status: "nuevo", last_contact_at: null, created_at: daysAgo(d) });
    expect(isStaleLead(lead(3), now)).toBe(false);
    expect(isStaleLead(lead(4), now)).toBe(true);
  });

  it("never flags accepted or discarded leads", () => {
    expect(isStaleLead({ status: "aceptado", last_contact_at: null, created_at: daysAgo(30) }, now)).toBe(false);
    expect(isStaleLead({ status: "descartado", last_contact_at: null, created_at: daysAgo(30) }, now)).toBe(false);
  });
});

describe("budget total", () => {
  it("sums quantity times unit price for every line", () => {
    expect(
      budgetTotal([
        { quantity: 1, unit_price: 180 },
        { quantity: 80, unit_price: 3.5 },
        { quantity: 9, unit_price: 14 },
      ]),
    ).toBe(586);
    expect(budgetTotal([])).toBe(0);
  });
});

describe("email template variables", () => {
  it("replaces [nombre] and [fecha_boda]", () => {
    expect(renderTemplate("Hola [nombre], boda del [fecha_boda]", { nombre: "Elena", fecha_boda: "2027-05-08" })).toBe(
      "Hola Elena, boda del 8 de mayo de 2027",
    );
  });
});

describe("automatic lead emails", () => {
  const lead = (d: number, status = "nuevo", email: string | null = "a@b.com") => ({
    status,
    email,
    last_contact_at: null,
    created_at: daysAgo(d),
  });

  it("sends the first contact email after 3 days without activity", () => {
    expect(followupEmailDue(lead(2), [], now)).toBe(null);
    expect(followupEmailDue(lead(3), [], now)).toBe("primer_contacto");
  });

  it("sends the reminder after 7 days without activity", () => {
    expect(followupEmailDue(lead(6), ["primer_contacto"], now)).toBe(null);
    expect(followupEmailDue(lead(7), ["primer_contacto"], now)).toBe("recordatorio");
  });

  it("never sends the same email twice to a lead", () => {
    expect(followupEmailDue(lead(4), ["primer_contacto"], now)).toBe(null);
    expect(followupEmailDue(lead(9), ["primer_contacto", "recordatorio"], now)).toBe(null);
  });

  it("skips accepted or discarded leads and leads without email", () => {
    expect(followupEmailDue(lead(8, "aceptado"), [], now)).toBe(null);
    expect(followupEmailDue(lead(8, "descartado"), [], now)).toBe(null);
    expect(followupEmailDue(lead(8, "contactado", null), [], now)).toBe(null);
  });

  it("knows when it is 9:00 in Spain, winter and summer", () => {
    expect(madridHour(new Date("2026-12-09T08:00:30Z"))).toBe(9);
    expect(madridHour(new Date("2026-07-01T07:00:30Z"))).toBe(9);
    expect(madridHour(new Date("2026-07-01T08:00:30Z"))).toBe(10);
  });
});

describe("costs and margins", () => {
  it("charges Momento280 hours at 60 € per hour", () => {
    expect(HOUR_RATE).toBe(60);
    expect(itemCostTotal([{ quantity: 2.5, unit_price: HOUR_RATE }])).toBe(150);
  });

  it("sums quantity times unit price for every cost", () => {
    expect(itemCostTotal([{ quantity: 2, unit_price: 60 }, { quantity: 3, unit_price: 12.5 }])).toBe(157.5);
    expect(itemCostTotal([])).toBe(0);
  });

  it("computes the margin in € and in % of the client price", () => {
    expect(marginEur(400, 250)).toBe(150);
    expect(marginPct(400, 250)).toBe(37.5);
    expect(marginPct(0, 50)).toBe(0);
  });

  it("is green above 30 %, yellow from 20 % to 30 % and red below 20 %", () => {
    expect(marginTone(30.1)).toBe("green");
    expect(marginTone(30)).toBe("yellow");
    expect(marginTone(20)).toBe("yellow");
    expect(marginTone(19.9)).toBe("red");
    expect(marginTone(-5)).toBe("red");
  });

  it("gives each wedding its margin and leaves out weddings without costs", () => {
    const items = [
      { id: "a", wedding_id: "w1", quantity: 1, unit_price: 300 },
      { id: "b", wedding_id: "w1", quantity: 2, unit_price: 50 },
      { id: "c", wedding_id: "w2", quantity: 1, unit_price: 200 },
    ];
    const costs = [
      { budget_item_id: "a", quantity: 2, unit_price: 60 },
      { budget_item_id: "a", quantity: 1, unit_price: 80 },
    ];
    const byWedding = marginsByGroup(items, costs, (i) => i.wedding_id);
    expect(byWedding.get("w1")).toEqual({ pvp: 400, cost: 200, margin: 200, pct: 50 });
    expect(byWedding.has("w2")).toBe(false);
  });
});

import {
  SEATING_LOCK_DAYS,
  allergenSummary,
  appointmentReminderDue,
  canEditSeating,
  guessGuestColumns,
  guestExportRows,
  menuSummary,
  normalizeTableName,
  parseGuestLine,
  splitAllergies,
} from "@/lib/rules";

describe("seating lock", () => {
  const today = new Date(2027, 4, 10, 12);
  it("locks planners and couples at 5 days or fewer, never the team", () => {
    expect(SEATING_LOCK_DAYS).toBe(5);
    expect(canEditSeating("planner", "2027-05-16", today)).toBe(true);
    expect(canEditSeating("planner", "2027-05-15", today)).toBe(false);
    expect(canEditSeating("cliente", "2027-05-12", today)).toBe(false);
    expect(canEditSeating("cliente", "2027-05-16", today)).toBe(true);
    expect(canEditSeating("admin", "2027-05-11", today)).toBe(true);
  });
});

describe("guest import", () => {
  it("finds the columns of the template", () => {
    expect(guessGuestColumns(["Nombre completo", "Mesa", "Menú (Normal/Vegetariano/Vegano/Celíaco/Otro)", "Alergias", "Notas"])).toEqual({
      full_name: 0, table: 1, menu: 2, allergies: 3, notes: 4,
    });
    expect(guessGuestColumns(["Columna A", "Grupo"])).toEqual({ table: 1 });
  });
  it("reads a free-text line", () => {
    expect(parseGuestLine("Ana Ruiz - Mesa 3 - Menú vegetariano")).toEqual({ full_name: "Ana Ruiz", table: "Mesa 3", menu: "vegetariano", allergies: "", notes: "" });
    expect(parseGuestLine("2. Pau Soler – mesa 12 – Alergia: gluten")?.allergies).toBe("gluten");
    expect(parseGuestLine("   ")).toBeNull();
    expect(parseGuestLine("Lista de invitados")).toBeNull();
  });
  it("normalises table names and allergies", () => {
    expect(normalizeTableName("7")).toBe("Mesa 7");
    expect(normalizeTableName("mesa 07")).toBe("Mesa 7");
    expect(normalizeTableName("Presidencial")).toBe("Presidencial");
    expect(splitAllergies("gluten, Frutos Secos y kiwi", ["Gluten", "Frutos secos"])).toEqual({ names: ["Gluten", "Frutos secos"], other: "kiwi" });
  });
});

describe("menu and allergen summary", () => {
  const menus = [{ id: "n", name: "Normal" }, { id: "v", name: "Vegano" }];
  it("counts guests per menu with their share", () => {
    const guests = [{ menu_id: "n" }, { menu_id: "n" }, { menu_id: "n" }, { menu_id: "v" }];
    expect(menuSummary(guests, menus)).toEqual([{ name: "Normal", count: 3, pct: 75 }, { name: "Vegano", count: 1, pct: 25 }]);
  });
  it("counts guests per allergen", () => {
    const guests = [{ allergen_ids: ["g"] }, { allergen_ids: ["g", "l"] }, { allergen_ids: [] }];
    expect(allergenSummary(guests, [{ id: "l", name: "Lactosa" }, { id: "g", name: "Gluten" }, { id: "x", name: "Soja" }])).toEqual([
      { name: "Gluten", count: 2 }, { name: "Lactosa", count: 1 },
    ]);
  });
});

describe("guest export", () => {
  const g = (full_name: string, table: string | null) => ({ full_name, table, menu: "Normal", allergies: "", notes: "" });
  const guests = [g("Zoe", "Mesa 1"), g("Ana", "Mesa 2"), g("Berta", "Mesa 1"), g("Carla", null)];
  it("sorts A-Z", () => {
    expect(guestExportRows(guests, "alfabetico", ["Mesa 1", "Mesa 2"]).slice(1).map((r) => r[0])).toEqual(["Ana", "Berta", "Carla", "Zoe"]);
  });
  it("groups by table with a heading row", () => {
    expect(guestExportRows(guests, "mesas", ["Mesa 1", "Mesa 2"]).slice(1).map((r) => r[0])).toEqual([
      "Mesa 1 (2)", "Berta", "Zoe", "Mesa 2 (1)", "Ana", "Sin mesa (1)", "Carla",
    ]);
  });
});

describe("appointment reminders", () => {
  it("are due the day before, in Spanish time", () => {
    const at9 = new Date("2027-03-10T08:00:00Z");
    expect(appointmentReminderDue("2027-03-11T17:00:00Z", at9)).toBe(true);
    expect(appointmentReminderDue("2027-03-11T23:30:00Z", at9)).toBe(false);
    expect(appointmentReminderDue("2027-03-10T17:00:00Z", at9)).toBe(false);
  });
});

import { deletionConfirmed, localDay } from "@/lib/rules";

describe("deleting a wedding", () => {
  it("needs the wedding's name typed back", () => {
    expect(deletionConfirmed("Irene & Dani", "Irene & Dani")).toBe(true);
    expect(deletionConfirmed("  irene &  dani ", "Irene & Dani")).toBe(true);
    expect(deletionConfirmed("Irene", "Irene & Dani")).toBe(false);
    expect(deletionConfirmed("", "Irene & Dani")).toBe(false);
    expect(deletionConfirmed("", "")).toBe(false);
  });
});

describe("weddings in the calendar", () => {
  it("places a wedding on its own day", () => {
    const d = localDay("2027-06-12");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2027, 5, 12, 0]);
  });
});

import {
  VAT_RATE,
  budgetLineFrom,
  cleanGuestDrafts,
  guessBudgetCategory,
  budgetLineCategory,
  guestRowDoubt,
  parseAmount,
  readBudgetMatrix,
  readGuestLines,
  readGuestMatrix,
  vatBreakdown,
} from "@/lib/rules";

const guestsOf = (read: ReturnType<typeof readGuestMatrix>) => {
  if (read.kind === "list") return read.guests.map((g) => [g.full_name, g.table]);
  const { mapping, rows } = read;
  const at = (r: string[], i: number | undefined) => (i === undefined ? "" : (r[i] ?? ""));
  return rows.map((r) => [at(r, mapping.full_name), at(r, mapping.table)]);
};

describe("reading guest lists", () => {
  it("accepts the common names of each column", () => {
    expect(guessGuestColumns(["Invitado", "Nº Mesa", "Dieta", "Intolerancias", "Observaciones"])).toEqual({ full_name: 0, table: 1, menu: 2, allergies: 3, notes: 4 });
    expect(guessGuestColumns(["Guest", "Table", "Tipo menú", "Allergies", "Notes"])).toEqual({ full_name: 0, table: 1, menu: 2, allergies: 3, notes: 4 });
    expect(guessGuestColumns(["Nombre y apellidos", "Tabla", "Menu", "Alérgenos", "Comentarios"])).toEqual({ full_name: 0, table: 1, menu: 2, allergies: 3, notes: 4 });
    expect(guessGuestColumns(["Nom", "Grupo"])).toEqual({ full_name: 0, table: 1 });
  });
  it("skips empty rows, separators and a title above the header, and trims cells", () => {
    const read = readGuestMatrix([["Boda Laura y Marc"], [], ["  Nombre ", " Mesa "], ["---", "---"], ["  Ana Ruiz  ", " 3 "], ["", ""], ["Pau Soler", ""]]);
    expect(read.kind).toBe("sheet");
    expect(guestsOf(read)).toEqual([["Ana Ruiz", "3"], ["Pau Soler", ""]]);
  });
  it("treats the first row as a guest when it is not a header", () => {
    const read = readGuestMatrix([["Ana Ruiz", "Mesa 1", "Normal"], ["Pau Soler", "Mesa 2", "Vegano"]]);
    expect(read.kind === "sheet" && read.mapping).toEqual({ full_name: 0, table: 1, menu: 2 });
    expect(guestsOf(read)).toEqual([["Ana Ruiz", "Mesa 1"], ["Pau Soler", "Mesa 2"]]);
  });
  it("keeps rows that only have a name", () => {
    expect(guestsOf(readGuestMatrix([["Invitados"], ["Ana Ruiz"], ["Pau Soler"]]))).toEqual([["Ana Ruiz", ""], ["Pau Soler", ""]]);
  });
  it("joins name and surname columns", () => {
    expect(guestsOf(readGuestMatrix([["Nombre", "Apellidos", "Mesa"], ["Ana", "Ruiz Martí", "1"]]))).toEqual([["Ana Ruiz Martí", "1"]]);
  });
  it("reads lists grouped under a heading per table, such as our own export", () => {
    const read = readGuestMatrix([["Nombre completo", "Mesa asignada", "Menú"], ["Mesa 1 (2)", "", ""], ["Ana Ruiz", "", "Normal"], ["Pau Soler", "", "Vegano"], ["Mesa 2 (1)", "", ""], ["Carla Gómez", "", "Normal"]]);
    expect(guestsOf(read)).toEqual([["Ana Ruiz", "Mesa 1"], ["Pau Soler", "Mesa 1"], ["Carla Gómez", "Mesa 2"]]);
    expect(guestsOf(readGuestMatrix([["MESA 1"], ["Ana Ruiz"], ["MESA 2"], ["Pau Soler"]]))).toEqual([["Ana Ruiz", "Mesa 1"], ["Pau Soler", "Mesa 2"]]);
  });
  it("reads one column per table", () => {
    expect(guestsOf(readGuestMatrix([["Mesa 1", "Mesa 2"], ["Ana Ruiz", "Pau Soler"], ["Carla Gómez", ""]]))).toEqual([["Ana Ruiz", "Mesa 1"], ["Carla Gómez", "Mesa 1"], ["Pau Soler", "Mesa 2"]]);
  });
  it("reads document lines with any common separator, or only a name", () => {
    const read = readGuestLines(["Lista de invitados", "1. Ana Ruiz; Mesa 3; Vegetariano", "Pau Soler | mesa 4", "Carla Gómez\tMesa 5", "• Marc Vidal", "Mesa 9:", "Laia Pons", "Mesa 10: Joan Mas, Núria Font"]);
    expect(guestsOf(read)).toEqual([["Ana Ruiz", "Mesa 3"], ["Pau Soler", "Mesa 4"], ["Carla Gómez", "Mesa 5"], ["Marc Vidal", ""], ["Laia Pons", "Mesa 9"], ["Joan Mas", "Mesa 10"], ["Núria Font", "Mesa 10"]]);
    expect(guestsOf(readGuestLines(["Nombre; Mesa; Menú", "Ana Ruiz; 2; Normal"]))).toEqual([["Ana Ruiz", "2"]]);
  });
  it("cleans what a scanned photo leaves behind", () => {
    const g = (full_name: string, table = "") => ({ full_name, table, menu: "", allergies: "", notes: "" });
    expect(cleanGuestDrafts([g("Nombre"), g("Mesa 2"), g("☐ 1. Ana Ruiz ....."), g("|"), g("Pau Soler - Mesa 7"), g("Carla Gómez", "Mesa 1")]).map((x) => [x.full_name, x.table])).toEqual([
      ["Ana Ruiz", "Mesa 2"], ["Pau Soler", "Mesa 7"], ["Carla Gómez", "Mesa 1"],
    ]);
  });
  it("flags rows missing a table or menu only when the file has them", () => {
    const g = { full_name: "Ana Ruiz", table: "", menu: "", allergies: "", notes: "" };
    expect(guestRowDoubt(g, { tables: true, menus: false })).toBe(true);
    expect(guestRowDoubt(g, { tables: false, menus: true })).toBe(true);
    expect(guestRowDoubt(g, { tables: false, menus: false })).toBe(false);
    expect(guestRowDoubt({ ...g, full_name: "A1" }, { tables: false, menus: false })).toBe(true);
  });
});

describe("budget VAT", () => {
  it("adds 21% on the budget total only when switched on", () => {
    expect(VAT_RATE).toBe(0.21);
    expect(vatBreakdown(1000, true)).toEqual({ subtotal: 1000, vat: 210, total: 1210 });
    expect(vatBreakdown(652.5, true)).toEqual({ subtotal: 652.5, vat: 137.03, total: 789.53 });
    expect(vatBreakdown(1000, false)).toEqual({ subtotal: 1000, vat: 0, total: 1000 });
  });
  it("applies the prospect's own VAT percentage, 21 by default", async () => {
    const { DEFAULT_VAT_PERCENTAGE, VAT_PERCENTAGES, parseVatPercentage, vatAt } = await import("@/lib/rules");
    expect(DEFAULT_VAT_PERCENTAGE).toBe(21);
    expect(VAT_PERCENTAGES).toEqual([21, 10, 4, 0]);
    expect(vatAt(1000, 21)).toEqual({ subtotal: 1000, vat: 210, total: 1210 });
    expect(vatAt(1000, 10)).toEqual({ subtotal: 1000, vat: 100, total: 1100 });
    expect(vatAt(1000, 4)).toEqual({ subtotal: 1000, vat: 40, total: 1040 });
    expect(vatAt(1000, 0)).toEqual({ subtotal: 1000, vat: 0, total: 1000 });
    expect(vatAt(652.5, 7.5)).toEqual({ subtotal: 652.5, vat: 48.94, total: 701.44 });
    expect(parseVatPercentage("7,5")).toBe(7.5);
    expect(parseVatPercentage("18 %")).toBe(18);
    expect(parseVatPercentage("101")).toBeNull();
    expect(parseVatPercentage("-4")).toBeNull();
    expect(parseVatPercentage("")).toBeNull();
  });
});

describe("importing a budget", () => {
  it("reads Spanish and English amounts", () => {
    expect(parseAmount("1.250,50 €")).toBe(1250.5);
    expect(parseAmount("1,250.50")).toBe(1250.5);
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount("1.200")).toBe(1200);
    expect(parseAmount("Mesa 3")).toBeNull();
  });
  it("assigns the category from the owner's keywords", () => {
    expect(guessBudgetCategory("Cartel de bienvenida")).toBe("welcome");
    expect(guessBudgetCategory("Welcome sign metacrilato")).toBe("welcome");
    expect(guessBudgetCategory("Seating plan espejo")).toBe("seating_plan");
    expect(guessBudgetCategory("Distribución de mesas")).toBe("seating_plan");
    expect(guessBudgetCategory("Minutas personalizadas")).toBe("minutas");
    expect(guessBudgetCategory("Carta de bebidas")).toBe("minutas");
    expect(guessBudgetCategory("Señalética del jardín")).toBe("senalizacion");
    expect(guessBudgetCategory("Cartel direccional")).toBe("senalizacion");
    expect(guessBudgetCategory("Transporte")).toBe("otros");
  });
  it("places a supplier price line in a budget section, never in a supplier category", () => {
    expect(budgetLineCategory("impresion", "Minutas A5")).toBe("minutas");
    expect(budgetLineCategory("carpinteria", "Tablero DM")).toBe("otros");
    expect(budgetLineCategory("otros", "Welcome metacrilato")).toBe("welcome");
    expect(budgetLineCategory("meseros", "Numeros")).toBe("meseros");
    expect(budgetLineCategory(null, "Transporte")).toBe("otros");
  });
  it("builds whole-unit lines and trusts the stated total", () => {
    expect(budgetLineFrom({ concept: "Minutas", quantity: 120, unit_price: 1.5, total: 180 })).toEqual({ concept: "Minutas", category: "minutas", quantity: 120, unit_price: 1.5 });
    expect(budgetLineFrom({ concept: "Montaje", quantity: 2.5, unit_price: 60, total: 150 })).toEqual({ concept: "Montaje", category: "otros", quantity: 1, unit_price: 150 });
    expect(budgetLineFrom({ concept: "Welcome", quantity: null, unit_price: null, total: 250 })).toEqual({ concept: "Welcome", category: "welcome", quantity: 1, unit_price: 250 });
    expect(budgetLineFrom({ concept: "Total", quantity: null, unit_price: null, total: 430 })).toBeNull();
    expect(budgetLineFrom({ concept: "PAPELERÍA", quantity: null, unit_price: null, total: null })).toBeNull();
  });
  it("reads a spreadsheet with a title, flexible headers and a totals row", () => {
    const lines = readBudgetMatrix([
      ["Presupuesto Boda Laura & Marc"],
      ["Descripción", "Uds", "Precio unitario", "Importe"],
      ["Welcome de metacrilato", "1", "250,00 €", "250,00 €"],
      ["Minutas", "120", "1,50", "180,00"],
      ["", "", "TOTAL", "430,00"],
      ["Total", "", "", "430,00"],
    ]);
    expect(lines).toEqual([
      { concept: "Welcome de metacrilato", category: "welcome", quantity: 1, unit_price: 250 },
      { concept: "Minutas", category: "minutas", quantity: 120, unit_price: 1.5 },
    ]);
  });
});

import { budgetSections, conversionRate, lineTotal, prospectNeedsFollowup, sortByNearestDate } from "@/lib/rules";

describe("struck-out budget lines", () => {
  const lines = [
    { id: "a", quantity: 2, unit_price: 50, category: "welcome", rejected: false },
    { id: "b", quantity: 1, unit_price: 30, category: null, rejected: true },
    { id: "c", quantity: 1, unit_price: 20, category: "welcome", rejected: false },
    { id: "d", quantity: 3, unit_price: 10, category: null, rejected: false },
  ];

  it("do not count in the total but keep their own amount", () => {
    expect(budgetTotal(lines)).toBe(150);
    expect(lineTotal({ quantity: 1, unit_price: 30 })).toBe(30);
  });

  it("are listed in their category of the PDF without adding to its subtotal", () => {
    const sections = budgetSections(lines);
    expect(sections.map((s) => s.category)).toEqual(["welcome", "otros"]);
    expect(sections[0]?.items.map((i) => i.id)).toEqual(["a", "c"]);
    expect(sections[1]?.items.map((i) => i.id)).toEqual(["b", "d"]);
    expect(sections.map((s) => s.subtotal)).toEqual([120, 30]);
  });

  it("are left out of margins together with their costs", () => {
    const costs = [
      { budget_item_id: "a", quantity: 1, unit_price: 40 },
      { budget_item_id: "b", quantity: 1, unit_price: 25 },
    ];
    const m = marginsByGroup(lines, costs, () => "w").get("w");
    expect(m?.pvp).toBe(150);
    expect(m?.cost).toBe(40);
  });
});

describe("planner's weddings order", () => {
  it("puts the nearest upcoming wedding first and past ones last", () => {
    const list = [{ wedding_date: "2027-06-01" }, { wedding_date: "2026-11-01" }, { wedding_date: "2026-12-20" }, { wedding_date: "2026-10-01" }];
    expect(sortByNearestDate(list, now).map((w) => w.wedding_date)).toEqual(["2026-12-20", "2027-06-01", "2026-11-01", "2026-10-01"]);
  });
});

describe("prospects", () => {
  it("need a follow-up after more than 7 days waiting for a reply", () => {
    expect(prospectNeedsFollowup({ status: "presupuesto_enviado", status_changed_at: daysAgo(7) }, now)).toBe(false);
    expect(prospectNeedsFollowup({ status: "presupuesto_enviado", status_changed_at: daysAgo(8) }, now)).toBe(true);
    expect(prospectNeedsFollowup({ status: "seguimiento", status_changed_at: daysAgo(9) }, now)).toBe(true);
    expect(prospectNeedsFollowup({ status: "nuevo", status_changed_at: daysAgo(30) }, now)).toBe(false);
    expect(prospectNeedsFollowup({ status: "aceptado", status_changed_at: daysAgo(30) }, now)).toBe(false);
  });

  it("conversion rate is accepted over all prospects", () => {
    expect(conversionRate([])).toBeNull();
    expect(conversionRate([{ status: "aceptado" }, { status: "nuevo" }, { status: "rechazado" }, { status: "aceptado" }])).toBe(50);
  });
});

import { coupleInitials } from "@/lib/rules";

describe("couple initials for a wedding without photo", () => {
  it("takes one letter per partner", () => {
    expect(coupleInitials("TANIA & MARC")).toBe("TM");
    expect(coupleInitials("Majo y Dani")).toBe("MD");
    expect(coupleInitials("Boda Laura & Karim")).toBe("LK");
    expect(coupleInitials("álex + Sofía")).toBe("ÁS");
  });
  it("falls back to the first two words, or one letter", () => {
    expect(coupleInitials("Tecnopower Navidad")).toBe("TN");
    expect(coupleInitials("Elena")).toBe("E");
    expect(coupleInitials("  ")).toBe("");
  });
});

describe("design modifications", () => {
  const mod = (id: string, status = "pending") => ({ id, status, created_at: `2026-12-0${id}T10:00:00Z` });
  it("counts used modifications against the 2 included", async () => {
    const { modificationUsage, INCLUDED_MODIFICATIONS } = await import("@/lib/rules");
    expect(INCLUDED_MODIFICATIONS).toBe(2);
    expect(modificationUsage([mod("1")]).label).toBe("1/2 modificaciones usadas");
    expect(modificationUsage([mod("1")]).nextIsExtra).toBe(false);
    expect(modificationUsage([mod("1"), mod("2", "completed")]).nextIsExtra).toBe(true);
  });
  it("flags the 3rd request onwards as extra and ignores rejected ones", async () => {
    const { modificationUsage, extraModificationIds } = await import("@/lib/rules");
    const three = [mod("1"), mod("2"), mod("3")];
    expect(modificationUsage(three).extra).toBe(1);
    expect([...extraModificationIds(three)]).toEqual(["3"]);
    const withRejected = [mod("1", "rejected"), mod("2"), mod("3")];
    expect(modificationUsage(withRejected).used).toBe(2);
    expect(extraModificationIds(withRejected).size).toBe(0);
  });
  it("recognises design files by name and type", async () => {
    const { designFileType } = await import("@/lib/rules");
    expect(designFileType("welcome.AI", "application/postscript")).toBe("ai");
    expect(designFileType("welcome.ai", "")).toBe("ai");
    expect(designFileType("minutas.pdf", "")).toBe("pdf");
    expect(designFileType("foto.jpg", "image/jpeg")).toBe("image");
    expect(designFileType("notas.docx", "")).toBe("file");
    expect(designFileType("montaje.mp4", "video/mp4")).toBe("file");
    expect(designFileType("arte.PSD", "image/vnd.adobe.photoshop")).toBe("file");
    expect(designFileType("lamina.tiff", "image/tiff")).toBe("file");
    expect(designFileType("sin-extension", "")).toBe("file");
  });
});

describe("invoices", () => {
  it("can be generated only from an accepted or paid budget", async () => {
    const { canInvoice } = await import("@/lib/rules");
    expect(canInvoice("aceptado")).toBe(true);
    expect(canInvoice("pagado_75")).toBe(true);
    expect(canInvoice("pagado_100")).toBe(true);
    expect(canInvoice("enviado")).toBe(false);
    expect(canInvoice("borrador")).toBe(false);
    expect(canInvoice(null)).toBe(false);
  });
  it("shows an issued invoice past its due date as overdue, never a paid one", async () => {
    const { invoiceStatus } = await import("@/lib/rules");
    expect(invoiceStatus("emitida", "2026-12-01", "2026-12-14")).toBe("vencida");
    expect(invoiceStatus("emitida", "2026-12-14", "2026-12-14")).toBe("emitida");
    expect(invoiceStatus("pagada", "2026-12-01", "2026-12-14")).toBe("pagada");
    expect(invoiceStatus("borrador", "2026-12-01", "2026-12-14")).toBe("borrador");
  });
  it("adds days across months and years", async () => {
    const { addDays } = await import("@/lib/rules");
    expect(addDays("2026-12-14", 30)).toBe("2027-01-13");
  });
});

describe("supplier prices", () => {
  const price = (id: string, supplier: string, name: string, unit: number, from: string | null) => ({ id, supplier_id: supplier, product_name: name, unit_price: unit, valid_from: from });
  it("matches the product name ignoring case and accents, latest price in force per supplier, cheapest first", async () => {
    const { currentSupplierPrices } = await import("@/lib/rules");
    const prices = [
      price("a", "s1", "Mesero metacrilato", 5, "2026-01-01"),
      price("b", "s1", "mesero  METACRILATO", 6, "2026-06-01"),
      price("c", "s1", "Mesero metacrilato", 9, "2027-01-01"),
      price("d", "s2", "Mesero metacrilató", 4, null),
      price("e", "s2", "Minuta", 1, null),
    ];
    expect(currentSupplierPrices("Mesero Metacrilato", prices, "2026-12-14").map((p) => p.id)).toEqual(["d", "b"]);
    expect(currentSupplierPrices("Welcome", prices, "2026-12-14")).toEqual([]);
  });
  it("suggests a sale price with a margin above 30 %", async () => {
    const { suggestedSalePrice, marginPct, marginTone } = await import("@/lib/rules");
    expect(suggestedSalePrice(7)).toBe(10.01);
    expect(suggestedSalePrice(12.5)).toBe(17.86);
    for (const cost of [7, 12.5, 0.33, 100]) expect(marginTone(marginPct(suggestedSalePrice(cost), cost))).toBe("green");
    expect(suggestedSalePrice(0)).toBe(0);
  });
});

describe("supplier price CSV", () => {
  const cats = [
    { value: "impresion", es: "Impresión", en: "Printing" },
    { value: "foam_lona", es: "Foam/Lona", en: "Foam/Banner" },
    { value: "carpinteria", es: "Carpintería", en: "Carpentry" },
  ];

  it("reads semicolons with decimal commas and commas with decimal points", async () => {
    const { readPriceCsv } = await import("@/lib/rules");
    const semi = readPriceCsv(
      "\uFEFFproducto;proveedor;categoria;precio_unitario;unidad;descripcion;notas\r\nImpresión digital A3;BCN Brand;Impresión;12,50;m²;Papel 300 g;Mínimo 10\r\n",
      cats,
    );
    expect(semi.errors).toEqual([]);
    expect(semi.rows).toEqual([
      {
        row: 2,
        product: "Impresión digital A3",
        supplier: "BCN Brand",
        category: "impresion",
        unit_price: 12.5,
        unit_label: "m2",
        description: "Papel 300 g",
        notes: "Mínimo 10",
      },
    ]);
    const comma = readPriceCsv(
      'producto,proveedor,categoria,precio_unitario,unidad,descripcion,notas\n"Lona, 2 m",Aubert,foam / lona,"1.250,50",,,\n',
      cats,
    );
    expect(comma.rows[0]).toMatchObject({
      product: "Lona, 2 m",
      category: "foam_lona",
      unit_price: 1250.5,
      unit_label: "unidades",
      description: null,
      notes: null,
    });
  });

  it("reports rows missing a required value or with an unknown category instead of importing them", async () => {
    const { readPriceCsv } = await import("@/lib/rules");
    const { rows, errors } = readPriceCsv(
      [
        "producto;proveedor;categoria;precio_unitario",
        ";Aubert;Impresión;3",
        "Sobre;;Impresión;3",
        "Sobre;Aubert;Flores;3",
        "Sobre;Aubert;Impresión;abc",
        "Sobre;Aubert;Impresión;",
        "Sobre;Aubert;Printing;0,80",
      ].join("\n"),
      cats,
    );
    expect(errors).toEqual([
      { row: 2, issue: "product", value: "" },
      { row: 3, issue: "supplier", value: "" },
      { row: 4, issue: "category", value: "Flores" },
      { row: 5, issue: "price", value: "abc" },
      { row: 6, issue: "price", value: "" },
    ]);
    expect(rows.map((r) => [r.row, r.unit_price])).toEqual([[7, 0.8]]);
  });

  it("maps written units to the app's units and keeps unknown ones", async () => {
    const { priceUnit } = await import("@/lib/rules");
    expect(priceUnit("")).toBe("unidades");
    expect(priceUnit("Unidad")).toBe("unidades");
    expect(priceUnit("metro lineal")).toBe("metros");
    expect(priceUnit("m²")).toBe("m2");
    expect(priceUnit("kg")).toBe("kg");
  });

  it("offers a template that reads as two valid prices", async () => {
    const { PRICE_CSV_TEMPLATE, readPriceCsv } = await import("@/lib/rules");
    const { rows, errors } = readPriceCsv(PRICE_CSV_TEMPLATE, cats);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
  });
});

describe("sending a prospect's budget by email", () => {
  it("moves the prospect to «Presupuesto enviado» but keeps an accepted one accepted", async () => {
    const { prospectStatusAfterSend } = await import("@/lib/rules");
    expect(prospectStatusAfterSend("nuevo")).toBe("presupuesto_enviado");
    expect(prospectStatusAfterSend("seguimiento")).toBe("presupuesto_enviado");
    expect(prospectStatusAfterSend("rechazado")).toBe("presupuesto_enviado");
    expect(prospectStatusAfterSend("aceptado")).toBe("aceptado");
  });

  it("needs a complete email address", async () => {
    const { isEmail } = await import("@/lib/rules");
    expect(isEmail(" laura@example.com ")).toBe(true);
    expect(isEmail("")).toBe(false);
    expect(isEmail("laura@example")).toBe(false);
    expect(isEmail("laura example.com")).toBe(false);
  });
});

describe("automatic follow-up of a sent budget", () => {
  const at = new Date("2026-12-15T09:00:00Z");
  const ago = (days: number) => new Date(at.getTime() - days * 86_400_000).toISOString();
  const base = {
    status: "presupuesto_enviado",
    sent_at: ago(6),
    accepted_at: null,
    first_reminder_sent_at: null,
    second_reminder_sent_at: null,
  };

  it("sends the first reminder more than 5 days after the budget, only once", async () => {
    const { prospectFollowupDue, prospectNeedsAttention } = await import("@/lib/rules");
    expect(prospectFollowupDue(base, at)).toBe("first_reminder");
    expect(prospectNeedsAttention(base, at)).toBe(true);
    expect(prospectFollowupDue({ ...base, sent_at: ago(5) }, at)).toBeNull();
    expect(prospectFollowupDue({ ...base, first_reminder_sent_at: ago(1) }, at)).toBeNull();
    expect(prospectFollowupDue({ ...base, sent_at: null }, at)).toBeNull();
  });

  it("sends the second reminder in follow-up more than 10 days after the budget", async () => {
    const { prospectFollowupDue, prospectNeedsAttention } = await import("@/lib/rules");
    const p = { ...base, status: "seguimiento", first_reminder_sent_at: ago(5) };
    expect(prospectFollowupDue({ ...p, sent_at: ago(10) }, at)).toBeNull();
    expect(prospectFollowupDue({ ...p, sent_at: ago(11) }, at)).toBe("second_reminder");
    expect(prospectNeedsAttention({ ...p, sent_at: ago(11) }, at)).toBe(false);
  });

  it("marks no reply after more than 15 days with both reminders sent", async () => {
    const { prospectFollowupDue } = await import("@/lib/rules");
    const p = {
      ...base,
      status: "seguimiento",
      first_reminder_sent_at: ago(10),
      second_reminder_sent_at: ago(5),
    };
    expect(prospectFollowupDue({ ...p, sent_at: ago(15) }, at)).toBeNull();
    expect(prospectFollowupDue({ ...p, sent_at: ago(16) }, at)).toBe("no_reply");
  });

  it("never reminds an accepted prospect or one in another status", async () => {
    const { prospectFollowupDue } = await import("@/lib/rules");
    expect(prospectFollowupDue({ ...base, sent_at: ago(30), accepted_at: ago(1) }, at)).toBeNull();
    for (const status of ["nuevo", "aceptado", "rechazado", "sin_respuesta"]) {
      expect(prospectFollowupDue({ ...base, sent_at: ago(30), status }, at)).toBeNull();
    }
  });

  it("a manual reminder uses the first text, then the second", async () => {
    const { nextReminderKind, remindersSent } = await import("@/lib/rules");
    expect(nextReminderKind(base)).toBe("first");
    expect(nextReminderKind({ first_reminder_sent_at: ago(1) })).toBe("second");
    expect(remindersSent(base)).toBe(0);
    expect(remindersSent({ first_reminder_sent_at: ago(2), second_reminder_sent_at: ago(1) })).toBe(2);
  });

  it("opens WhatsApp with the prospect's phone", async () => {
    const { whatsappLink } = await import("@/lib/rules");
    expect(whatsappLink("687 816 844")).toBe("https://wa.me/34687816844");
    expect(whatsappLink("+34 687-816-844")).toBe("https://wa.me/34687816844");
    expect(whatsappLink("0044 7700 900123")).toBe("https://wa.me/447700900123");
    expect(whatsappLink("")).toBeNull();
    expect(whatsappLink(null)).toBeNull();
  });
});

import { defaultWorkHours, lineQuantity, supplierPriceList, workHoursCost } from "@/lib/rules";
import { briefingPieces, readBriefing } from "@/lib/briefing";

describe("estimated work hours", () => {
  it("adds the hours at the hourly rate to what a cost line buys", () => {
    expect(workHoursCost(4, 60)).toBe(240);
    expect(itemCostTotal([{ quantity: 2, unit_price: 50, work_hours: 4, hour_rate: 60 }])).toBe(340);
    expect(itemCostTotal([{ quantity: 2, unit_price: 50 }])).toBe(100);
  });

  it("suggests the hours of the piece type: welcome sign 4 h, seating plan 6 h, minutas 3 h", () => {
    const defaults = { welcome: 4, seating_plan: 6, minutas: 3 };
    expect(defaultWorkHours("welcome", defaults)).toBe(4);
    expect(defaultWorkHours("seating_plan", defaults)).toBe(6);
    expect(defaultWorkHours("minutas", defaults)).toBe(3);
    expect(defaultWorkHours("meseros", defaults)).toBe(0);
    expect(defaultWorkHours(null, null)).toBe(0);
  });

  it("counts the hours in the margin of a wedding", () => {
    const margins = marginsByGroup(
      [{ id: "a", quantity: 1, unit_price: 1000 }],
      [{ budget_item_id: "a", quantity: 1, unit_price: 100, work_hours: 5, hour_rate: 60 }],
      () => "w",
    );
    expect(margins.get("w")?.cost).toBe(400);
  });
});

describe("supplier prices for a cost", () => {
  const price = (id: string, supplier_id: string, product_name: string, unit_price: number, valid_from: string | null) =>
    ({ id, supplier_id, product_name, unit_price, valid_from });
  it("lists only the chosen supplier's products, each with its latest price in force", () => {
    const prices = [
      price("1", "s1", "Metacrilato 3mm", 20, "2026-01-01"),
      price("2", "s1", "metacrilato 3MM", 25, "2026-06-01"),
      price("3", "s1", "Metacrilato 3mm", 30, "2027-01-01"),
      price("4", "s1", "Base de pino", 12, null),
      price("5", "s2", "Lona", 40, null),
    ];
    expect(supplierPriceList("s1", prices, "2026-12-16").map((p) => p.id)).toEqual(["4", "2"]);
    expect(supplierPriceList("s3", prices, "2026-12-16")).toEqual([]);
  });
});

describe("planner quantity", () => {
  it("accepts only whole quantities of 1 or more", () => {
    expect(lineQuantity("3")).toBe(3);
    expect(lineQuantity("0")).toBeNull();
    expect(lineQuantity("2.5")).toBeNull();
    expect(lineQuantity("abc")).toBeNull();
  });
});

describe("planner briefing", () => {
  it("lists only the pieces ticked, with their details", () => {
    const b = readBriefing({
      style: "boho",
      pieces: { welcome: { measures: "60x90", support: "caballete" }, bar: {}, minutas: { guests: "120", languages: "" } },
      files: ["weddings/x/briefing/a__logo.pdf", 3],
    });
    expect(b?.files).toEqual(["weddings/x/briefing/a__logo.pdf"]);
    expect(briefingPieces(b!)).toEqual([
      { name: "Welcome sign", detail: "Medidas: 60x90 · Soporte: caballete" },
      { name: "Minutas", detail: "Invitados: 120" },
      { name: "Cartel barra libre / bar", detail: "" },
    ]);
    expect(readBriefing(null)).toBeNull();
  });
});
