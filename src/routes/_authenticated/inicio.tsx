import { createFileRoute, redirect } from "@tanstack/react-router";
import { meQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/inicio")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (me?.role === "admin") throw redirect({ to: "/leads" });
    if (me?.role === "planner") throw redirect({ to: "/mis-bodas" });
    if (me?.role === "cliente") throw redirect({ to: "/mi-boda" });
  },
  component: () => null,
});
