import { Link, Text } from "@react-email/components";
import type { TemplateEntry } from "./registry";
import { BudgetButton, ProspectEmail, WHATSAPP_URL, link, paragraph } from "./prospect-email-layout";
import type { BudgetReminderProps } from "./recordatorio-presupuesto-1";

const INTRO =
  "Os escribimos de nuevo por el presupuesto para vuestra boda. Sabemos que organizar una boda es mucho trabajo y hay mil decisiones que tomar.";

const Email = ({ nombre, enlace }: BudgetReminderProps) => (
  <ProspectEmail preview={INTRO} nombre={nombre}>
    <Text style={paragraph}>{INTRO}</Text>
    <Text style={paragraph}>
      Si necesitáis algún cambio en el presupuesto o queréis que lo revisemos juntos, estamos a un
      mensaje de distancia:
      <br />
      📱 WhatsApp:{" "}
      <Link href={WHATSAPP_URL} style={link}>
        687 816 844
      </Link>
    </Text>
    <Text style={paragraph}>También podéis verlo y ajustarlo aquí:</Text>
    <BudgetButton enlace={enlace} />
  </ProspectEmail>
);

export const template = {
  component: Email,
  subject: "Seguimos a vuestra disposición — Momento280",
  displayName: "Recordatorio de presupuesto 2 (10 días)",
  previewData: {
    nombre: "Laura",
    enlace: "https://app.momento280.com/presupuesto/00000000-0000-0000-0000-000000000000",
  },
} satisfies TemplateEntry;
