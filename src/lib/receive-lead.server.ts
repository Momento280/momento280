import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { gmailLeadRow, receiveLeadSchema, type ReceivedLead } from "@/lib/receive-lead";

type SaveResult = "created" | "duplicate";

export async function saveReceivedLead(client: SupabaseClient<Database>, input: ReceivedLead): Promise<SaveResult> {
  // ON CONFLICT DO NOTHING is atomic: parallel deliveries never overwrite an existing lead.
  const { data, error } = await client.from("leads")
    .upsert(gmailLeadRow(input), { onConflict: "gmail_message_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error("Could not save lead");
  return data?.length ? "created" : "duplicate";
}

type Dependencies = {
  authenticate: (request: Request) => Promise<Response | null>;
  save: (input: ReceivedLead) => Promise<SaveResult>;
};

export async function receiveLeadRequest(request: Request, dependencies: Dependencies): Promise<Response> {
  const failure = await dependencies.authenticate(request);
  if (failure) return failure;
  const respond = (body: object, status: number) => Response.json(body, {
    status, headers: { "Cache-Control": "no-store" },
  });
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return respond({ error: "Content-Type must be application/json" }, 415);
  }
  // Bound the bytes read even when Content-Length is absent or inaccurate.
  const reader = request.body?.getReader();
  if (!reader) return respond({ error: "Invalid JSON" }, 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > 256000) {
        await reader.cancel();
        return respond({ error: "Request body too large" }, 413);
      }
      chunks.push(next.value);
    }
  } catch {
    return respond({ error: "Invalid request body" }, 400);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let json: unknown;
  try { json = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { return respond({ error: "Invalid JSON" }, 400); }
  const input = receiveLeadSchema.safeParse(json);
  if (!input.success) return respond({ error: "Invalid fields", fields: input.error.issues.map((issue) => issue.path.join(".")) }, 400);
  try {
    const result = await dependencies.save(input.data);
    return respond({ success: true, duplicate: result === "duplicate" }, result === "created" ? 201 : 200);
  } catch {
    return respond({ error: "Could not save lead" }, 500);
  }
}