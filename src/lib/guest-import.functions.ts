import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { extractGuestsFromImage } from "./guest-import.server";

/** Reads the guests written in a photo of a list. Any signed-in user with a seating to fill can use it. */
export const readGuestListImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ image: z.string().startsWith("data:image/").max(6_000_000) }).parse(d))
  .handler(async ({ data }) => extractGuestsFromImage(data.image));
