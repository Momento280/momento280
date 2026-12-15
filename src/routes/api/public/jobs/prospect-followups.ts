import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { runProspectFollowups } from "@/lib/prospect-followups.server";
import { madridHour } from "@/lib/rules";

const bodySchema = z.object({ kind: z.literal("daily"), force: z.boolean().optional() });

// Daily follow-up of prospects with a budget sent: reminders at 5 and 10 days, «Sin respuesta» at 15.
// The schedule fires at 8:00 and 9:00 UTC; only the run that lands on 10:00 in Spain does the work.
export const Route = createFileRoute("/api/public/jobs/prospect-followups")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const body = bodySchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return Response.json({ error: "Invalid body" }, { status: 400 });
        if (!body.data.force && madridHour() !== 10) {
          console.info("prospect followups: skipped, not 10:00 in Spain");
          return Response.json({ skipped: true });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        try {
          return Response.json({ success: true, ...(await runProspectFollowups(supabaseAdmin)) });
        } catch {
          return Response.json({ error: "Could not run the follow-ups" }, { status: 500 });
        }
      },
    },
  },
});
