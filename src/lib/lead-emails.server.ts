import type { SupabaseClient } from "@supabase/supabase-js";
import { EmailAPIError } from "@lovable.dev/email-js";
import type { Database } from "@/integrations/supabase/types";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import type { LeadEmailKey } from "@/lib/rules";

/** Registered email template for each editable text in "Plantillas de email". */
const TEMPLATE_NAMES: Record<LeadEmailKey, string> = {
  primer_contacto: "primer-contacto",
  recordatorio: "recordatorio-seguimiento",
  presupuesto_enviado: "presupuesto-enviado",
};

export type LeadEmailOutcome = "enviado" | "ya_enviado" | "sin_email" | "bloqueado" | "dominio_pendiente" | "fallido";

type LeadForEmail = { id: string; contact_name: string; email: string | null; wedding_date: string | null };

/**
 * Sends one automatic email to a lead, at most once per lead and template.
 * The row in lead_emails is claimed before sending so two runs can never send twice;
 * it is released when the send fails, so a later run can try again.
 */
export async function sendLeadEmail(
  admin: SupabaseClient<Database>,
  lead: LeadForEmail,
  key: LeadEmailKey,
): Promise<LeadEmailOutcome> {
  if (!lead.email) return "sin_email";

  const claim = await admin.from("lead_emails").insert({ lead_id: lead.id, template: key }).select("id").single();
  if (claim.error) {
    if (claim.error.code === "23505") return "ya_enviado";
    console.error("lead email claim failed", key, claim.error.message);
    return "fallido";
  }
  const claimId = claim.data.id;

  try {
    const texts = await admin.from("email_templates").select("subject, body").eq("key", key).maybeSingle();
    const result = await sendTemplateEmail(TEMPLATE_NAMES[key], lead.email, {
      templateData: {
        nombre: lead.contact_name,
        fecha_boda: lead.wedding_date,
        ...(texts.data ? { asunto: texts.data.subject, texto: texts.data.body } : {}),
      },
      idempotencyKey: `lead-${key}-${lead.id}`,
      replyTo: "hola@momento280.com",
    });
    if (!result.sent) {
      await admin.from("lead_emails").update({ status: "bloqueado" }).eq("id", claimId);
      return "bloqueado";
    }
    await admin.from("lead_emails").update({ status: "enviado", sent_at: new Date().toISOString() }).eq("id", claimId);
    return "enviado";
  } catch (error) {
    await admin.from("lead_emails").delete().eq("id", claimId);
    const code = error instanceof EmailAPIError ? error.code : undefined;
    console.error("lead email send failed", key, code ?? (error instanceof Error ? error.message : "unknown"));
    return code === "domain_not_verified" ? "dominio_pendiente" : "fallido";
  }
}
