import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/lib/translations/en.json";
import { translate } from "@/lib/i18n";
import { LEAD_STATUSES, WEDDING_STATUSES, ROLE_LABELS } from "@/lib/labels";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory())
      return name === "test" || name === "ui" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("translations", () => {
  it("has an English version of every text the screens show", () => {
    const dict: Record<string, string> = en;
    const missing = new Set<string>();
    for (const file of sourceFiles("src")) {
      const code = readFileSync(file, "utf8");
      for (const m of code.matchAll(/\btr\(\s*("(?:[^"\\]|\\.)*")/g)) {
        const key = JSON.parse(m[1] ?? '""') as string;
        if (!(key in dict)) missing.add(key);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("keeps Spanish as written and fills the marks in both languages", () => {
    expect(translate("es", "Faltan {0} días", { 0: 12 })).toBe("Faltan 12 días");
    expect(translate("en", "Faltan {0} días", { 0: 12 })).toBe("12 days to go");
    expect(translate("en", "Texto sin traducir")).toBe("Texto sin traducir");
  });

  it("keeps the marks of each text in its English version", () => {
    const marks = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    const broken = Object.entries(en).filter(
      ([es, english]) => marks(es).join() !== marks(english).join(),
    );
    expect(broken).toEqual([]);
  });

  it("gives every label in both languages", () => {
    const options = [...LEAD_STATUSES, ...WEDDING_STATUSES] as unknown as {
      es: string;
      en: string;
      label: string;
    }[];
    for (const o of options) {
      expect(o.es).not.toBe("");
      expect(o.en).not.toBe("");
      expect(o.label).toBe(o.es);
    }
    expect(ROLE_LABELS["cliente"]).toEqual({ es: "Novios", en: "Couple" });
  });
});
