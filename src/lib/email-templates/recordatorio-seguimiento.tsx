import type { TemplateEntry } from "./registry";
import { LeadEmail, leadEmailSubject, type LeadEmailProps } from "./lead-email-layout";

const Email = (props: LeadEmailProps) => <LeadEmail templateKey="recordatorio" cta="Responder a este email" whatsapp {...props} />;

export const template = {
  component: Email,
  subject: (data) => leadEmailSubject("recordatorio", data),
  displayName: "Recordatorio de seguimiento (7 días sin actividad)",
  previewData: { nombre: "Elena", fecha_boda: "2027-05-08" },
} satisfies TemplateEntry;
