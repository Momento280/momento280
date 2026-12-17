import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarDays,
  BookOpen,
  Tags,
  Heart,
  Inbox,
  LogOut,
  Mail,
  Menu,
  Settings,
  Target,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { supabase } from "@/lib/db";
import type { Me } from "@/lib/queries";
import { roleLabel } from "@/lib/labels";
import { Wordmark } from "@/components/brand";
import { NotificationsBell } from "@/components/notifications-bell";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { tr } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/language-switch";
import { DemoBanner, DemoPerspective } from "@/components/demo-bar";
import { useDemoRole } from "@/lib/demo/mode";
import { cn } from "@/lib/utils";

const linkBase =
  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
const linkActive = { className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium" };

function AdminNav({ onNavigate, demo }: { onNavigate?: () => void; demo: boolean }) {
  const props = {
    className: linkBase,
    activeProps: linkActive,
    ...(onNavigate ? { onClick: onNavigate } : {}),
  };
  return (
    <nav className="grid gap-1" aria-label={tr("Principal")}>
      <Link to="/leads" {...props}>
        <Inbox className="size-4" /> {tr("Leads")}
      </Link>
      <Link to="/prospeccion" {...props}>
        <Target className="size-4" /> {tr("Prospección")}
      </Link>
      <Link to="/bodas" {...props}>
        <Heart className="size-4" /> {tr("Bodas")}
      </Link>
      <Link to="/calendario" {...props}>
        <CalendarDays className="size-4" /> {tr("Calendario")}
      </Link>
      <Link to="/catalogo" {...props}>
        <BookOpen className="size-4" /> {tr("Catálogo")}
      </Link>
      <Link to="/rentabilidad" {...props}>
        <TrendingUp className="size-4" /> {tr("Rentabilidad")}
      </Link>
      <Link to="/proveedores" {...props}>
        <Truck className="size-4" /> {tr("Proveedores")}
      </Link>
      <Link to="/precios-proveedores" {...props}>
        <Tags className="size-4" /> {tr("Precios proveedores")}
      </Link>
      <Link to="/usuarios" {...props}>
        <Users className="size-4" /> {tr("Usuarios")}
      </Link>
      <Link to="/plantillas" {...props}>
        <Mail className="size-4" /> {tr("Plantillas de email")}
      </Link>
      {/* The studio's settings are off limits in the demo. */}
      {!demo && (
        <Link to="/ajustes" {...props}>
          <Settings className="size-4" /> {tr("Ajustes")}
        </Link>
      )}
    </nav>
  );
}

export function AppShell({ me, children }: { me: Me; children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = me.role === "admin";
  const demo = useDemoRole() !== null;

  async function signOut() {
    await qc.cancelQueries();
    // In the demo this ends the visit: there is no real account to sign out of.
    await supabase.auth.signOut();
    qc.clear();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className={cn("min-h-screen bg-background", demo && "pt-10")}>
      {demo && <DemoBanner />}
      {demo && <DemoPerspective />}
      {isAdmin && (
        <aside
          className={cn(
            "fixed bottom-0 left-0 hidden w-60 flex-col border-r bg-sidebar p-4 lg:flex",
            demo ? "top-10" : "top-0",
          )}
        >
          <Link to="/inicio" className="px-3 py-4">
            <Wordmark />
          </Link>
          <div className="mt-4 flex-1">
            <AdminNav demo={demo} />
          </div>
          <p className="px-3 text-xs text-muted-foreground">
            {tr("Cartelería y diseño para bodas")}
          </p>
        </aside>
      )}
      <div className={isAdmin ? "lg:pl-60" : ""}>
        <header
          className={cn(
            "sticky z-30 border-b bg-background/90 backdrop-blur-sm",
            demo ? "top-10" : "top-0",
          )}
        >
          <div className="mx-auto grid h-16 max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              {isAdmin && (
                <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                  <SheetTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="lg:hidden"
                      aria-label={tr("Abrir menú")}
                    >
                      <Menu />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-72 bg-sidebar p-4">
                    <SheetTitle className="px-3 py-4">
                      <Wordmark />
                    </SheetTitle>
                    <AdminNav demo={demo} onNavigate={() => setMenuOpen(false)} />
                  </SheetContent>
                </Sheet>
              )}
              <Link to="/inicio" className={isAdmin ? "truncate lg:hidden" : "truncate"}>
                <Wordmark />
              </Link>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm leading-tight">{me.fullName}</p>
                <p className="text-xs text-muted-foreground">{roleLabel(me.role)}</p>
              </div>
              <LanguageSwitch userId={me.id} />
              {me.role && <NotificationsBell key={me.id} role={me.role} />}
              <Button
                variant="ghost"
                size="icon"
                onClick={signOut}
                aria-label={tr("Cerrar sesión")}
              >
                <LogOut />
              </Button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
