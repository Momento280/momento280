import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { meQuery } from "@/lib/queries";
import { AppShell } from "@/components/app-shell";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { setLang, tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  loader: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (me) setLang(me.lang);
    return me;
  },
  component: Layout,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Layout() {
  const { data: me } = useSuspenseQuery(meQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!me) return null;
  if (!me.role) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 text-center">
        <div className="max-w-sm">
          <h1 className="text-3xl">{tr("Tu cuenta aún no tiene acceso")}</h1>
          <p className="mt-2 text-muted-foreground">
            {tr("Escríbenos y el equipo de Momento280 te dará acceso a tu boda.")}
          </p>
          <Button
            className="mt-6"
            onClick={async () => {
              await qc.cancelQueries();
              qc.clear();
              await supabase.auth.signOut();
              void navigate({ to: "/auth", replace: true });
            }}
          >
            {tr("Cerrar sesión")}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <AppShell me={me}>
      <Outlet />
    </AppShell>
  );
}
