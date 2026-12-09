import { useState, type FormEvent, type ReactNode } from "react";
import type { AppUser, Lead } from "@/lib/queries";
import { LEAD_SOURCES } from "@/lib/labels";
import { Field, SimpleSelect } from "@/components/bits";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type LeadValues = {
  contact_name: string;
  email: string;
  phone: string;
  source: string;
  wedding_date: string;
  guests_estimate: string;
  message: string;
  planner_id: string;
  internal_notes: string;
  next_followup_at: string;
  discard_reason: string;
};

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function leadToValues(lead?: Lead | null): LeadValues {
  return {
    contact_name: lead?.contact_name ?? "",
    email: lead?.email ?? "",
    phone: lead?.phone ?? "",
    source: lead?.source ?? "whatsapp",
    wedding_date: lead?.wedding_date ?? "",
    guests_estimate: lead?.guests_estimate != null ? String(lead.guests_estimate) : "",
    message: lead?.message ?? "",
    planner_id: lead?.planner_id ?? "none",
    internal_notes: lead?.internal_notes ?? "",
    next_followup_at: toLocalInput(lead?.next_followup_at ?? null),
    discard_reason: lead?.discard_reason ?? "",
  };
}

export function valuesToRow(v: LeadValues) {
  return {
    contact_name: v.contact_name.trim(),
    email: v.email.trim() || null,
    phone: v.phone.trim() || null,
    source: v.source,
    wedding_date: v.wedding_date || null,
    guests_estimate: v.guests_estimate ? Number(v.guests_estimate) : null,
    message: v.message.trim() || null,
    planner_id: v.planner_id === "none" ? null : v.planner_id,
    internal_notes: v.internal_notes.trim() || null,
    next_followup_at: v.next_followup_at ? new Date(v.next_followup_at).toISOString() : null,
    discard_reason: v.discard_reason.trim() || null,
  };
}

export function LeadForm({
  initial,
  planners,
  showDiscard,
  onSubmit,
  footer,
}: {
  initial: LeadValues;
  planners: AppUser[];
  showDiscard?: boolean;
  onSubmit: (v: LeadValues) => void;
  footer: ReactNode;
}) {
  const [v, setV] = useState(initial);
  const set = (k: keyof LeadValues) => (value: string) => setV((p) => ({ ...p, [k]: value }));
  const plannerOptions = [{ value: "none", label: "Sin planner" }, ...planners.map((p) => ({ value: p.id, label: p.full_name }))];

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(v);
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre del contacto">
          <Input aria-label="Nombre del contacto" required value={v.contact_name} onChange={(e) => set("contact_name")(e.target.value)} />
        </Field>
        <Field label="Canal de origen">
          <SimpleSelect label="Canal de origen" value={v.source} onChange={set("source")} options={LEAD_SOURCES} />
        </Field>
        <Field label="Email">
          <Input aria-label="Email" type="email" value={v.email} onChange={(e) => set("email")(e.target.value)} />
        </Field>
        <Field label="Teléfono">
          <Input aria-label="Teléfono" value={v.phone} onChange={(e) => set("phone")(e.target.value)} />
        </Field>
        <Field label="Fecha de la boda (aprox.)">
          <Input aria-label="Fecha de la boda" type="date" value={v.wedding_date} onChange={(e) => set("wedding_date")(e.target.value)} />
        </Field>
        <Field label="Invitados estimados">
          <Input aria-label="Invitados estimados" type="number" min={0} value={v.guests_estimate} onChange={(e) => set("guests_estimate")(e.target.value)} />
        </Field>
        <Field label="Wedding planner">
          <SimpleSelect label="Wedding planner" value={v.planner_id} onChange={set("planner_id")} options={plannerOptions} />
        </Field>
        <Field label="Próximo seguimiento">
          <Input aria-label="Próximo seguimiento" type="datetime-local" value={v.next_followup_at} onChange={(e) => set("next_followup_at")(e.target.value)} />
        </Field>
      </div>
      <Field label="Mensaje original">
        <Textarea aria-label="Mensaje original" rows={3} value={v.message} onChange={(e) => set("message")(e.target.value)} />
      </Field>
      <Field label="Notas internas (solo equipo)">
        <Textarea aria-label="Notas internas" rows={2} value={v.internal_notes} onChange={(e) => set("internal_notes")(e.target.value)} />
      </Field>
      {showDiscard && (
        <Field label="Motivo de descarte">
          <Textarea aria-label="Motivo de descarte" rows={2} value={v.discard_reason} onChange={(e) => set("discard_reason")(e.target.value)} />
        </Field>
      )}
      {footer}
    </form>
  );
}
