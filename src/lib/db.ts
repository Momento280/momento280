import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase as real } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { createDemoClient } from "@/lib/demo/client";
import { demoExpired, isDemo } from "@/lib/demo/mode";

type Client = SupabaseClient<Database>;
const demo = createDemoClient(real as unknown as Parameters<typeof createDemoClient>[0]);

/**
 * The database client every screen uses. Outside the demo it is the real one; during a demo visit
 * every call is answered from example data in the browser and nothing reaches the real database.
 */
export const supabase: Client = new Proxy({} as Client, {
  get(_target, prop) {
    const demoOn = isDemo();
    // A demo screen left open past its time never falls through to the real database.
    if (demoExpired()) throw new Error("La demo ha terminado.");
    const target = (demoOn ? demo : real) as unknown as Record<PropertyKey, unknown>;
    const value = target[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
  },
});
