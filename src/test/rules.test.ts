import { describe, expect, it } from "vitest";
import { budgetTotal, daysWithoutActivity, isStaleLead, renderTemplate } from "@/lib/rules";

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
