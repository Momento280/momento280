import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/db";
import { tr } from "@/lib/i18n";
import { isDemo } from "@/lib/demo/mode";
import { demoHasFile } from "@/lib/demo/client";
import { toast } from "sonner";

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
  const ext =
    (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return path;
}

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  ai: "application/postscript",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  txt: "text/plain",
};

/** Files from this size up are sent in pieces that resume after a network cut. */
const RESUMABLE_FROM = 6 * 1024 * 1024;
/** Thrown by `uploadFile` when storage refuses the file for its size. */
export const TOO_LARGE = "too-large";

async function uploadInPieces(
  path: string,
  file: File,
  contentType: string,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const { Upload } = await import("tus-js-client");
  const token = async () => (await supabase.auth.getSession()).data.session?.access_token ?? "";
  await new Promise<void>((resolve, reject) => {
    new Upload(file, {
      endpoint: `${import.meta.env["VITE_SUPABASE_URL"]}/storage/v1/upload/resumable`,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: { apikey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] },
      // A long upload outlives the sign-in token: each request carries the current one. Set only here,
      // because a header also given in `headers` would be sent twice and refused.
      onBeforeRequest: async (req) => req.setHeader("authorization", `Bearer ${await token()}`),
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      metadata: { bucketName: BUCKET, objectName: path, contentType, cacheControl: "3600" },
      chunkSize: RESUMABLE_FROM,
      onProgress: (sent, total) => onProgress?.(total ? sent / total : 0),
      onError: (error) => reject(error),
      onSuccess: () => resolve(),
    }).start();
  });
}

const sizeRefused = (message: string) => /413|maximum size|exceeded the maximum/i.test(message);

/**
 * Uploads a document keeping its name readable in the stored path, so it can be shown and downloaded
 * under that name. Any size the bucket allows: large files go up in pieces and report their progress.
 */
export async function uploadFile(
  folder: string,
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<string> {
  const ext = (file.name.includes(".") ? (file.name.split(".").pop() ?? "") : "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const base =
    file.name
      .replace(/\.[^.]*$/, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "archivo";
  const path = `${folder}/${crypto.randomUUID()}__${base}${ext ? `.${ext}` : ""}`;
  const contentType = CONTENT_TYPES[ext] ?? (file.type || "application/octet-stream");
  // Demo files stay in the browser, so they never take the resumable route to real storage.
  if (file.size >= RESUMABLE_FROM && !isDemo()) {
    try {
      await uploadInPieces(path, file, contentType, onProgress);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      throw new Error(sizeRefused(message) ? TOO_LARGE : message || "upload");
    }
    return path;
  }
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType });
  if (error) throw new Error(sizeRefused(error.message) ? TOO_LARGE : error.message);
  return path;
}

/** The readable file name kept by `uploadFile`, or a generic one for files stored without it. */
export function mediaFileName(path: string, fallback = tr("Documento")): string {
  const file = path.split("/").pop() ?? "";
  const named = file.split("__")[1];
  if (named) return named;
  const ext = file.includes(".") ? file.split(".").pop() : "";
  return ext ? `${fallback}.${ext}` : fallback;
}

export const isPdfPath = (path: string) => /\.pdf$/i.test(path);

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

/** Starts the download of a private file under a friendly name. */
export async function downloadMedia(path: string, filename: string): Promise<void> {
  if (isDemo()) {
    if (!demoHasFile(path)) {
      toast.info(tr("Este archivo de ejemplo no se puede descargar en modo demo."));
      return;
    }
    const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
    const link = document.createElement("a");
    link.href = data?.signedUrl ?? "";
    link.download = filename;
    link.target = "_blank";
    link.rel = "noopener";
    link.click();
    return;
  }
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 60, { download: filename });
  if (error || !data) throw new Error(error?.message ?? tr("No se ha podido descargar"));
  window.location.assign(data.signedUrl);
}

/** Every file path stored under a folder, subfolders included. */
export async function listFolder(folder: string): Promise<string[]> {
  const { data, error } = await supabase.storage.from(BUCKET).list(folder, { limit: 1000 });
  if (error) throw new Error(error.message);
  const nested = await Promise.all(
    data.map((item) =>
      item.id ? [`${folder}/${item.name}`] : listFolder(`${folder}/${item.name}`),
    ),
  );
  return nested.flat();
}
