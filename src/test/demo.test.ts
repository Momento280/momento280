import { beforeEach, describe, expect, it } from "vitest";
import { demoSessionActive, exitDemo, isDemo, setDemoRole, startDemo } from "@/lib/demo/mode";
import { DEMO_WEDDINGS, seedDemo } from "@/lib/demo/seed";
import { createDemoClient } from "@/lib/demo/client";

const HOUR = 3_600_000;

describe("demo session", () => {
  it("lasts at most 24 hours", () => {
    const start = Date.UTC(2026, 11, 17, 9);
    expect(demoSessionActive(start, start)).toBe(true);
    expect(demoSessionActive(start, start + 23 * HOUR)).toBe(true);
    expect(demoSessionActive(start, start + 24 * HOUR)).toBe(false);
    expect(demoSessionActive(start, start + 48 * HOUR)).toBe(false);
  });
});

describe("demo example data", () => {
  const db = seedDemo(new Date(2026, 11, 17, 9));
  const count = (table: string, where: (r: Record<string, unknown>) => boolean = () => true) =>
    (db[table] ?? []).filter(where).length;

  it("has the three weddings with their guests", () => {
    expect(db["weddings"]?.map((w) => w["name"])).toEqual([
      "Boda Laura & Marc",
      "Boda Carla & Pau",
      "Boda Marta & Jordi",
    ]);
    expect(count("guests", (g) => g["wedding_id"] === DEMO_WEDDINGS.lauraMarc)).toBe(120);
    expect(count("guests", (g) => g["wedding_id"] === DEMO_WEDDINGS.carlaPau)).toBe(85);
    expect(count("guests", (g) => g["wedding_id"] === DEMO_WEDDINGS.martaJordi)).toBe(150);
  });

  it("has four suppliers with 15 to 20 prices, five leads and three prospects", () => {
    expect(db["suppliers"]?.map((s) => s["name"])).toEqual([
      "Fustería Demo",
      "Transportes Demo",
      "Imprenta Demo",
      "Marketing Demo",
    ]);
    expect(count("supplier_prices")).toBeGreaterThanOrEqual(15);
    expect(count("supplier_prices")).toBeLessThanOrEqual(20);
    expect(new Set(db["leads"]?.map((l) => l["status"])).size).toBe(5);
    expect(count("prospects")).toBe(3);
  });

  it("gives every wedding a budget of 5 to 8 lines, with a cost on each line of the confirmed one", () => {
    for (const id of Object.values(DEMO_WEDDINGS)) {
      const lines = count("budget_items", (i) => i["wedding_id"] === id);
      expect(lines).toBeGreaterThanOrEqual(5);
      expect(lines).toBeLessThanOrEqual(8);
    }
    const confirmed = (db["budget_items"] ?? []).filter(
      (i) => i["wedding_id"] === DEMO_WEDDINGS.carlaPau,
    );
    for (const line of confirmed)
      expect(count("budget_item_costs", (c) => c["budget_item_id"] === line["id"])).toBe(1);
  });

  it("is the same on every visit", () => {
    const again = seedDemo(new Date(2026, 11, 17, 9));
    expect(again["guests"]?.map((g) => g["id"])).toEqual(db["guests"]?.map((g) => g["id"]));
  });
});

describe("demo points of view", () => {
  const real = { rpc: () => Promise.resolve({ data: null, error: null }) };
  const demo = createDemoClient(real);
  const names = async (table: string) =>
    ((await demo.from(table).select("*")).data as { name: string }[]).map((r) => r.name);

  beforeEach(() => {
    exitDemo();
    startDemo();
  });

  it("shows the planner her two weddings and no costs or leads", async () => {
    setDemoRole("planner");
    expect(await names("weddings")).toEqual(["Boda Laura & Marc", "Boda Carla & Pau"]);
    expect((await demo.from("budget_item_costs").select("*")).data).toEqual([]);
    expect((await demo.from("leads").select("*")).data).toEqual([]);
  });

  it("shows the couple only their wedding, and no budget while it is a draft", async () => {
    setDemoRole("cliente");
    expect(await names("weddings")).toEqual(["Boda Laura & Marc"]);
    expect((await demo.from("budget_items").select("*")).data).toEqual([]);
  });

  it("saves one wedding's notes without touching another's", async () => {
    await demo
      .from("wedding_notes")
      .upsert({ wedding_id: DEMO_WEDDINGS.carlaPau, notes: "Nota nueva" });
    const notes = (await demo.from("wedding_notes").select("*")).data as {
      wedding_id: string;
      notes: string;
    }[];
    expect(notes).toHaveLength(3);
    expect(notes.find((n) => n.wedding_id === DEMO_WEDDINGS.carlaPau)?.notes).toBe("Nota nueva");
    expect(notes.find((n) => n.wedding_id === DEMO_WEDDINGS.lauraMarc)?.notes).toContain(
      "Pareja muy detallista",
    );
  });

  it("forgets what was changed when the demo ends", async () => {
    await demo.from("weddings").delete().eq("id", DEMO_WEDDINGS.martaJordi);
    expect(await names("weddings")).toHaveLength(2);
    exitDemo();
    expect(isDemo()).toBe(false);
    startDemo();
    expect(await names("weddings")).toHaveLength(3);
  });
});
