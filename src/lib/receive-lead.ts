import { z } from "zod";

export const receiveLeadSchema = z.object({
  full_name: z.string().trim().min(1).max(300),
  email: z.string().trim().email().max(320),
  source: z.literal("email"),
  status: z.literal("nuevo"),
  notes: z.string().trim().max(1000),
  message_id: z.string().trim().min(1).max(256),
  message_body: z.string().max(50000),
}).strict();

export type ReceivedLead = z.infer<typeof receiveLeadSchema>;

export function gmailLeadRow(input: ReceivedLead) {
  return {
    contact_name: input.full_name,
    email: input.email,
    email_subject: input.notes,
    internal_notes: input.notes,
    message: input.message_body,
    gmail_message_id: input.message_id,
    source: input.source,
    status: input.status,
    is_demo: false,
  };
}