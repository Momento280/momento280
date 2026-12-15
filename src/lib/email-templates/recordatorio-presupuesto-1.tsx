import { Text } from "@react-email/components";
import type { TemplateEntry } from "./registry";
import { BudgetButton, ProspectEmail, paragraph } from "./prospect-email-layout";

export interface BudgetReminderProps {
  nombre?: string;
  lugar?: string | null;
  enlace?: string;
}

const Email = ({ nombre, lugar, enlace }: BudgetReminderProps) => {
  const where = lugar?.trim() ? ` en ${lugar.trim()}` : "";
  const intro = `Os escribimos para saber si habéis podido echar un vistazo al presupuesto que os enviamos para vuestra boda${where}.`;
  return (
    <ProspectEmail preview={intro} nombre={nombre}>
      <Text style={paragraph}>{intro}</Text>
      <Text style={paragraph}>Podéis revisarlo y aceptarlo aquí:</Text>
      <BudgetButton enlace={enlace} />
      <Text style={paragraph}>
        Si necesitáis algún ajuste o tenéis dudas, estaremos encantadas de ayudaros.
      </Text>
    </ProspectEmail>
  );
};

export const template = {
  component: Email,
  subject: "¿Habéis podido revisar el presupuesto? — Momento280",
  displayName: "Recordatorio de presupuesto 1 (5 días)",
  previewData: {
    nombre: "Laura",
    lugar: "Mas Terrats",
    enlace: "https://app.momento280.com/presupuesto/00000000-0000-0000-0000-000000000000",
  },
} satisfies TemplateEntry;
