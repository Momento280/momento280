import { describe, expect, it, vi } from "vitest";
import { gmailLeadRow, receiveLeadSchema } from "@/lib/receive-lead";
import { receiveLeadRequest, saveReceivedLead } from "@/lib/receive-lead.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const input = {
  full_name: "Prueba Gmail", email: "prueba@example.com", source: "email" as const, status: "nuevo" as const,
  notes: "Consulta de boda", message_body: "Queremos información.", message_id: "gmail-test-123",
};
const request = (body: string = JSON.stringify(input), type = "application/json") =>
  new Request("https://app.momento280.com/api/public/receive-lead", {
    method: "POST", headers: { "Content-Type": type }, body,
  });

describe("Gmail lead ingestion", () => {
  it("maps the seven Make fields into the existing lead with email origin and nuevo status", () => {
    expect(gmailLeadRow(receiveLeadSchema.parse(input))).toEqual({
      contact_name: "Prueba Gmail", email: "prueba@example.com", email_subject: "Consulta de boda",
      internal_notes: "Consulta de boda", message: "Queremos información.", gmail_message_id: "gmail-test-123",
      source: "email", status: "nuevo", is_demo: false,
    });
  });
  it("requires Gmail ID and validates email", () => {
    expect(receiveLeadSchema.safeParse({ ...input, message_id: "" }).success).toBe(false);
    expect(receiveLeadSchema.safeParse({ ...input, email: "invalid" }).success).toBe(false);
  });
  it("does not allow the caller to set permissions or lead status", () => {
    expect(receiveLeadSchema.safeParse({ ...input, status: "aceptado" }).success).toBe(false);
    expect(receiveLeadSchema.safeParse({ ...input, source: "web" }).success).toBe(false);
    expect(receiveLeadSchema.safeParse({ ...input, planner_id: "anything" }).success).toBe(false);
  });
  it("never saves a request with an invalid key", async () => {
    const save = vi.fn();
    const response = await receiveLeadRequest(request(), { authenticate: async () => new Response(null, { status: 401 }), save });
    expect(response.status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });
  it("returns success for a saved lead and for a harmless repeated delivery", async () => {
    const authenticate = async () => null;
    const first = await receiveLeadRequest(request(), { authenticate, save: async () => "created" });
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ success: true, duplicate: false });
    const repeat = await receiveLeadRequest(request(), { authenticate, save: async () => "duplicate" });
    expect(repeat.status).toBe(200);
    expect(await repeat.json()).toEqual({ success: true, duplicate: true });
  });
  it("rejects invalid JSON, wrong content type, excessive bodies and invalid fields before saving", async () => {
    const save = vi.fn();
    const dependencies = { authenticate: async () => null, save };
    expect((await receiveLeadRequest(request("{"), dependencies)).status).toBe(400);
    expect((await receiveLeadRequest(request("{}", "text/plain"), dependencies)).status).toBe(415);
    expect((await receiveLeadRequest(request("a".repeat(256001)), dependencies)).status).toBe(413);
    expect((await receiveLeadRequest(request("{}"), dependencies)).status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });
  it("does not expose database errors or email data", async () => {
    const response = await receiveLeadRequest(request(), {
      authenticate: async () => null, save: async () => { throw new Error("private data"); },
    });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save lead" });
  });
  it("uses atomic conflict-ignore on Gmail ID instead of updating existing leads", async () => {
    const select = vi.fn().mockResolvedValue({ data: [], error: null });
    const upsert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ upsert });
    const client = { from } as unknown as SupabaseClient<Database>;
    expect(await saveReceivedLead(client, input)).toBe("duplicate");
    expect(from).toHaveBeenCalledWith("leads");
    expect(upsert).toHaveBeenCalledWith(gmailLeadRow(input), { onConflict: "gmail_message_id", ignoreDuplicates: true });
    select.mockResolvedValueOnce({ data: [{ id: "saved-id" }], error: null });
    expect(await saveReceivedLead(client, input)).toBe("created");
  });
});