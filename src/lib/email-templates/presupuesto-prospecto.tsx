import { Link, Text } from "@react-email/components";
import type { TemplateEntry } from "./registry";
import {
  BUDGET_CONTACT_EMAIL,
  BudgetButton,
  ProspectEmail,
  WHATSAPP_URL,
  link,
  paragraph,
} from "./prospect-email-layout";

export interface ProspectBudgetEmailProps {
  nombre?: string;
  lugar?: string | null;
  /** Wedding date already written out, such as "8 de mayo de 2027". */
  fecha?: string | null;
  enlace?: string;
  /** Whether the PDF travels with the email. */
  conPdf?: boolean;
}

const Email = ({ nombre, lugar, fecha, enlace, conPdf = true }: ProspectBudgetEmailProps) => {
  const where = lugar?.trim() ? ` en ${lugar.trim()}` : "";
  const when = fecha?.trim() ? ` el ${fecha.trim()}` : "";
  const intro = `Os enviamos el presupuesto para vuestra boda${where}${when}.`;
  return (
    <ProspectEmail preview={intro} nombre={nombre}>
      <Text style={paragraph}>{intro}</Text>
      <Text style={paragraph}>
        Podéis revisarlo, ajustarlo y aceptarlo directamente desde este enlace:
      </Text>
      <BudgetButton enlace={enlace} />
      {conPdf && (
        <Text style={paragraph}>También os lo adjuntamos en PDF por si preferís guardarlo.</Text>
      )}
      <Text style={paragraph}>
        Si tenéis cualquier duda, estamos a vuestra disposición:
        <br />
        📱 WhatsApp:{" "}
        <Link href={WHATSAPP_URL} style={link}>
          687 816 844
        </Link>
        <br />
        📧 Email:{" "}
        <Link href={`mailto:${BUDGET_CONTACT_EMAIL}`} style={link}>
          {BUDGET_CONTACT_EMAIL}
        </Link>
      </Text>
    </ProspectEmail>
  );
};

export const template = {
  component: Email,
  subject: "Presupuesto para vuestra boda — Momento280",
  displayName: "Presupuesto por email (prospecto)",
  previewData: {
    nombre: "Laura",
    lugar: "Mas Terrats",
    fecha: "8 de mayo de 2027",
    enlace: "https://app.momento280.com/presupuesto/00000000-0000-0000-0000-000000000000",
    conPdf: true,
  },
} satisfies TemplateEntry;
