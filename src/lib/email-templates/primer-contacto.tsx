import type { TemplateEntry } from "./registry";
import { LeadEmail, leadEmailSubject, type LeadEmailProps } from "./lead-email-layout";

const Email = (props: LeadEmailProps) => <LeadEmail templateKey="primer_contacto" cta="Agendar una llamada" {...props} />;

export const template = {
  component: Email,
  subject: (data) => leadEmailSubject("primer_contacto", data),
  displayName: "Primer contacto (3 días sin actividad)",
  previewData: { nombre: "Elena", fecha_boda: "2027-05-08" },
} satisfies TemplateEntry;
