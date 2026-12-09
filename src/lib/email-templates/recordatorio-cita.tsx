import type { TemplateEntry } from "./registry";
import { NoticeEmail, type NoticeEmailProps } from "./notice-layout";

interface Props extends NoticeEmailProps {
  cita?: string;
  hora?: string;
  ubicacion?: string | null;
  boda?: string | null;
}

function sentence({ cita = "una cita", hora, ubicacion, boda }: Props) {
  return `Mañana tienes ${cita}${hora ? ` a las ${hora}` : ""}${ubicacion ? ` en ${ubicacion}` : ""}${boda ? ` para la boda de ${boda.replace(/^Boda\s+/i, "")}` : ""}.`;
}

export const template = {
  component: (props: Props) => <NoticeEmail nombre={props.nombre ?? ""} titulo={`Recordatorio: ${sentence(props)}`} texto={props.texto ?? ""} {...(props.enlace ? { enlace: props.enlace } : {})} />,
  subject: (data) => `Recordatorio: mañana, ${data["cita"] ?? "cita con Momento280"}`,
  displayName: "Recordatorio de cita (24 h antes)",
  previewData: { nombre: "Ana", cita: "Visita técnica finca", hora: "17:00", ubicacion: "Finca La Masia", boda: "Boda Laura & Marc" },
} satisfies TemplateEntry;
