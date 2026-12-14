import { supabase } from "@/integrations/supabase/client";
import { listFolder, removeImages } from "@/lib/media";

/** Deletes leads with their follow-up history, then their inspiration images. */
export async function deleteLeads(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from("leads").delete().in("id", ids);
  if (error) throw new Error(error.message);
  const files = await Promise.all(ids.map((id) => listFolder(`leads/${id}`).catch(() => [])));
  await removeImages(files.flat());
}

/** Deletes every lead flagged as demo data; returns how many were removed. */
export async function deleteDemoLeads(): Promise<number> {
  const { data, error } = await supabase.from("leads").select("id").eq("is_demo", true);
  if (error) throw new Error(error.message);
  await deleteLeads(data.map((l) => l.id));
  return data.length;
}
