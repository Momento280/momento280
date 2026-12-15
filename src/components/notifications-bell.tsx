import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { meQuery, notificationsQuery, type Role } from "@/lib/queries";
import { formatDateTime, notificationTab } from "@/lib/rules";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export function NotificationsBell({ role }: { role: Role }) {
  const { data = [] } = useQuery(notificationsQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const unread = data.filter((n) => !n.read_at);
  const { data: me } = useQuery(meQuery);
  const userId = me?.id;

  // New notifications reach the bell as they are created.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications-${userId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void qc.invalidateQueries({ queryKey: ["notifications"] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc, userId]);

  const markRead = useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return;
      const { error } = await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .in("id", ids);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  function go(n: (typeof data)[number]) {
    if (!n.read_at) markRead.mutate([n.id]);
    setOpen(false);
    if (!n.entity_id) return;
    if (n.entity === "lead" && role === "admin") {
      void navigate({ to: "/leads/$leadId", params: { leadId: n.entity_id } });
    } else if (n.entity === "prospect" && role === "admin") {
      void navigate({ to: "/prospeccion/$prospectId", params: { prospectId: n.entity_id } });
    } else if (n.entity === "wedding") {
      if (role === "cliente") void navigate({ to: "/mi-boda" });
      else
        void navigate({
          to: "/bodas/$bodaId",
          params: { bodaId: n.entity_id },
          search: { tab: notificationTab(n.type) },
        });
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={tr("Notificaciones: {0} sin leer", { 0: unread.length })}
        >
          <Bell />
          {unread.length > 0 && (
            <span
              data-testid="notifications-count"
              className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground"
            >
              {unread.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,24rem)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-display text-lg">{tr("Notificaciones")}</p>
          {unread.length > 0 && (
            <button
              type="button"
              className="text-xs text-gold-deep underline-offset-2 hover:underline"
              onClick={() => markRead.mutate(unread.map((n) => n.id))}
            >
              {tr("Marcar todas como leídas")}
            </button>
          )}
        </div>
        <ul className="max-h-[60vh] overflow-y-auto">
          {data.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-muted-foreground">
              {tr("No tienes notificaciones.")}
            </li>
          )}
          {data.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => go(n)}
                className={cn(
                  "flex w-full gap-3 border-b px-4 py-3 text-left transition-colors last:border-0 hover:bg-accent",
                  !n.read_at && "bg-gold-soft/50",
                )}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    n.read_at ? "bg-transparent" : "bg-gold",
                  )}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{n.title}</span>
                  {n.body && <span className="block text-sm text-muted-foreground">{n.body}</span>}
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {formatDateTime(n.created_at)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
