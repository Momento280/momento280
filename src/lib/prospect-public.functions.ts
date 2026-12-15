import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { sendPendingNotificationEmails } from "./notification-emails.server";

/**
 * Called by the public budget page right after a client accepts: emails the team the notice the
 * database has just created. Open to anyone, so it only acts for the link of a budget accepted
 * in the last day, and returns nothing about it.
 */
export const emailBudgetAccepted = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const accepted = await supabaseAdmin
      .from("prospects")
      .select("id")
      .eq("public_token", data.token)
      .eq("status", "aceptado")
      .gte("accepted_at", since)
      .maybeSingle();
    if (accepted.data) await sendPendingNotificationEmails(supabaseAdmin);
    return { ok: true };
  });
