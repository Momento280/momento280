import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Result = { ok: true } | { ok: false; error: string };

const managedRole = z.enum(["planner", "cliente"]);

const createSchema = z.object({
  full_name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(40),
  role: managedRole,
  password: z.string().min(8).max(72),
});

const updateSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40),
  role: managedRole,
  password: z.string().min(8).max(72).nullable(),
});

function friendly(message: string): string {
  if (/already been registered|already registered/i.test(message)) return "Ya existe un usuario con ese email.";
  if (/weak|easy to guess/i.test(message)) return "Esa contraseña es demasiado fácil de adivinar. Elige otra más segura.";
  return "No se ha podido guardar el usuario. Inténtalo de nuevo.";
}

export const createUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => createSchema.parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (check.data !== true) throw new Error("Solo el equipo de Momento280 puede gestionar usuarios");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const created = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });
    if (created.error || !created.data.user) {
      console.error("createUser failed", created.error?.message);
      return { ok: false, error: friendly(created.error?.message ?? "") };
    }
    const id = created.data.user.id;
    await supabaseAdmin.from("profiles").update({ full_name: data.full_name, phone: data.phone || null }).eq("id", id);
    const role = await supabaseAdmin.from("user_roles").insert({ user_id: id, role: data.role });
    if (role.error) {
      console.error("role insert failed", role.error.message);
      return { ok: false, error: "El usuario se creó pero no se pudo asignar su rol." };
    }
    return { ok: true };
  });

export const updateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => updateSchema.parse(d))
  .handler(async ({ data, context }): Promise<Result> => {
    const check = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (check.data !== true) throw new Error("Solo el equipo de Momento280 puede gestionar usuarios");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const current = await supabaseAdmin.from("user_roles").select("role").eq("user_id", data.id);
    if (current.data?.some((r) => r.role === "admin")) {
      return { ok: false, error: "Las cuentas del equipo no se editan desde aquí." };
    }
    if (data.password) {
      const pw = await supabaseAdmin.auth.admin.updateUserById(data.id, { password: data.password });
      if (pw.error) return { ok: false, error: friendly(pw.error.message) };
    }
    await supabaseAdmin.from("profiles").update({ full_name: data.full_name, phone: data.phone || null }).eq("id", data.id);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id);
    await supabaseAdmin.from("user_roles").insert({ user_id: data.id, role: data.role });
    return { ok: true };
  });
