import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Heart, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { milestonesQuery } from "@/lib/queries";
import { daysUntil, formatDate } from "@/lib/rules";
import { Pill } from "@/components/bits";
import { LogisticsCard } from "@/components/wedding/logistics-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export function TimelineSection({
  weddingId,
  weddingDate,
  canEdit,
  showLogistics = false,
}: {
  weddingId: string;
  weddingDate: string;
  canEdit: boolean;
  /** Transport and set-up details: the team and the planner fill them in; couples do not see them. */
  showLogistics?: boolean;
}) {
  const qc = useQueryClient();
  const { data = [] } = useQuery(milestonesQuery(weddingId));
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["weddings", weddingId, "milestones"] });
  const fail = () => toast.error(tr("No se ha podido guardar."));

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("milestones")
        .insert({ wedding_id: weddingId, title: title.trim(), due_date: date });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setTitle("");
      setDate("");
      void refresh();
    },
    onError: fail,
  });
  const toggle = useMutation({
    mutationFn: async (p: { id: string; done: boolean }) => {
      const { error } = await supabase.from("milestones").update({ done: p.done }).eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("milestones").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });

  return (
    <div className="grid gap-5">
      {showLogistics && <LogisticsCard weddingId={weddingId} />}
      <ol className="relative ml-3 grid gap-6 border-l border-border pl-7">
        {data.map((m) => {
          const left = daysUntil(m.due_date);
          return (
            <li key={m.id} className="relative">
              <span
                className={cn(
                  "absolute top-0.5 -left-[2.45rem] flex size-6 items-center justify-center rounded-full border bg-background",
                  m.done && "border-gold bg-gold text-gold-foreground",
                )}
              >
                {m.done && <Check className="size-3.5" />}
              </span>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <p className={cn("font-medium", m.done && "text-muted-foreground line-through")}>
                    {m.auto_key ? tr(m.title) : m.title}
                  </p>
                  <p className="text-sm text-muted-foreground">{formatDate(m.due_date)}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {!m.done && left >= 0 && left <= 3 && (
                      <Pill tone="red">
                        {left === 0
                          ? tr("Hoy")
                          : tr("En {0} {1}", { 0: left, 1: left === 1 ? tr("día") : tr("días") })}
                      </Pill>
                    )}
                    {!m.done && left < 0 && <Pill tone="red">{tr("Vencido")}</Pill>}
                    {!m.auto_key && <Pill>{tr("Manual")}</Pill>}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggle.mutate({ id: m.id, done: !m.done })}
                    >
                      {m.done ? tr("Reabrir") : tr("Hecho")}
                    </Button>
                    {!m.auto_key && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={tr("Eliminar {0}", { 0: m.title })}
                        onClick={() => remove.mutate(m.id)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
        <li className="relative">
          <span className="absolute top-0.5 -left-[2.45rem] flex size-6 items-center justify-center rounded-full bg-primary text-gold">
            <Heart className="size-3.5" />
          </span>
          <p className="font-display text-2xl">{tr("El gran día")}</p>
          <p className="text-sm text-muted-foreground">{formatDate(weddingDate)}</p>
        </li>
      </ol>
      {canEdit && (
        <div className="grid gap-2 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
          <Input
            aria-label={tr("Nuevo hito")}
            placeholder={tr("Nuevo hito manual…")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Input
            aria-label={tr("Fecha del hito")}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Button disabled={!title.trim() || !date || add.isPending} onClick={() => add.mutate()}>
            <Plus /> {tr("Añadir hito")}
          </Button>
        </div>
      )}
    </div>
  );
}
