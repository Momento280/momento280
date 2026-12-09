import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { sendLeadEmail } from "@/lib/lead-emails.server";
import { sendAppointmentReminders, sendPendingNotificationEmails } from "@/lib/notification-emails.server";
import { followupEmailDue, madridHour } from "@/lib/rules";

const bodySchema = z.object({ kind: z.literal("daily"), force: z.boolean().optional() });

// Daily reminders: team notifications, follow-up emails to leads, appointment reminders and pending notification emails.
// The schedule fires at 7:00 and 8:00 UTC; only the run that lands on 9:00 in Spain does the work.
export const Route = createFileRoute("/api/public/jobs/lead-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const body = bodySchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return Response.json({ error: "Invalid body" }, { status: 400 });
        if (!body.data.force && madridHour() !== 9) return Response.json({ skipped: true });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const reminders = await supabaseAdmin.rpc("generate_reminders");
        if (reminders.error) console.error("generate_reminders failed", reminders.error.message);

        // Tomorrow's appointments and the notices the reminders above just created (seating lock…).
        const appointments = await sendAppointmentReminders(supabaseAdmin);
        const notices = await sendPendingNotificationEmails(supabaseAdmin);

        const leads = await supabaseAdmin
          .from("leads")
          .select("id, contact_name, email, wedding_date, status, last_contact_at, created_at")
          .not("status", "in", "(aceptado,descartado)")
          .not("email", "is", null);
        if (leads.error) {
          console.error("lead reminders: could not read leads", leads.error.message);
          return Response.json({ error: "Could not read leads" }, { status: 500 });
        }
        const sentRows = await supabaseAdmin.from("lead_emails").select("lead_id, template");
        const sentByLead = new Map<string, string[]>();
        for (const row of sentRows.data ?? []) {
          sentByLead.set(row.lead_id, [...(sentByLead.get(row.lead_id) ?? []), row.template]);
        }

        const now = new Date();
        let sent = 0;
        let notSent = 0;
        for (const lead of leads.data) {
          const due = followupEmailDue(lead, sentByLead.get(lead.id) ?? [], now);
          if (!due) continue;
          const outcome = await sendLeadEmail(supabaseAdmin, lead, due);
          if (outcome === "enviado") sent += 1;
          else notSent += 1;
          // Nothing will go out until the sender domain is verified: stop instead of failing once per lead.
          if (outcome === "dominio_pendiente") break;
        }
        return Response.json({ success: true, sent, notSent, appointments: appointments.sent, notices: notices.sent });
      },
    },
  },
});
