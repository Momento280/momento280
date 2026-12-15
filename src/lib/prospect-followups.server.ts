import type { SupabaseClient } from "@supabase/supabase-js";
import { EmailAPIError } from "@lovable.dev/email-js";
import type { Database } from "@/integrations/supabase/types";
import { BUDGET_CONTACT_EMAIL } from "@/lib/email-templates/prospect-email-layout";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import { isEmail, prospectFollowupDue, publicBudgetUrl } from "@/lib/rules";

export const FOLLOWUP_COLUMNS =
  "id, contact_name, contact_email, venue, public_token, status, sent_at, accepted_at, first_reminder_sent_at, second_reminder_sent_at";

export type FollowupProspectRow = {
  id: string;
  contact_name: string;
  contact_email: string | null;
  venue: string | null;
  public_token: string;
  status: string;
  sent_at: string | null;
  accepted_at: string | null;
  first_reminder_sent_at: string | null;
  second_reminder_sent_at: string | null;
};

export type ReminderOutcome =
  | "enviado"
  | "sin_email"
  | "ya_enviado"
  | "bloqueado"
  | "dominio_pendiente"
  | "fallido";

const TEMPLATES = { first: "recordatorio-presupuesto-1", second: "recordatorio-presupuesto-2" } as const;

/**
 * Emails one budget reminder to a prospect. The reminder is written on the prospect before the
 * email leaves, so two runs can never send it twice, and taken back when the send fails so a
 * later run tries again. The first reminder also moves the prospect to «Seguimiento». A second
 * reminder asked for by hand after both went out is simply sent again.
 */
export async function sendProspectReminder(
  db: SupabaseClient<Database>,
  p: FollowupProspectRow,
  kind: "first" | "second",
): Promise<ReminderOutcome> {
  const to = p.contact_email?.trim() ?? "";
  if (!isEmail(to)) return "sin_email";
  if (p.accepted_at) return "ya_enviado";

  const now = new Date().toISOString();
  const claims = kind === "first" || !p.second_reminder_sent_at;
  if (claims) {
    const claim =
      kind === "first"
        ? await db
            .from("prospects")
            .update({ first_reminder_sent_at: now, status: "seguimiento" })
            .eq("id", p.id)
            .is("first_reminder_sent_at", null)
            .is("accepted_at", null)
            .select("id")
        : await db
            .from("prospects")
            .update({ second_reminder_sent_at: now })
            .eq("id", p.id)
            .is("second_reminder_sent_at", null)
            .is("accepted_at", null)
            .select("id");
    if (claim.error) {
      console.error("prospect reminder claim failed", kind, p.id, claim.error.message);
      return "fallido";
    }
    if (claim.data.length === 0) return "ya_enviado";
  }
  const release = async () => {
    if (!claims) return;
    const back =
      kind === "first"
        ? { first_reminder_sent_at: null, status: p.status }
        : { second_reminder_sent_at: null };
    const undone = await db.from("prospects").update(back).eq("id", p.id).is("accepted_at", null);
    if (undone.error) console.error("prospect reminder release failed", p.id, undone.error.message);
  };

  try {
    const result = await sendTemplateEmail(TEMPLATES[kind], to, {
      templateData: {
        nombre: p.contact_name,
        lugar: p.venue,
        enlace: publicBudgetUrl(p.public_token),
      },
      idempotencyKey: `prospect-reminder-${kind}-${p.id}-${Date.parse(now)}`,
      replyTo: BUDGET_CONTACT_EMAIL,
    });
    // An address that refuses our emails keeps the reminder as sent: trying again would not help.
    return result.sent ? "enviado" : "bloqueado";
  } catch (error) {
    await release();
    const code = error instanceof EmailAPIError ? error.code : undefined;
    console.error(
      "prospect reminder send failed",
      kind,
      p.id,
      code ?? (error instanceof Error ? error.message : "unknown"),
    );
    return code === "domain_not_verified" ? "dominio_pendiente" : "fallido";
  }
}

export type FollowupSummary = {
  checked: number;
  firstReminders: number;
  secondReminders: number;
  noReply: number;
  notSent: number;
};

/** The daily pass over prospects waiting on the client: reminders at 5 and 10 days, no reply at 15. */
export async function runProspectFollowups(
  admin: SupabaseClient<Database>,
  now: Date = new Date(),
): Promise<FollowupSummary> {
  const summary: FollowupSummary = {
    checked: 0,
    firstReminders: 0,
    secondReminders: 0,
    noReply: 0,
    notSent: 0,
  };
  const waiting = await admin
    .from("prospects")
    .select(FOLLOWUP_COLUMNS)
    .in("status", ["presupuesto_enviado", "seguimiento"])
    .not("sent_at", "is", null)
    .is("accepted_at", null);
  if (waiting.error) {
    console.error("prospect followups: could not read prospects", waiting.error.message);
    throw new Error("Could not read prospects");
  }
  summary.checked = waiting.data.length;

  for (const p of waiting.data) {
    const due = prospectFollowupDue(p, now);
    if (!due) continue;
    if (due === "no_reply") {
      const marked = await admin
        .from("prospects")
        .update({ status: "sin_respuesta" })
        .eq("id", p.id)
        .eq("status", "seguimiento")
        .is("accepted_at", null)
        .select("id");
      if (marked.error) console.error("prospect followups: no reply failed", p.id, marked.error.message);
      else if (marked.data.length > 0) summary.noReply += 1;
      continue;
    }
    const kind = due === "first_reminder" ? "first" : "second";
    const outcome = await sendProspectReminder(admin, p, kind);
    console.info("prospect followups:", due, p.id, outcome);
    if (outcome === "enviado") {
      if (kind === "first") summary.firstReminders += 1;
      else summary.secondReminders += 1;
    } else summary.notSent += 1;
    // Nothing will go out until the sender domain is verified: stop instead of failing once each.
    if (outcome === "dominio_pendiente") break;
  }
  console.info("prospect followups: done", JSON.stringify(summary));
  return summary;
}
