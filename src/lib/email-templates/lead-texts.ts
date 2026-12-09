import type { LeadEmailKey } from "@/lib/rules";

/** Default texts of the lead emails; the team can change them in "Plantillas de email". */
export const LEAD_EMAIL_DEFAULTS: Record<LeadEmailKey, { subject: string; body: string }> = {
  primer_contacto: {
    subject: "Hola [nombre] — tu boda con Momento280",
    body: `Hola [nombre],

Gracias por escribirnos. Hemos recibido vuestra consulta y nos hace mucha ilusión que hayáis pensado en Momento280 para vuestra boda.

Somos un atelier de cartelería y papelería para bodas: welcomes, seating plans, minutas, meseros y todos los detalles que visten el día.

Nos encantaría conoceros y escuchar vuestra idea. ¿Os va bien que agendemos una llamada o una visita al atelier esta semana? Basta con responder a este email.

Un abrazo,
El equipo de Momento280`,
  },
  recordatorio: {
    subject: "¿Seguimos hablando de [fecha_boda]?",
    body: `Hola [nombre],

Solo queríamos recordaros que seguimos aquí para lo que necesitéis. Si os han surgido dudas o queréis darle una vuelta a la propuesta, estaremos encantados de ayudaros.

Os lo comentamos con cariño: las fechas se van reservando, así que si queréis que os guardemos la vuestra, decídnoslo cuando os vaya bien.

Podéis responder a este email o escribirnos por WhatsApp.

Un abrazo,
El equipo de Momento280`,
  },
  presupuesto_enviado: {
    subject: "Tu presupuesto de Momento280 está listo",
    body: `Hola [nombre],

Vuestro presupuesto de Momento280 ya está listo. Revisadlo con calma y contadnos cualquier duda o cambio que queráis hacer: lo ajustamos juntos.

Para confirmar la reserva de vuestra fecha pedimos una señal del 75 % del presupuesto.

Un abrazo,
El equipo de Momento280`,
  },
};
