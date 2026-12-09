import type { TemplateEntry } from "./registry";
import { NoticeEmail, type NoticeEmailProps } from "./notice-layout";

export const template = {
  component: (props: NoticeEmailProps) => <NoticeEmail {...props} />,
  subject: (data) => data["titulo"] || "Novedades en vuestra boda",
  displayName: "Aviso de cambio en una boda",
  previewData: { nombre: "Laura", titulo: "Nuevo diseño: Welcome para Boda Laura & Marc", texto: "Ya podéis verlo y comentarlo.", enlace: "https://www.momento280.com" },
} satisfies TemplateEntry;
