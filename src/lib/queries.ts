import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isLang, type Lang } from "@/lib/i18n";

export type Role = "admin" | "planner" | "cliente";
export type Me = { id: string; email: string; fullName: string; role: Role | null; lang: Lang };
export type Lead = Tables<"leads">;
export type Wedding = Tables<"weddings">;
export type AppUser = Tables<"profiles"> & { role: Role | null };

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// The row type is passed explicitly: inferring it from the client's result union collapses to never.
function maybe<T>(res: { data: unknown; error: { message: string } | null }): T | null {
  if (res.error) throw new Error(res.error.message);
  return (res.data as T | null) ?? null;
}

export const meQuery = queryOptions({
  queryKey: ["me"],
  staleTime: 5 * 60_000,
  queryFn: async (): Promise<Me | null> => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) return null;
    const [profile, roles] = await Promise.all([
      supabase.from("profiles").select("full_name, lang").eq("id", user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id),
    ]);
    return {
      id: user.id,
      email: user.email ?? "",
      fullName: profile.data?.full_name || user.email || "",
      role: roles.data?.[0]?.role ?? null,
      lang: isLang(profile.data?.lang) ? profile.data.lang : ("es" as const),
    };
  },
});

export const leadsQuery = queryOptions({
  queryKey: ["leads"],
  queryFn: async () =>
    must(await supabase.from("leads").select("*").order("created_at", { ascending: false })),
});

export const leadQuery = (id: string) =>
  queryOptions({
    queryKey: ["leads", id],
    queryFn: async () => {
      const [lead, activities, wedding] = await Promise.all([
        supabase.from("leads").select("*").eq("id", id).maybeSingle(),
        supabase
          .from("lead_activities")
          .select("*")
          .eq("lead_id", id)
          .order("occurred_at", { ascending: false }),
        supabase.from("weddings").select("id, name").eq("lead_id", id).limit(1),
      ]);
      const l = maybe<Lead>(lead);
      if (!l) return null;
      return { lead: l, activities: must(activities), wedding: must(wedding)[0] ?? null };
    },
  });

export const usersQuery = queryOptions({
  queryKey: ["users"],
  queryFn: async (): Promise<AppUser[]> => {
    const [profiles, roles] = await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    const byUser = new Map(must(roles).map((r) => [r.user_id, r.role]));
    return must(profiles).map((p) => ({ ...p, role: byUser.get(p.id) ?? null }));
  },
});

export const weddingsQuery = queryOptions({
  queryKey: ["weddings"],
  queryFn: async () => must(await supabase.from("weddings").select("*").order("wedding_date")),
});

export const weddingQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id],
    queryFn: async () =>
      maybe<Wedding>(await supabase.from("weddings").select("*").eq("id", id).maybeSingle()),
  });

export const weddingClientsQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id, "clients"],
    queryFn: async () =>
      must(await supabase.from("wedding_clients").select("user_id").eq("wedding_id", id)),
  });

export const weddingNotesQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id, "notes"],
    queryFn: async () =>
      maybe<{ notes: string }>(
        await supabase.from("wedding_notes").select("notes").eq("wedding_id", id).maybeSingle(),
      ),
  });

export const budgetQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id, "budget"],
    queryFn: async () => {
      const [budget, items] = await Promise.all([
        supabase.from("budgets").select("*").eq("wedding_id", id).maybeSingle(),
        supabase
          .from("budget_items")
          .select("*")
          .eq("wedding_id", id)
          .order("position")
          .order("created_at"),
      ]);
      return { budget: maybe<Tables<"budgets">>(budget), items: must(items) };
    },
  });

/** Internal costs of every budget line of a wedding, with the supplier's name. Team only. */
export const budgetItemCostsQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["weddings", weddingId, "costs"],
    queryFn: async () =>
      must(
        await supabase
          .from("budget_item_costs")
          .select("*, supplier:suppliers(name), item:budget_items!inner(wedding_id)")
          .eq("item.wedding_id", weddingId)
          .order("created_at"),
      ),
  });

