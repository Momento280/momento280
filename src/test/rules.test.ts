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
