import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { meQuery } from "@/lib/queries";

// Pages for the Momento280 team only. The database enforces the same rule on the data itself.
export const Route = createFileRoute("/_authenticated/_admin")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (me?.role !== "admin") throw redirect({ to: "/inicio" });
  },
  component: () => <Outlet />,
});
