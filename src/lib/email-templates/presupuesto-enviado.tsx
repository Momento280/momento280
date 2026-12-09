import type { TemplateEntry } from "./registry";
import { LeadEmail, leadEmailSubject, type LeadEmailProps } from "./lead-email-layout";

const Email = (props: LeadEmailProps) => <LeadEmail templateKey="presupuesto_enviado" cta="Comentar mis dudas" {...props} />;

export const template = {
  component: Email,
  subject: (data) => leadEmailSubject("presupuesto_enviado", data),
  displayName: "Presupuesto enviado",
  previewData: { nombre: "Elena", fecha_boda: "2027-05-08" },
} satisfies TemplateEntry;
