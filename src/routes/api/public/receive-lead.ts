import { createFileRoute } from "@tanstack/react-router";
import { authenticateMakeRequest } from "@/lib/make-auth.server";
import { receiveLeadRequest, saveReceivedLead } from "@/lib/receive-lead.server";

export const Route = createFileRoute("/api/public/receive-lead")({
  server: {
    handlers: {
      POST: ({ request }) => receiveLeadRequest(request, {
        authenticate: authenticateMakeRequest,
        save: async (input) => {
          // Imported only after the exclusive Make key and payload have been verified.
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          return saveReceivedLead(supabaseAdmin, input);
        },
      }),
    },
  },
});