import type { SupabaseClient } from "@supabase/supabase-js";
import { EmailAPIError } from "@lovable.dev/email-js";
import type { Database } from "@/integrations/supabase/types";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import { appointmentReminderDue, notificationTab } from "@/lib/rules";

/** Address people open the platform at; links in emails point here. */
export const APP_URL = "https://momento-wedding-compass.lovable.app";

/** Notification types that are also sent by email. Lead and deadline reminders for the team stay in the bell only. */
const EMAILED_TYPES = [
  "budget_sent",
  "budget_updated",
  "invoice_issued",
  "design_new",
  "design_updated",
  "design_comment",
  "design_modification",
  "seating_change",
  "seating_locked",
  "wedding_status",
  "guests_imported",
  "prospect_accepted",
  "wedding_request",
  "budget_quantity_changed",
  "logistics_updated",
];

/** Example accounts have made-up addresses: writing to them would only bounce. */
const isRealAddress = (email: string | null | undefined): email is string => !!email && !email.toLowerCase().endsWith("@demo.com");

function isDomainPending(error: unknown) {
  return error instanceof EmailAPIError && error.code === "domain_not_verified";
}

/**
 * Emails the recent notifications that have not been emailed yet, each one at most once:
 * the row is claimed before sending and released if the send fails.
 */
export async function sendPendingNotificationEmails(admin: SupabaseClient<Database>): Promise<{ sent: number }> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const pending = await admin
    .from("notifications")
    .select("id, user_id, type, title, body, entity, entity_id")
    .is("emailed_at", null)
    .in("type", EMAILED_TYPES)
    .gte("created_at", since)
    .order("created_at")
    .limit(60);
  if (pending.error || pending.data.length === 0) return { sent: 0 };
  const userIds = [...new Set(pending.data.map((n) => n.user_id))];
  const [profiles, roles] = await Promise.all([
    admin.from("profiles").select("id, full_name, email").in("id", userIds),
    admin.from("user_roles").select("user_id, role").in("user_id", userIds),
  ]);
  const profileOf = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  const roleOf = new Map((roles.data ?? []).map((r) => [r.user_id, r.role]));

  let sent = 0;
  for (const n of pending.data) {
    const claim = await admin.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", n.id).is("emailed_at", null).select("id");
    if (claim.error || claim.data.length === 0) continue;
    const profile = profileOf.get(n.user_id);
    if (!profile || !isRealAddress(profile.email)) continue;
    const enlace =
      n.entity === "wedding" && n.entity_id
        ? roleOf.get(n.user_id) === "cliente"
          ? `${APP_URL}/mi-boda`
          : `${APP_URL}/bodas/${n.entity_id}?tab=${notificationTab(n.type)}`
        : n.entity === "prospect" && n.entity_id
          ? `${APP_URL}/prospeccion/${n.entity_id}`
          : APP_URL;
    try {
      const result = await sendTemplateEmail("notificacion-cambio", profile.email, {
        templateData: { nombre: profile.full_name, titulo: n.title, texto: n.body ?? "", enlace },
        idempotencyKey: `notification-${n.id}`,
        replyTo: "hola@momento280.com",
      });
      if (result.sent) sent += 1;
    } catch (error) {
      await admin.from("notifications").update({ emailed_at: null }).eq("id", n.id);
      console.error("notification email failed", n.type, error instanceof EmailAPIError ? error.code : error instanceof Error ? error.message : "unknown");
      if (isDomainPending(error)) break;
    }
  }
  return { sent };
}

type Attendee = { name?: string; email?: string };

/** Emails the attendees of tomorrow's appointments, once per appointment. */
export async function sendAppointmentReminders(admin: SupabaseClient<Database>, now: Date = new Date()): Promise<{ sent: number }> {
  const upcoming = await admin
    .from("appointments")
    .select("id, title, start_at, location, attendees, wedding_id")
    .eq("reminder_sent", false)
    .gte("start_at", now.toISOString())
    .lte("start_at", new Date(now.getTime() + 2 * 86_400_000).toISOString());
  if (upcoming.error) return { sent: 0 };
  let sent = 0;
  for (const appt of upcoming.data.filter((a) => appointmentReminderDue(a.start_at, now))) {
    const wedding = appt.wedding_id ? await admin.from("weddings").select("name").eq("id", appt.wedding_id).maybeSingle() : null;
    const hora = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(appt.start_at));
    const attendees = (Array.isArray(appt.attendees) ? appt.attendees : []) as Attendee[];
    let blocked = false;
    for (const person of attendees) {
      if (!isRealAddress(person.email)) continue;
      try {
        const result = await sendTemplateEmail("recordatorio-cita", person.email, {
          templateData: { nombre: person.name ?? "", cita: appt.title, hora, ubicacion: appt.location, boda: wedding?.data?.name ?? null },
          idempotencyKey: `appointment-${appt.id}-${appt.start_at}-${person.email}`,
          replyTo: "hola@momento280.com",
        });
        if (result.sent) sent += 1;
      } catch (error) {
        console.error("appointment reminder failed", error instanceof EmailAPIError ? error.code : error instanceof Error ? error.message : "unknown");
        blocked = true;
        if (isDomainPending(error)) return { sent };
      }
    }
    if (!blocked) await admin.from("appointments").update({ reminder_sent: true }).eq("id", appt.id);
  }
  return { sent };
}
