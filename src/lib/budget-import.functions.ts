import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { extractBudgetLines } from "./budget-import.server";

const input = z
  .object({
    text: z.string().max(40_000),
    images: z.array(z.string().startsWith("data:image/").max(4_000_000)).max(3),
  })
  .refine((d) => d.text.trim().length > 0 || d.images.length > 0);

/** Reads the lines of an external budget (PDF text or page pictures). Team only. */
export const readBudgetDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }) => {
    const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (check.data !== true) throw new Error("Solo el equipo de Momento280 puede importar presupuestos");
    return extractBudgetLines(data);
  });
