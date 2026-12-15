import { z } from "zod";

export const receiveLeadSchema = z.object({
  name: z.string().trim().min(1).max(300),
  email: z.string().trim().email().max(320),
  subject: z.string().trim().max(1000),
  message: z.string().max(50000),
  received_at: z.iso.datetime({ offset: true }),
  gmail_message_id: z.string().trim().min(1).max(256),
}).strict();

export type ReceivedLead = z.infer<typeof receiveLeadSchema>;

export function gmailLeadRow(input: ReceivedLead) {
  return {
    contact_name: input.name,
    email: input.email,
    email_subject: input.subject,
    message: input.message,
    received_at: input.received_at,
    gmail_message_id: input.gmail_message_id,
    source: "gmail",
    status: "nuevo",
    is_demo: false,
  };
}