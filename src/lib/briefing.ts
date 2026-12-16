import { tr } from "@/lib/i18n";

/** What a planner tells the studio when she creates a wedding. Stored in `weddings.briefing`. */
export type Briefing = {
  style: string;
  style_notes: string;
  palette: string;
  pieces: {
    welcome?: { measures: string; support: string };
    seating?: { format: string; tables: string };
    minutas?: { guests: string; languages: string };
    meseros?: Record<string, never>;
    bar?: Record<string, never>;
    otros?: { text: string };
  };
  /** Attachments (logos, monograms, fonts, guest list) under `weddings/<id>/briefing/`. */
  files: string[];
};

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** The briefing saved on a wedding, or null when the wedding has none. */
export function readBriefing(value: unknown): Briefing | null {
  const b = record(value);
  if (!b) return null;
  const p = record(b["pieces"]) ?? {};
  const pieces: Briefing["pieces"] = {};
  const welcome = record(p["welcome"]);
  if (welcome)
    pieces.welcome = { measures: text(welcome["measures"]), support: text(welcome["support"]) };
  const seating = record(p["seating"]);
  if (seating) pieces.seating = { format: text(seating["format"]), tables: text(seating["tables"]) };
  const minutas = record(p["minutas"]);
  if (minutas)
    pieces.minutas = { guests: text(minutas["guests"]), languages: text(minutas["languages"]) };
  if (record(p["meseros"])) pieces.meseros = {};
  if (record(p["bar"])) pieces.bar = {};
  const otros = record(p["otros"]);
  if (otros) pieces.otros = { text: text(otros["text"]) };
  const files = Array.isArray(b["files"])
    ? b["files"].filter((f): f is string => typeof f === "string")
    : [];
  return {
    style: text(b["style"]),
    style_notes: text(b["style_notes"]),
    palette: text(b["palette"]),
    pieces,
    files,
  };
}

/** The pieces asked for, each with its details in one line, in the order of the form. */
export function briefingPieces(b: Briefing): { name: string; detail: string }[] {
  const join = (...parts: [string, string][]) =>
    parts
      .filter(([, v]) => v)
      .map(([label, v]) => `${label}: ${v}`)
      .join(" · ");
  const list: { name: string; detail: string }[] = [];
  const { welcome, seating, minutas, meseros, bar, otros } = b.pieces;
  if (welcome)
    list.push({
      name: tr("Welcome sign"),
      detail: join([tr("Medidas"), welcome.measures], [tr("Soporte"), welcome.support]),
    });
  if (seating)
    list.push({
      name: tr("Seating plan"),
      detail: join([tr("Formato"), seating.format], [tr("Mesas aprox."), seating.tables]),
    });
  if (minutas)
    list.push({
      name: tr("Minutas"),
      detail: join([tr("Invitados"), minutas.guests], [tr("Idiomas"), minutas.languages]),
    });
  if (meseros) list.push({ name: tr("Meseros / números de mesa"), detail: "" });
  if (bar) list.push({ name: tr("Cartel barra libre / bar"), detail: "" });
  if (otros) list.push({ name: tr("Otros"), detail: otros.text });
  return list;
}
