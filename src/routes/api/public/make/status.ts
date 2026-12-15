import { createFileRoute } from "@tanstack/react-router";
import { authenticateMakeRequest } from "@/lib/make-auth.server";

// A credential check for Make.com; it returns no application data.
export const Route = createFileRoute("/api/public/make/status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const authFailure = await authenticateMakeRequest(request);
        if (authFailure) return authFailure;
        return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
