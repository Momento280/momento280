import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { productsQuery } from "@/lib/queries";
import { PRODUCT_CATEGORIES, labelOf } from "@/lib/labels";
import { formatEUR } from "@/lib/rules";
import { removeImages, uploadImage } from "@/lib/media";
import {
  EmptyState,
  Field,
  FileButton,
  MediaImage,
  PageHeader,
  Pill,
  SimpleSelect,
} from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/_admin/catalogo")({
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQuery),
  head: () => ({
    meta: [
      { title: tr("Catálogo · Momento280") },
      { name: "description", content: tr("Catálogo de productos de Momento280.") },
    ],
  }),
  component: CatalogPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Draft = {
  id: string | null;
  name: string;
  category: string;
  base_price: string;
  description: string;
  image_path: string | null;
};
const empty: Draft = {
  id: null,
  name: "",
  category: "welcome",
  base_price: "",
  description: "",
  image_path: null,
};

function CatalogPage() {
  const { data: products } = useSuspenseQuery(productsQuery);
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["products"] });

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const image_path = file ? await uploadImage("products", file) : d.image_path;
      const row = {
        name: d.name.trim(),
        category: d.category,
        base_price: Number(d.base_price) || 0,
        description: d.description.trim() || null,
        image_path,
      };
      const res = d.id
        ? await supabase.from("products").update(row).eq("id", d.id)
        : await supabase.from("products").insert(row);
      if (res.error) throw new Error(res.error.message);
      if (file && d.image_path) await removeImages([d.image_path]);
    },
    onSuccess: () => {
      toast.success(tr("Producto guardado."));
      setDraft(null);
      setFile(null);
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido guardar el producto.")),
  });
  const remove = useMutation({
    mutationFn: async (d: Draft) => {
      if (!d.id) return;
      const { error } = await supabase.from("products").delete().eq("id", d.id);
      if (error) throw new Error(error.message);
      if (d.image_path) await removeImages([d.image_path]);
    },
    onSuccess: () => {
      setDraft(null);
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido eliminar.")),
  });

  return (
    <div>
      <PageHeader eyebrow={tr("Productos")} title={tr("Catálogo")}>
        <Button
          variant="gold"
          onClick={() => {
            setFile(null);
            setDraft(empty);
          }}
        >
          <Plus /> {tr("Nuevo producto")}
        </Button>
      </PageHeader>
      {products.length === 0 ? (
        <EmptyState title={tr("Catálogo vacío")} hint={tr("Añade vuestro primer producto.")} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setFile(null);
                setDraft({
                  id: p.id,
                  name: p.name,
                  category: p.category,
                  base_price: String(p.base_price),
                  description: p.description ?? "",
                  image_path: p.image_path,
                });
              }}
              className="overflow-hidden rounded-xl border bg-card text-left shadow-soft transition-colors hover:border-gold"
            >
              <MediaImage path={p.image_path} alt={p.name} className="aspect-[4/5] w-full" />
              <div className="p-4">
                <Pill>{labelOf(PRODUCT_CATEGORIES, p.category)}</Pill>
                <h2 className="mt-2 text-xl leading-tight">{p.name}</h2>
                {p.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.description}</p>
                )}
                <p className="mt-3 font-medium">{formatEUR(p.base_price)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {draft?.id ? tr("Editar producto") : tr("Nuevo producto")}
            </DialogTitle>
            <DialogDescription>
              {tr("El precio base se usa al añadirlo a un presupuesto.")}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Nombre")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Nombre del producto")}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </Field>
              <Field label={tr("Categoría")}>
                <SimpleSelect
                  label={tr("Categoría")}
                  value={draft.category}
                  onChange={(category) => setDraft({ ...draft, category })}
                  options={PRODUCT_CATEGORIES}
                />
              </Field>
              <Field label={tr("Precio base (€)")}>
                <Input
                  aria-label={tr("Precio base")}
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.base_price}
                  onChange={(e) => setDraft({ ...draft, base_price: e.target.value })}
                />
              </Field>
              <Field label={tr("Descripción")} className="sm:col-span-2">
                <Textarea
                  aria-label={tr("Descripción")}
                  rows={3}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </Field>
              <div className="flex items-center gap-3 sm:col-span-2">
                {draft.image_path && !file && (
                  <MediaImage path={draft.image_path} alt="" className="size-16 rounded-md" />
                )}
                <FileButton
                  label={draft.image_path ? tr("Cambiar imagen") : tr("Subir imagen")}
                  onFiles={(f) => setFile(f[0] ?? null)}
                />
                {file && (
                  <span className="truncate text-sm text-muted-foreground">{file.name}</span>
                )}
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            {draft?.id && (
              <Button variant="outline" onClick={() => draft && remove.mutate(draft)}>
                <Trash2 /> {tr("Eliminar")}
              </Button>
            )}
            <Button
              disabled={!draft?.name.trim() || save.isPending}
              onClick={() => draft && save.mutate(draft)}
            >
              {tr("Guardar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
