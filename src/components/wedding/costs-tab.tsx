import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Clock, Factory, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import {
  budgetItemCostsQuery,
  budgetQuery,
  costSettingsQuery,
  supplierPricesQuery,
  suppliersQuery,
} from "@/lib/queries";
import { COST_TYPES, UNIT_LABELS, labelOf } from "@/lib/labels";
import {
  HOUR_RATE,
  budgetTotal,
  defaultWorkHours,
  formatEUR,
  itemCostTotal,
  madridDate,
  marginOf,
  supplierPriceList,
  workHoursCost,
  type Margin,
} from "@/lib/rules";
import { EmptyState, Field, SimpleSelect } from "@/components/bits";
import { MarginPill } from "@/components/wedding/margin-pill";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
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

type Item = {
  id: string;
  name: string;
  quantity: number;
  unit_price: number;
  rejected?: boolean | null;
  /** Piece type; decides the work hours suggested for a new cost. */
  category?: string | null;
};
type CostTable = "budget_item_costs" | "prospect_item_costs";
type CostRow = Omit<
  Tables<"budget_item_costs">,
  "id" | "budget_item_id" | "created_at" | "updated_at"
>;
/** A cost of a budget line, whichever table it is stored in. */
export type Cost = CostRow & { id: string; item_id: string; supplier: { name: string } | null };

async function saveCost(table: CostTable, itemId: string, id: string | null, row: CostRow) {
  const stamped = { ...row, updated_at: new Date().toISOString() };
  if (table === "budget_item_costs") {
    return id
      ? supabase.from(table).update(stamped).eq("id", id)
      : supabase.from(table).insert({ ...row, budget_item_id: itemId });
  }
  return id
    ? supabase.from(table).update(stamped).eq("id", id)
    : supabase.from(table).insert({ ...row, prospect_item_id: itemId });
}
type Draft = {
  id: string | null;
  itemId: string;
  itemName: string;
  type: string;
  supplier: string;
  description: string;
  quantity: string;
  unit: string;
  price: string;
  notes: string;
  /** Estimated work hours and the hourly rate they are charged at. */
  hours: string;
  rate: number;
  /** The supplier price picked to fill the unit price, if any. */
  product: string;
};

const ICONS = { proveedor: Factory, horas: Clock, material: Package } as const;
const NO_SUPPLIER = "none";

function typeDefaults(
  type: string,
  rate: number,
): Pick<Draft, "type" | "unit" | "price" | "supplier" | "product"> {
  if (type === "horas")
    return { type, unit: "horas", price: rate.toFixed(2), supplier: NO_SUPPLIER, product: "" };
  return { type, unit: "unidades", price: "", supplier: NO_SUPPLIER, product: "" };
}

const hoursText = (n: number) => String(n).replace(".", ",");

function number(text: string): number {
  return Number(text.replace(",", "."));
}

export function CostsTab({ weddingId }: { weddingId: string }) {
  const qc = useQueryClient();
  const { data: budget } = useQuery(budgetQuery(weddingId));
  const { data: costs } = useQuery(budgetItemCostsQuery(weddingId));
  if (!budget || !costs)
    return <p className="text-sm text-muted-foreground">{tr("Cargando costes…")}</p>;
  return (
    <CostsPanel
      items={budget.items}
      costs={costs.map((c) => ({ ...c, item_id: c.budget_item_id }))}
      table="budget_item_costs"
      emptyHint={tr(
        "Añade primero los conceptos en la pestaña Presupuesto; después podrás registrar lo que cuesta cada uno.",
      )}
      onChanged={() => qc.invalidateQueries({ queryKey: ["weddings"] })}
    />
  );
}

