import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sendLeadEmail, type LeadEmailOutcome } from "./lead-emails.server";

/** Sends the "Presupuesto enviado" email once the team has moved a lead to that status. */
export const sendBudgetEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ leadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<{ outcome: LeadEmailOutcome | "no_aplica" }> => {
    const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (check.data !== true) throw new Error("Solo el equipo de Momento280 puede enviar emails a los leads");
    const lead = await context.supabase
      .from("leads")
      .select("id, contact_name, email, wedding_date, status")
      .eq("id", data.leadId)
      .maybeSingle();
    if (!lead.data || lead.data.status !== "presupuesto_enviado") return { outcome: "no_aplica" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return { outcome: await sendLeadEmail(supabaseAdmin, lead.data, "presupuesto_enviado") };
  });