/** Everything needed to work out margins across all weddings. Team only. */
export const marginsQuery = queryOptions({
  queryKey: ["weddings", "margins"],
  staleTime: 0,
  queryFn: async () => {
    const [items, costs, products] = await Promise.all([
      supabase
        .from("budget_items")
        .select("id, wedding_id, product_id, category, quantity, unit_price, rejected"),
      supabase
        .from("budget_item_costs")
        .select("budget_item_id, quantity, unit_price, work_hours, hour_rate"),
      supabase.from("products").select("id, category"),
    ]);
    return { items: must(items), costs: must(costs), products: must(products) };
  },
});

export const designsQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id, "designs"],
    queryFn: async () => {
      const [designs, comments, modifications] = await Promise.all([
        supabase
          .from("designs")
          .select("*")
          .eq("wedding_id", id)
          .order("created_at", { ascending: false }),
        supabase.from("design_comments").select("*").eq("wedding_id", id).order("created_at"),
        supabase.from("design_modifications").select("*").eq("wedding_id", id).order("created_at"),
      ]);
      return {
        designs: must(designs),
        comments: must(comments),
        modifications: must(modifications),
      };
    },
  });

export const seatingQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id, "seating"],
    queryFn: async () => {
      const [tables, guests, changes, menus, allergens] = await Promise.all([
        supabase.from("seating_tables").select("*").eq("wedding_id", id).order("position"),
        supabase.from("guests").select("*").eq("wedding_id", id).order("created_at"),
        supabase
          .from("seating_changes")
          .select("*")
          .eq("wedding_id", id)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("wedding_menus")
          .select("*")
          .eq("wedding_id", id)
          .order("position")
          .order("created_at"),
        supabase
          .from("allergens")
          .select("*")
          .or(`wedding_id.is.null,wedding_id.eq.${id}`)
          .order("created_at"),
      ]);
      return {
        tables: must(tables),
        guests: must(guests),
        changes: must(changes),
        menus: must(menus),
        allergens: must(allergens),
      };
    },
  });

export const milestonesQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id, "milestones"],
    queryFn: async () =>
      must(await supabase.from("milestones").select("*").eq("wedding_id", id).order("due_date")),
  });

export const weddingSuppliersQuery = (id: string) =>
  queryOptions({
    queryKey: ["weddings", id, "suppliers"],
    queryFn: async () =>
      must(await supabase.from("wedding_suppliers").select("*").eq("wedding_id", id)),
  });

export const suppliersQuery = queryOptions({
  queryKey: ["suppliers"],
  queryFn: async () => must(await supabase.from("suppliers").select("*").order("name")),
});

export const productsQuery = queryOptions({
  queryKey: ["products"],
  queryFn: async () =>
    must(await supabase.from("products").select("*").order("category").order("name")),
});

export const templatesQuery = queryOptions({
  queryKey: ["templates"],
  queryFn: async () => must(await supabase.from("email_templates").select("*").order("name")),
});

export const leadEmailsQuery = (leadId: string) =>
  queryOptions({
    queryKey: ["leads", leadId, "emails"],
    queryFn: async () =>
      must(
        await supabase
          .from("lead_emails")
          .select("id, template, sent_at")
          .eq("lead_id", leadId)
          .eq("status", "enviado")
          .order("sent_at"),
      ),
  });

export const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  refetchInterval: 5 * 60_000,
  queryFn: async () =>
    must(
      await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(40),
    ),
});

/** All appointments, for the team's calendar. */
export const appointmentsQuery = queryOptions({
  queryKey: ["appointments"],
  queryFn: async () => must(await supabase.from("appointments").select("*").order("start_at")),
});

/** Upcoming appointments linked to one wedding, visible to everyone with access to it. */
export const weddingAppointmentsQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["appointments", "wedding", weddingId],
    queryFn: async () =>
      must(
        await supabase
          .from("appointments")
          .select("id, title, appointment_type, start_at, end_at, location")
          .eq("wedding_id", weddingId)
          .gte("end_at", new Date().toISOString())
          .order("start_at")
          .limit(5),
      ),
  });

export const allWeddingClientsQuery = queryOptions({
  queryKey: ["weddings", "all-clients"],
  queryFn: async () => must(await supabase.from("wedding_clients").select("wedding_id, user_id")),
});

export type Prospect = Tables<"prospects">;

/** Potential clients and their budget lines (amounts only), for the list and its summary. Team only. */
export const prospectsQuery = queryOptions({
  queryKey: ["prospects"],
  queryFn: async () => {
    const [prospects, items] = await Promise.all([
      supabase.from("prospects").select("*").order("created_at", { ascending: false }),
      supabase.from("prospect_budget_items").select("prospect_id, quantity, unit_price, rejected"),
    ]);
    return { prospects: must(prospects), items: must(items) };
  },
});