/** What each budget line costs (supplier, hours, own material) and the margin it leaves. Team only. */
export function CostsPanel({
  items,
  costs,
  table,
  emptyHint,
  onChanged,
}: {
  items: Item[];
  costs: Cost[];
  table: CostTable;
  emptyHint: string;
  onChanged: () => unknown;
}) {
  const { data: suppliers = [] } = useQuery(suppliersQuery);
  const { data: prices = [] } = useQuery(supplierPricesQuery);
  const { data: settings } = useQuery(costSettingsQuery);
  const rate = settings?.hour_rate ?? HOUR_RATE;
  const [draft, setDraft] = useState<Draft | null>(null);
  const refresh = onChanged;

  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const row = {
        cost_type: d.type,
        description: d.description.trim(),
        supplier_id: d.type === "proveedor" && d.supplier !== NO_SUPPLIER ? d.supplier : null,
        quantity: number(d.quantity),
        unit_price: number(d.price),
        unit_label: d.unit,
        notes: d.notes.trim() || null,
        // Costs of type "horas" already are hours: they carry no extra estimate.
        work_hours: d.type === "horas" ? 0 : number(d.hours) || 0,
        hour_rate: d.rate,
      };
      const res = await saveCost(table, d.itemId, d.id, row);
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => {
      toast.success(tr("Coste guardado."));
      setDraft(null);
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido guardar el coste.")),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: () => toast.error(tr("No se ha podido quitar el coste.")),
  });

  if (items.length === 0) {
    return <EmptyState title={tr("Sin líneas de presupuesto")} hint={emptyHint} />;
  }

  const pvpTotal = budgetTotal(items);
  const costTotal = itemCostTotal(costs);
  const total: Margin | null = costs.length > 0 ? marginOf(pvpTotal, costTotal) : null;
  const withoutCosts = items.filter((i) => !costs.some((c) => c.item_id === i.id)).length;
  const quantityOk = draft ? number(draft.quantity) > 0 : false;
  const priceOk = draft ? draft.price.trim() !== "" && number(draft.price) >= 0 : false;
  const hoursOk = draft ? draft.type === "horas" || (number(draft.hours) || 0) >= 0 : false;
  const supplierPrices =
    draft && draft.type === "proveedor" && draft.supplier !== NO_SUPPLIER
      ? supplierPriceList(draft.supplier, prices, madridDate())
      : [];
  const draftHours = draft && draft.type !== "horas" ? number(draft.hours) || 0 : 0;
  const draftTotal = draft
    ? itemCostTotal([
        {
          quantity: number(draft.quantity) || 0,
          unit_price: number(draft.price) || 0,
          work_hours: draftHours,
          hour_rate: draft.rate,
        },
      ])
    : 0;

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        {tr("Información interna: solo la ve el equipo de Momento280.")}
      </p>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={tr("PVP total")} value={formatEUR(pvpTotal)} testId="costs-pvp" />
        <Stat label={tr("Coste total")} value={formatEUR(costTotal)} testId="costs-cost" />
        <Stat
          label={tr("Margen €")}
          value={total ? formatEUR(total.margin) : "—"}
          testId="costs-margin"
        />
        <div className="rounded-xl border bg-card p-4 shadow-soft">
          <dt className="eyebrow mb-2">{tr("Margen %")}</dt>
          <dd data-testid="costs-margin-pct">
            <MarginPill margin={total} className="px-3 py-1 text-base" />
          </dd>
        </div>
      </dl>
      {total && withoutCosts > 0 && (
        <p className="text-sm text-muted-foreground">
          {withoutCosts === 1
            ? tr("Hay 1 línea sin costes registrados")
            : tr("Hay {0} líneas sin costes registrados", { 0: withoutCosts })}
          {tr(": el margen real puede ser menor.")}
        </p>
      )}

      <ul className="grid gap-3">
        {items.map((item) => (
          <ItemCosts
            key={item.id}
            item={item}
            costs={costs.filter((c) => c.item_id === item.id)}
            onAdd={() =>
              setDraft({
                id: null,
                itemId: item.id,
                itemName: item.name,
                description: "",
                quantity: "1",
                notes: "",
                // Suggested once per line: a second cost of the same piece adds no more hours.
                hours: costs.some((c) => c.item_id === item.id && c.work_hours > 0)
                  ? "0"
                  : hoursText(defaultWorkHours(item.category, settings?.default_hours)),
                rate,
                ...typeDefaults("proveedor", rate),
              })
            }
            onEdit={(c) =>
              setDraft({
                id: c.id,
                itemId: item.id,
                itemName: item.name,
                type: c.cost_type,
                supplier: c.supplier_id ?? NO_SUPPLIER,
                description: c.description,
                quantity: String(c.quantity),
                unit: c.unit_label ?? "unidades",
                price: String(c.unit_price),
                notes: c.notes ?? "",
                hours: hoursText(c.work_hours),
                rate: c.work_hours > 0 ? c.hour_rate : rate,
                product: "",
              })
            }
            onRemove={(id) => remove.mutate(id)}
          />
        ))}
      </ul>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {draft?.id ? tr("Editar coste") : tr("Añadir coste")}
            </DialogTitle>
            <DialogDescription>{draft?.itemName}</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={tr("Tipo de coste")}
                className={draft.type === "proveedor" ? "" : "sm:col-span-2"}
              >
                <SimpleSelect
                  label={tr("Tipo de coste")}
                  value={draft.type}
                  onChange={(type) => setDraft({ ...draft, ...typeDefaults(type, rate) })}
                  options={COST_TYPES}
                />
              </Field>
              {draft.type === "proveedor" && (
                <Field label={tr("Proveedor")}>
                  <SimpleSelect
                    label={tr("Proveedor")}
                    value={draft.supplier}
                    onChange={(supplier) => setDraft({ ...draft, supplier, product: "" })}
                    options={[
                      { value: NO_SUPPLIER, label: tr("Sin especificar") },
                      ...suppliers.map((s) => ({ value: s.id, label: s.name })),
                    ]}
                  />
                </Field>
              )}
              {draft.type === "proveedor" && draft.supplier !== NO_SUPPLIER && (
                <div className="sm:col-span-2">
                  {supplierPrices.length === 0 ? (
                    <p className="text-sm text-muted-foreground" data-testid="no-supplier-prices">
                      {tr(
                        "Este proveedor no tiene precios en la tabla de precios: escribe el precio a mano.",
                      )}
                    </p>
                  ) : (
                    <Field label={tr("Producto de su tabla de precios")}>
                      <SimpleSelect
                        label={tr("Producto de su tabla de precios")}
                        placeholder={tr("Elegir producto…")}
                        value={draft.product}
                        onChange={(product) => {
                          const p = supplierPrices.find((x) => x.id === product);
                          if (!p) return;
                          setDraft({
                            ...draft,
                            product,
                            price: String(p.unit_price),
                            unit: UNIT_LABELS.some((u) => u.value === p.unit_label)
                              ? p.unit_label
                              : draft.unit,
                            description: draft.description.trim() ? draft.description : p.product_name,
                          });
                        }}
                        options={supplierPrices.map((p) => ({
                          value: p.id,
                          label: `${p.product_name} · ${formatEUR(p.unit_price)} / ${labelOf(UNIT_LABELS, p.unit_label).toLowerCase()}`,
                        }))}
                      />
                    </Field>
                  )}
                </div>
              )}
              <Field label={tr("Descripción")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Descripción del coste")}
                  placeholder={tr("Base de madera de pino")}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </Field>
              <Field label={tr("Cantidad")}>
                <Input
                  aria-label={tr("Cantidad")}
                  type="number"
                  min={0}
                  step="0.25"
                  value={draft.quantity}
                  onChange={(e) => setDraft({ ...draft, quantity: e.target.value })}
                />
              </Field>
              <Field label={tr("Unidad")}>
                <SimpleSelect
                  label={tr("Unidad")}
                  value={draft.unit}
                  onChange={(unit) => setDraft({ ...draft, unit })}
                  options={UNIT_LABELS}
                />
              </Field>
              <Field label={tr("Precio unitario (€)")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Precio unitario del coste")}
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                />
              </Field>
              {draft.type !== "horas" && (
                <Field label={tr("Horas de trabajo estimadas")} className="sm:col-span-2">
                  <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3">
                    <Input
                      aria-label={tr("Horas de trabajo estimadas")}
                      type="number"
                      min={0}
                      step="0.25"
                      value={draft.hours.replace(",", ".")}
                      onChange={(e) => setDraft({ ...draft, hours: e.target.value })}
                    />
                    <p className="text-sm text-muted-foreground" data-testid="cost-hours-subtotal">
                      × {formatEUR(draft.rate)}/h = {formatEUR(workHoursCost(draftHours, draft.rate))}
                    </p>
                  </div>
                </Field>
              )}
              <p className="text-sm sm:col-span-2" data-testid="cost-draft-total">
                {tr("Coste total de esta línea:")}{" "}
                <span className="font-medium">{formatEUR(draftTotal)}</span>
              </p>
              <Field label={tr("Notas (opcional)")} className="sm:col-span-2">
                <Textarea
                  aria-label={tr("Notas del coste")}
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="gold"
              disabled={
                !draft ||
                !draft.description.trim() ||
                !quantityOk ||
                !priceOk ||
                !hoursOk ||
                save.isPending
              }
              onClick={() => draft && save.mutate(draft)}
            >
              {tr("Guardar coste")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-soft">
      <dt className="eyebrow mb-1">{label}</dt>
      <dd className="font-display text-3xl" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

function ItemCosts({
  item,
  costs,
  onAdd,
  onEdit,
  onRemove,
}: {
  item: Item;
  costs: Cost[];
  onAdd: () => void;
  onEdit: (cost: Cost) => void;
  onRemove: (id: string) => void;
}) {
  const [open, setOpen] = useState(costs.length > 0);
  const pvp = budgetTotal([item]);
  const cost = itemCostTotal(costs);
  const margin = costs.length > 0 ? marginOf(pvp, cost) : null;

  return (
    <li className="rounded-xl border bg-card shadow-soft">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 text-left">
          <div className="min-w-0">
            <p className="truncate font-medium">{item.name}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>
                {tr("PVP")} {formatEUR(pvp)}
              </span>
              <span>
                {tr("Coste")} {formatEUR(cost)}
              </span>
              <span>
                {tr("Margen")} {margin ? formatEUR(margin.margin) : "—"}
              </span>
              <MarginPill margin={margin} />
            </p>
          </div>
          <ChevronDown
            className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t px-4 pt-3 pb-4">
          {costs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {tr("Todavía no hay costes para esta línea.")}
            </p>
          ) : (
            <ul className="grid gap-2">
              {costs.map((c) => {
                const Icon = ICONS[c.cost_type as keyof typeof ICONS] ?? Package;
                return (
                  <li
                    key={c.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 rounded-lg bg-secondary/50 p-3"
                  >
                    <Icon
                      className="mt-0.5 size-4 shrink-0 text-gold-deep"
                      aria-label={labelOf(COST_TYPES, c.cost_type)}
                    />
                    <div className="min-w-0">
                      <p className="font-medium">{c.description}</p>
                      <p className="text-sm text-muted-foreground">
                        {c.quantity} {labelOf(UNIT_LABELS, c.unit_label).toLowerCase()} ×{" "}
                        {formatEUR(c.unit_price)}
                        {c.work_hours > 0 &&
                          ` + ${hoursText(c.work_hours)} h × ${formatEUR(c.hour_rate)}`}{" "}
                        = <span className="text-foreground">{formatEUR(itemCostTotal([c]))}</span>
                        {c.supplier ? ` · ${c.supplier.name}` : ""}
                      </p>
                      {c.notes && <p className="mt-1 text-sm text-muted-foreground">{c.notes}</p>}
                    </div>
                    <div className="flex shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={tr("Editar {0}", { 0: c.description })}
                        onClick={() => onEdit(c)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={tr("Quitar {0}", { 0: c.description })}
                        onClick={() => onRemove(c.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <Button variant="outline" className="mt-3" onClick={onAdd}>
            <Plus /> {tr("Añadir coste")}
          </Button>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}
