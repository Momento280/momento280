import { useMutation } from "@tanstack/react-query";
import { Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";

/** Menus of this wedding and its own extra allergens. */
export function MenusDialog({
  weddingId,
  menus,
  allergens,
  guests,
  open,
  onOpenChange,
  onChanged,
}: {
  weddingId: string;
  menus: Tables<"wedding_menus">[];
  allergens: Tables<"allergens">[];
  guests: Tables<"guests">[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onChanged: () => void;
}) {
  const [menuName, setMenuName] = useState("");
  const [allergenName, setAllergenName] = useState("");
  const run = useMutation({
    mutationFn: async (
      action: () => PromiseLike<{ error: { message: string; code?: string } | null }>,
    ) => {
      const { error } = await action();
      if (error) throw new Error(error.code === "23505" ? "duplicate" : error.message);
    },
    onSuccess: onChanged,
    onError: (e) =>
      toast.error(
        e.message === "duplicate"
          ? tr("Ya existe uno con ese nombre.")
          : tr("No se ha podido guardar el cambio."),
      ),
  });
  const own = allergens.filter((a) => a.wedding_id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("Menús y alérgenos")}</DialogTitle>
          <DialogDescription>
            {tr(
              "Los menús son propios de esta boda. Podéis describir cada uno para tenerlo a mano.",
            )}
          </DialogDescription>
        </DialogHeader>
        <section className="grid gap-2">
          <p className="eyebrow">{tr("Menús")}</p>
          {menus.map((m) => {
            const used = guests.filter((g) => g.menu_id === m.id).length;
            return (
              <div
                key={m.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border p-2"
              >
                <div className="grid min-w-0 gap-1.5">
                  <Input
                    aria-label={tr("Nombre del menú")}
                    defaultValue={m.name}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (name && name !== m.name)
                        run.mutate(() =>
                          supabase.from("wedding_menus").update({ name }).eq("id", m.id),
                        );
                    }}
                  />
                  <Input
                    aria-label={tr("Descripción de {0}", { 0: m.name })}
                    className="h-8 text-sm text-muted-foreground"
                    placeholder={tr("Platos: crema de calabaza, lubina al horno…")}
                    defaultValue={m.description ?? ""}
                    onBlur={(e) => {
                      const description = e.target.value.trim() || null;
                      if (description !== m.description)
                        run.mutate(() =>
                          supabase.from("wedding_menus").update({ description }).eq("id", m.id),
                        );
                    }}
                  />
                </div>
                <div className="flex items-center gap-1 pt-1">
                  <span className="text-xs text-muted-foreground">{used}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={tr("Eliminar menú {0}", { 0: m.name })}
                    disabled={used > 0 || menus.length <= 1}
                    title={used > 0 ? tr("Hay invitados con este menú") : undefined}
                    onClick={() =>
                      run.mutate(() => supabase.from("wedding_menus").delete().eq("id", m.id))
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            );
          })}
          <form
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const name = menuName.trim();
              if (!name) return;
              run.mutate(() =>
                supabase.from("wedding_menus").insert({
                  wedding_id: weddingId,
                  name,
                  position: Math.max(0, ...menus.map((m) => m.position)) + 1,
                }),
              );
              setMenuName("");
            }}
          >
            <Input
              aria-label={tr("Nuevo menú")}
              placeholder={tr("Nuevo menú: Infantil, Kosher…")}
              value={menuName}
              onChange={(e) => setMenuName(e.target.value)}
            />
            <Button type="submit" variant="outline" disabled={!menuName.trim()}>
              <Plus /> {tr("Añadir")}
            </Button>
          </form>
        </section>
        <section className="grid gap-2 border-t pt-4">
          <p className="eyebrow">{tr("Alérgenos propios de esta boda")}</p>
          <p className="text-sm text-muted-foreground">
            {tr(
              "Los 14 alérgenos habituales ya están en la lista. Añadid aquí cualquier otro que necesitéis marcar.",
            )}
          </p>
          {own.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {own.map((a) => (
                <span
                  key={a.id}
                  className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm"
                >
                  {a.name}
                  <button
                    type="button"
                    aria-label={tr("Eliminar alérgeno {0}", { 0: a.name })}
                    className="text-muted-foreground hover:text-destructive disabled:opacity-40"
                    disabled={guests.some((g) => g.allergen_ids.includes(a.id))}
                    onClick={() =>
                      run.mutate(() => supabase.from("allergens").delete().eq("id", a.id))
                    }
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <form
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const name = allergenName.trim();
              if (!name) return;
              run.mutate(() => supabase.from("allergens").insert({ wedding_id: weddingId, name }));
              setAllergenName("");
            }}
          >
            <Input
              aria-label={tr("Nuevo alérgeno")}
              placeholder={tr("Nuevo alérgeno: kiwi, fresas…")}
              value={allergenName}
              onChange={(e) => setAllergenName(e.target.value)}
            />
            <Button type="submit" variant="outline" disabled={!allergenName.trim()}>
              <Plus /> {tr("Añadir")}
            </Button>
          </form>
        </section>
      </DialogContent>
    </Dialog>
  );
}
