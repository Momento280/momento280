import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sendPendingNotificationEmails } from "./notification-emails.server";

/** Emails the notifications produced by a change someone has just made. Returns nothing about them. */
export const flushNotificationEmails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<{ ok: true }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await sendPendingNotificationEmails(supabaseAdmin);
    return { ok: true };
  });
