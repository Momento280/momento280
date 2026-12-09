import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { seatingQuery } from "@/lib/queries";
import { MENUS, labelOf } from "@/lib/labels";
import { formatDateTime } from "@/lib/rules";
import { EmptyState, Field, Pill, SimpleSelect } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Guest = Tables<"guests">;
type Draft = { id: string | null; full_name: string; table_id: string; menu: string; allergies: string; notes: string };

export function SeatingSection({ weddingId, canEdit, showHistory }: { weddingId: string; canEdit: boolean; showHistory: boolean }) {
  const qc = useQueryClient();
  const { data } = useQuery(seatingQuery(weddingId));
  const [draft, setDraft] = useState<Draft | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["weddings", weddingId, "seating"] });
  const fail = () => toast.error("No se ha podido guardar el cambio.");

  const addTable = useMutation({
    mutationFn: async (position: number) => {
      const { error } = await supabase.from("seating_tables").insert({ wedding_id: weddingId, name: `Mesa ${position}`, position });
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const renameTable = useMutation({
    mutationFn: async (p: { id: string; name: string }) => {
      const { error } = await supabase.from("seating_tables").update({ name: p.name }).eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const removeTable = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("seating_tables").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const saveGuest = useMutation({
    mutationFn: async (d: Draft) => {
      const row = {
        full_name: d.full_name.trim(),
        table_id: d.table_id === "none" ? null : d.table_id,
        menu: d.menu,
        allergies: d.allergies.trim() || null,
        notes: d.notes.trim() || null,
      };
      const res = d.id
        ? await supabase.from("guests").update(row).eq("id", d.id)
        : await supabase.from("guests").insert({ ...row, wedding_id: weddingId });
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => {
      setDraft(null);
      void refresh();
    },
    onError: fail,
  });
  const removeGuest = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("guests").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      setDraft(null);
      void refresh();
    },
    onError: fail,
  });

  if (!data) return <p className="text-sm text-muted-foreground">Cargando seating…</p>;
  const { tables, guests, changes } = data;
  const unseated = guests.filter((g) => !g.table_id);
  const special = MENUS.filter((m) => m.value !== "normal")
    .map((m) => ({ ...m, count: guests.filter((g) => g.menu === m.value).length }))
    .filter((m) => m.count > 0);
  const tableOptions = [{ value: "none", label: "Sin mesa" }, ...tables.map((t) => ({ value: t.id, label: t.name }))];
  const edit = (g: Guest) =>
    setDraft({ id: g.id, full_name: g.full_name, table_id: g.table_id ?? "none", menu: g.menu, allergies: g.allergies ?? "", notes: g.notes ?? "" });
  const blank = (tableId: string): Draft => ({ id: null, full_name: "", table_id: tableId, menu: "normal", allergies: "", notes: "" });

  const guestRow = (g: Guest) => {
    const inner = (
      <>
        <span className="min-w-0 truncate">{g.full_name}</span>
        <span className="flex shrink-0 flex-wrap justify-end gap-1">
          {g.menu !== "normal" && <Pill tone="gold">{labelOf(MENUS, g.menu)}</Pill>}
          {g.allergies && <Pill tone="red">{g.allergies}</Pill>}
        </span>
      </>
    );
    const cls = "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-1 py-1.5 text-left text-sm";
    return (
      <li key={g.id} className="border-b border-border/60 last:border-0" title={g.notes ?? undefined}>
        {canEdit ? (
          <button type="button" className={`${cls} rounded hover:bg-accent`} onClick={() => edit(g)}>
            {inner}
          </button>
        ) : (
          <div className={cls}>{inner}</div>
        )}
      </li>
    );
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-soft">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            <strong className="font-display text-2xl font-medium" data-testid="guest-count">{guests.length}</strong> invitados
          </span>
          <span>
            <strong className="font-display text-2xl font-medium">{tables.length}</strong> mesas
          </span>
          {special.map((m) => (
            <Pill key={m.value} tone="gold">
              {m.count} {m.label.toLowerCase()}
            </Pill>
          ))}
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => addTable.mutate(tables.length + 1)}>
              <Plus /> Añadir mesa
            </Button>
            <Button variant="gold" onClick={() => setDraft(blank(tables[0]?.id ?? "none"))}>
              <UserPlus /> Añadir invitado
            </Button>
          </div>
        )}
      </div>

      {tables.length === 0 && guests.length === 0 ? (
        <EmptyState title="Seating sin empezar" hint={canEdit ? "Crea la primera mesa para empezar a sentar invitados." : "Todavía no está disponible."} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tables.map((t) => {
            const list = guests.filter((g) => g.table_id === t.id);
            return (
              <section key={t.id} aria-label={t.name} className="rounded-xl border bg-card p-4 shadow-soft">
                <header className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  {canEdit ? (
                    <Input
                      aria-label="Nombre de la mesa"
                      defaultValue={t.name}
                      className="h-8 border-transparent px-1 font-display text-xl shadow-none hover:border-input"
                      onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== t.name && renameTable.mutate({ id: t.id, name: e.target.value.trim() })}
                    />
                  ) : (
                    <h3 className="truncate text-xl">{t.name}</h3>
                  )}
                  <span className="text-xs text-muted-foreground">{list.length}</span>
                </header>
                <ul>{list.map(guestRow)}</ul>
                {canEdit && (
                  <div className="mt-2 flex items-center justify-between">
                    <Button variant="ghost" size="sm" onClick={() => setDraft(blank(t.id))}>
                      <Plus /> Invitado
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Eliminar ${t.name}`} onClick={() => removeTable.mutate(t.id)}>
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </section>
            );
          })}
          {unseated.length > 0 && (
            <section aria-label="Sin mesa" className="rounded-xl border border-dashed bg-card p-4">
              <h3 className="mb-2 text-xl">Sin mesa</h3>
              <ul>{unseated.map(guestRow)}</ul>
            </section>
          )}
        </div>
      )}

      {showHistory && (
        <section className="rounded-xl border bg-card p-5 shadow-soft">
          <h3 className="mb-3 text-2xl">Historial de cambios</h3>
          {changes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin cambios registrados.</p>
          ) : (
            <ul className="grid gap-2.5">
              {changes.map((c) => (
                <li key={c.id} className="text-sm">
                  <span className="font-medium">{c.user_name}</span> <span className="text-foreground/80">{c.description.charAt(0).toLowerCase() + c.description.slice(1)}</span>
                  <span className="block text-xs text-muted-foreground">{formatDateTime(c.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{draft?.id ? "Editar invitado" : "Añadir invitado"}</DialogTitle>
            <DialogDescription>Cada cambio queda registrado en el historial.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre completo" className="sm:col-span-2">
                <Input aria-label="Nombre completo" value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} />
              </Field>
              <Field label="Mesa">
                <SimpleSelect label="Mesa" value={draft.table_id} onChange={(table_id) => setDraft({ ...draft, table_id })} options={tableOptions} />
              </Field>
              <Field label="Menú">
                <SimpleSelect label="Menú" value={draft.menu} onChange={(menu) => setDraft({ ...draft, menu })} options={MENUS} />
              </Field>
              <Field label="Alergias" className="sm:col-span-2">
                <Input aria-label="Alergias" value={draft.allergies} onChange={(e) => setDraft({ ...draft, allergies: e.target.value })} />
              </Field>
              <Field label="Notas" className="sm:col-span-2">
                <Textarea aria-label="Notas" rows={2} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              </Field>
            </div>
          )}
          <DialogFooter className="gap-2">
            {draft?.id && (
              <Button variant="outline" onClick={() => draft.id && removeGuest.mutate(draft.id)}>
                <Trash2 /> Quitar invitado
              </Button>
            )}
            <Button disabled={!draft?.full_name.trim() || saveGuest.isPending} onClick={() => draft && saveGuest.mutate(draft)}>
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
