import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { supplierPricesQuery, suppliersQuery } from "@/lib/queries";
import { SUPPLIER_PRICE_CATEGORIES, UNIT_LABELS, labelOf } from "@/lib/labels";
import { formatDate, formatEUR, suggestedSalePrice } from "@/lib/rules";
import { EmptyState, Field, PageHeader, SimpleSelect } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { ImportSupplierPricesDialog } from "@/components/supplier-price-import";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

const ALL = "todos";

export const Route = createFileRoute("/_authenticated/_admin/precios-proveedores")({
  validateSearch: z.object({ proveedor: z.string().optional(), categoria: z.string().optional() }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(supplierPricesQuery),
      context.queryClient.ensureQueryData(suppliersQuery),
    ]),
  head: () => ({
    meta: [
      { title: tr("Precios proveedores · Momento280") },
      {
        name: "description",
        content: tr("Tabla de precios de referencia de los proveedores de Momento280."),
      },
      { property: "og:title", content: tr("Precios proveedores · Momento280") },
      {
        property: "og:description",
        content: tr("Tabla de precios de referencia de los proveedores de Momento280."),
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupplierPricesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

type Draft = {
  id: string | null;
  supplier: string;
  product: string;
  description: string;
  price: string;
  unit: string;
  category: string;
  validFrom: string;
  notes: string;
};

function SupplierPricesPage() {
  const { data: prices } = useSuspenseQuery(supplierPricesQuery);
  const { data: suppliers } = useSuspenseQuery(suppliersQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [importing, setImporting] = useState(false);
  const supplierFilter = search.proveedor ?? ALL;
  const categoryFilter = search.categoria ?? ALL;
  const refresh = () => qc.invalidateQueries({ queryKey: ["supplier-prices"] });

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const row = {
        supplier_id: d.supplier,
        product_name: d.product.trim(),
        description: d.description.trim() || null,
        unit_price: Number(d.price.replace(",", ".")),
        unit_label: d.unit,
        category: d.category,
        valid_from: d.validFrom || null,
        notes: d.notes.trim() || null,
        updated_at: new Date().toISOString(),
      };
      const res = d.id
        ? await supabase.from("supplier_prices").update(row).eq("id", d.id)
        : await supabase.from("supplier_prices").insert(row);
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => {
      toast.success(tr("Precio guardado."));
      setDraft(null);
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido guardar el precio.")),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("supplier_prices").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Precio eliminado."));
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido eliminar el precio.")),
  });

  const shown = prices.filter(
    (p) =>
      (supplierFilter === ALL || p.supplier_id === supplierFilter) &&
      (categoryFilter === ALL || p.category === categoryFilter),
  );
  const setFilter = (key: "proveedor" | "categoria", value: string) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, [key]: value === ALL ? undefined : value }),
      replace: true,
    });
  const blank = (): Draft => ({
    id: null,
    supplier: suppliers[0]?.id ?? "",
    product: "",
    description: "",
    price: "",
    unit: "unidades",
    category: "otros",
    validFrom: "",
    notes: "",
  });
  const price = draft ? Number(draft.price.replace(",", ".")) : NaN;
  const valid =
    !!draft &&
    !!draft.supplier &&
    draft.product.trim() !== "" &&
    draft.price.trim() !== "" &&
    Number.isFinite(price) &&
    price >= 0;

  return (
    <div>
      <PageHeader eyebrow={tr("Producción")} title={tr("Precios proveedores")}>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setImporting(true)}>
            <Upload /> {tr("Importar CSV")}
          </Button>
          <Button
            variant="gold"
            disabled={suppliers.length === 0}
            onClick={() => setDraft(blank())}
          >
            <Plus /> {tr("Nuevo precio")}
          </Button>
        </div>
      </PageHeader>
      <p className="mb-5 max-w-3xl text-sm text-muted-foreground">
        {tr(
          "Al añadir una línea a un presupuesto con el mismo nombre de producto, se apunta su coste y se sugiere un precio de venta con al menos un 30 % de margen.",
        )}
      </p>
      <div className="mb-4 flex flex-wrap gap-3">
        <SimpleSelect
          label={tr("Filtrar por proveedor")}
          className="w-56"
          value={supplierFilter}
          onChange={(v) => setFilter("proveedor", v)}
          options={[
            { value: ALL, label: tr("Todos los proveedores") },
            ...suppliers.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
        <SimpleSelect
          label={tr("Filtrar por categoría")}
          className="w-56"
          value={categoryFilter}
          onChange={(v) => setFilter("categoria", v)}
          options={[{ value: ALL, label: tr("Todas las categorías") }, ...SUPPLIER_PRICE_CATEGORIES]}
        />
      </div>
      {suppliers.length === 0 ? (
        <EmptyState
          title={tr("Sin proveedores")}
          hint={tr("Añade primero vuestros proveedores en la página Proveedores.")}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          title={tr("Sin precios")}
          hint={
            prices.length === 0
              ? tr("Añade los precios de referencia de vuestros proveedores.")
              : tr("Ningún precio coincide con el filtro.")
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("Producto")}</TableHead>
                <TableHead>{tr("Proveedor")}</TableHead>
                <TableHead>{tr("Categoría")}</TableHead>
                <TableHead className="text-right">{tr("Precio")}</TableHead>
                <TableHead className="text-right">{tr("Venta sugerida")}</TableHead>
                <TableHead>{tr("Desde")}</TableHead>
                <TableHead>
                  <span className="sr-only">{tr("Acciones")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((p) => (
                <TableRow key={p.id} data-testid="supplier-price">
                  <TableCell className="max-w-72">
                    <p className="font-medium">{p.product_name}</p>
                    {p.description && (
                      <p className="truncate text-xs text-muted-foreground">{p.description}</p>
                    )}
                    {p.notes && (
                      <p className="truncate text-xs text-muted-foreground italic">{p.notes}</p>
                    )}
                  </TableCell>
                  <TableCell>{p.supplier?.name ?? "—"}</TableCell>
                  <TableCell>{labelOf(SUPPLIER_PRICE_CATEGORIES, p.category)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {formatEUR(p.unit_price)}{" "}
                    <span className="text-xs text-muted-foreground">
                      / {labelOf(UNIT_LABELS, p.unit_label).toLocaleLowerCase("es")}
                    </span>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap text-muted-foreground">
                    {formatEUR(suggestedSalePrice(p.unit_price))}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {p.valid_from ? formatDate(p.valid_from) : "—"}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={tr("Editar {0}", { 0: p.product_name })}
                      onClick={() =>
                        setDraft({
                          id: p.id,
                          supplier: p.supplier_id,
                          product: p.product_name,
                          description: p.description ?? "",
                          price: String(p.unit_price),
                          unit: p.unit_label,
                          category: p.category,
                          validFrom: p.valid_from ?? "",
                          notes: p.notes ?? "",
                        })
                      }
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={tr("Eliminar {0}", { 0: p.product_name })}
                      onClick={() => remove.mutate(p.id)}
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <ImportSupplierPricesDialog
        open={importing}
        onOpenChange={setImporting}
        prices={prices}
        suppliers={suppliers}
        onDone={() => {
          void refresh();
          void qc.invalidateQueries({ queryKey: ["suppliers"] });
        }}
      />
      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {draft?.id ? tr("Editar precio") : tr("Nuevo precio")}
            </DialogTitle>
            <DialogDescription>
              {tr(
                "Escribe el producto con el mismo nombre que usáis en los presupuestos para que se reconozca.",
              )}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Producto")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Producto")}
                  value={draft.product}
                  onChange={(e) => setDraft({ ...draft, product: e.target.value })}
                />
              </Field>
              <Field label={tr("Proveedor")}>
                <SimpleSelect
                  label={tr("Proveedor")}
                  value={draft.supplier}
                  onChange={(supplier) => setDraft({ ...draft, supplier })}
                  options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
                />
              </Field>
              <Field label={tr("Categoría")}>
                <SimpleSelect
                  label={tr("Categoría")}
                  value={draft.category}
                  onChange={(category) => setDraft({ ...draft, category })}
                  options={SUPPLIER_PRICE_CATEGORIES}
                />
              </Field>
              <Field label={tr("Precio unitario (€)")}>
                <Input
                  aria-label={tr("Precio unitario")}
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                />
              </Field>
              <Field label={tr("Unidad")}>
                <SimpleSelect
                  label={tr("Unidad")}
                  value={draft.unit}
                  onChange={(unit) => setDraft({ ...draft, unit })}
                  options={
                    UNIT_LABELS.some((u) => u.value === draft.unit)
                      ? UNIT_LABELS
                      : [...UNIT_LABELS, { value: draft.unit, label: draft.unit }]
                  }
                />
              </Field>
              <Field label={tr("Válido desde")}>
                <Input
                  aria-label={tr("Válido desde")}
                  type="date"
                  value={draft.validFrom}
                  onChange={(e) => setDraft({ ...draft, validFrom: e.target.value })}
                />
              </Field>
              <Field label={tr("Descripción")}>
                <Input
                  aria-label={tr("Descripción")}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </Field>
              <Field label={tr("Notas")} className="sm:col-span-2">
                <Textarea
                  aria-label={tr("Notas")}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button disabled={!valid || save.isPending} onClick={() => draft && save.mutate(draft)}>
              {tr("Guardar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
