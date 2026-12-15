import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isEmail, prospectStatusAfterSend } from "@/lib/rules";
import { sendProspectBudgetEmail } from "./prospect-budget-email.server";

export type SendProspectBudgetResult =
  | { ok: true; email: string; pdf: boolean }
  | {
      ok: false;
      error: "sin_email" | "sin_lineas" | "bloqueado" | "dominio_pendiente" | "fallido";
    };

/**
 * Emails a prospect their budget (link to the public page plus the PDF) and marks it as sent.
 * Team only. The address is the one saved on the prospect, never one sent by the browser.
 */
export const sendProspectBudget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ prospectId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<SendProspectBudgetResult> => {
    const db = context.supabase;
    const check = await db.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (check.data !== true) throw new Error("Solo el equipo de Momento280 puede enviar presupuestos");

    const [prospect, items, studio] = await Promise.all([
      db
        .from("prospects")
        .select("id, contact_name, contact_email, wedding_date, venue, public_token, status")
        .eq("id", data.prospectId)
        .maybeSingle(),
      db
        .from("prospect_budget_items")
        .select("name, description, quantity, unit_price, category, rejected")
        .eq("prospect_id", data.prospectId)
        .order("position")
        .order("created_at"),
      db.from("studio_settings").select("legal_name, iban").maybeSingle(),
    ]);
    if (prospect.error || !prospect.data || items.error) return { ok: false, error: "fallido" };
    const email = prospect.data.contact_email?.trim() ?? "";
    if (!isEmail(email)) return { ok: false, error: "sin_email" };
    if (items.data.length === 0) return { ok: false, error: "sin_lineas" };

    const outcome = await sendProspectBudgetEmail(email, prospect.data, items.data, {
      holder: studio.data?.legal_name ?? "",
      iban: studio.data?.iban ?? "",
    });
    if (!outcome.sent) return { ok: false, error: outcome.reason };

    const saved = await db
      .from("prospects")
      .update({
        status: prospectStatusAfterSend(prospect.data.status),
        sent_at: new Date().toISOString(),
      })
      .eq("id", prospect.data.id);
    if (saved.error) console.error("prospect sent mark failed", saved.error.message);
    return { ok: true, email, pdf: outcome.pdf };
  });
