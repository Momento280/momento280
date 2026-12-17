import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { Check, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exitDemo, setDemoRole, useDemoRole, type DemoRole } from "@/lib/demo/mode";
import { tr } from "@/lib/i18n";
import { meQuery } from "@/lib/queries";

/** Fixed strip telling a demo visitor that nothing on screen is real, with the way out. */
export function DemoBanner() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  async function leave() {
    await qc.cancelQueries();
    exitDemo();
    qc.clear();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 grid h-10 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-gold/40 bg-gold-soft px-3 text-gold-foreground sm:px-6"
    >
      <p className="min-w-0 truncate text-xs sm:text-center sm:text-sm">
        🎯 {tr("Estás en modo demo · Los datos son ficticios")}
      </p>
      <Button size="sm" variant="outline" className="h-7 shrink-0 bg-background" onClick={leave}>
        {tr("Salir de demo")}
      </Button>
    </div>
  );
}

const VIEWS = (): { role: DemoRole; label: string }[] => [
  { role: "admin", label: `👑 ${tr("Vista Admin")}` },
  { role: "planner", label: `📋 ${tr("Vista Wedding Planner")}` },
  { role: "cliente", label: `💑 ${tr("Vista Novios")}` },
];

/** Floating choice of point of view: the same demo seen as the team, a planner or a couple. */
export function DemoPerspective() {
  const role = useDemoRole();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  if (!role) return null;
  const views = VIEWS();
  const current = views.find((v) => v.role === role);

  async function choose(next: DemoRole) {
    if (next === role) return;
    await qc.cancelQueries();
    setDemoRole(next);
    // Who is looking changes first, so the menu and the start page follow the new point of view;
    // then everything the previous one had loaded is dropped.
    await qc.fetchQuery({ ...meQuery, staleTime: 0 });
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
    await router.invalidate();
    await navigate({ to: "/inicio" });
  }

  return (
    <div className="fixed right-4 bottom-4 z-40">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="gold" className="h-11 rounded-full px-4 shadow-lg">
            {current?.label}
            <ChevronUp className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="w-60">
          <DropdownMenuLabel>{tr("Ver la demo como")}</DropdownMenuLabel>
          {views.map((v) => (
            <DropdownMenuItem key={v.role} onSelect={() => void choose(v.role)}>
              <span className="flex-1">{v.label}</span>
              {v.role === role && <Check className="size-4" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