export const prospectQuery = (id: string) =>
  queryOptions({
    queryKey: ["prospects", id],
    queryFn: async () => {
      const [prospect, items, costs] = await Promise.all([
        supabase.from("prospects").select("*").eq("id", id).maybeSingle(),
        supabase
          .from("prospect_budget_items")
          .select("*")
          .eq("prospect_id", id)
          .order("position")
          .order("created_at"),
        supabase
          .from("prospect_item_costs")
          .select("*, supplier:suppliers(name), item:prospect_budget_items!inner(prospect_id)")
          .eq("item.prospect_id", id)
          .order("created_at"),
      ]);
      const p = maybe<Prospect>(prospect);
      if (!p) return null;
      return { prospect: p, items: must(items), costs: must(costs) };
    },
  });

export type PublicBudgetLine = {
  id: string;
  category: string | null;
  name: string;
  description: string | null;
  quantity: number;
  unit_price: number;
  rejected: boolean;
};
export type PublicBudget =
  | { unavailable: true }
  | {
      unavailable: false;
      contact_name: string;
      wedding_date: string | null;
      venue: string | null;
      status: string;
      accepted_at: string | null;
      vat_percentage: number;
      items: PublicBudgetLine[];
    };

/** What a client sees through the public link of their budget; null when the link matches nothing. No sign-in. */
export const publicBudgetQuery = (token: string) =>
  queryOptions({
    queryKey: ["public-budget", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_prospect_by_token", { p_token: token });
      if (error) throw new Error(error.message);
      return (data ?? null) as PublicBudget | null;
    },
  });

/** Invoices of a wedding (its budget), newest first, with their lines. Planner and couple only get issued ones. */
export const invoicesQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["weddings", weddingId, "invoices"],
    queryFn: async () => {
      const invoices = must(
        await supabase
          .from("invoices")
          .select("*, items:invoice_items(*)")
          .eq("budget_id", weddingId)
          .order("created_at", { ascending: false }),
      );
      return invoices.map((i) => ({
        ...i,
        items: [...i.items].sort((a, b) => a.position - b.position),
      }));
    },
  });

export const weddingBillingQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["weddings", weddingId, "billing"],
    queryFn: async () =>
      maybe<Tables<"wedding_billing">>(
        await supabase
          .from("wedding_billing")
          .select("*")
          .eq("wedding_id", weddingId)
          .maybeSingle(),
      ),
  });

/** Momento280's own billing details, printed on every invoice. */
export const studioSettingsQuery = queryOptions({
  queryKey: ["studio-settings"],
  queryFn: async () =>
    maybe<Tables<"studio_settings">>(
      await supabase.from("studio_settings").select("*").maybeSingle(),
    ),
});

/** Reference prices per supplier and product, with the supplier's name. Team only. */
export const supplierPricesQuery = queryOptions({
  queryKey: ["supplier-prices"],
  queryFn: async () =>
    must(
      await supabase
        .from("supplier_prices")
        .select("*, supplier:suppliers(name)")
        .order("product_name")
        .order("valid_from", { ascending: false }),
    ),
});

/** Hourly rate and default work hours per piece type. Team only. */
export const costSettingsQuery = queryOptions({
  queryKey: ["cost-settings"],
  queryFn: async () =>
    maybe<Tables<"cost_settings">>(await supabase.from("cost_settings").select("*").maybeSingle()),
});

/** Quantities the planner changed in a wedding's budget, newest first. Team only. */
export const budgetChangesQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["weddings", weddingId, "budget", "changes"],
    queryFn: async () =>
      must(
        await supabase
          .from("budget_changes")
          .select("*")
          .eq("wedding_id", weddingId)
          .order("created_at", { ascending: false })
          .limit(30),
      ),
  });

/** Transport and set-up details of a wedding. Team and its planner. */
export const logisticsQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["weddings", weddingId, "logistics"],
    queryFn: async () =>
      maybe<Tables<"wedding_logistics">>(
        await supabase
          .from("wedding_logistics")
          .select("*")
          .eq("wedding_id", weddingId)
          .maybeSingle(),
      ),
  });
