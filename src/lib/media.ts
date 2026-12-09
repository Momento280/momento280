import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "media";

/** Signed URLs for private media paths, keyed by path. */
export function useSignedUrls(paths: string[]) {
  return useQuery({
    queryKey: ["signed-urls", paths],
    enabled: paths.length > 0,
    staleTime: 45 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
      if (error) throw new Error(error.message);
      const map: Record<string, string> = {};
      for (const item of data) if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
      return map;
    },
  });
}

export async function uploadImage(folder: string, file: File): Promise<string> {
  const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return path;
}

export async function copyImage(from: string, toFolder: string): Promise<string> {
  const ext = from.split(".").pop() ?? "jpg";
  const to = `${toFolder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).copy(from, to);
  if (error) throw new Error(error.message);
  return to;
}

export async function removeImages(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  await supabase.storage.from(BUCKET).remove(paths);
}
