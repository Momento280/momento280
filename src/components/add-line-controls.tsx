import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supplierPricesQuery } from "@/lib/queries";
import { UNIT_LABELS, labelOf } from "@/lib/labels";
import {
  budgetLineCategory,
  currentSupplierPrices,
  formatEUR,
  madridDate,
  marginOf,
  suggestedSalePrice,
  MIN_SUGGESTED_MARGIN,
} from "@/lib/rules";
import { Field, SimpleSelect } from "@/components/bits";
import { MarginPill } from "@/components/wedding/margin-pill";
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
import { tr } from "@/lib/i18n";

export type NewLine = {
  name: string;
  description: string | null;
  unit_price: number;
  category: string | null;
  product_id: string | null;
};
/** Supplier cost recorded with a new line, one unit of it. */
export type NewLineCost = {
  supplier_id: string;
  description: string;
  unit_price: number;
  unit_label: string;
};
type Product = {
  id: string;
  name: string;
  description: string | null;
  base_price: number;
  category: string;
};

/**
 * "Añadir del catálogo" and "Añadir de precios de proveedor". When the product is in the supplier price table,
 * the admin sees its cost and a suggested sale price before the line is added.
 */
export function AddLineControls({
  products,
  onAdd,
}: {
  products: Product[];
  onAdd: (line: NewLine, cost: NewLineCost | null) => void;
}) {
  const { data: prices = [] } = useQuery(supplierPricesQuery);
  const today = madridDate();
  const [pending, setPending] = useState<NewLine | null>(null);
  const [chosen, setChosen] = useState("");
  const [price, setPrice] = useState("");

  const matches = pending ? currentSupplierPrices(pending.name, prices, today) : [];
  const match = matches.find((m) => m.id === chosen) ?? matches[0];
  const pvp = Number(price.replace(",", "."));
  const priceOk = price.trim() !== "" && Number.isFinite(pvp) && pvp >= 0;

  function propose(line: NewLine) {
    const found = currentSupplierPrices(line.name, prices, today);
    const first = found[0];
    if (!first) return onAdd(line, null);
    setPending(line);
    setChosen(first.id);
    setPrice(suggestedSalePrice(first.unit_price).toFixed(2));
  }

  const productNames = [
    ...new Map(
      prices
        .filter((p) => !p.valid_from || p.valid_from <= today)
        .map((p) => [p.product_name.trim().toLocaleLowerCase("es"), p]),
    ).values(),
  ];

  return (
    <>
      <SimpleSelect
        label={tr("Añadir del catálogo")}
        className="w-64"
        value=""
        placeholder={tr("Añadir del catálogo…")}
        onChange={(id) => {
          const p = products.find((x) => x.id === id);
          if (p)
            propose({
              name: p.name,
              description: p.description,
              unit_price: p.base_price,
              product_id: p.id,
              category: p.category,
            });
        }}
        options={products.map((p) => ({
          value: p.id,
          label: `${p.name} · ${formatEUR(p.base_price)}`,
        }))}
      />
      {productNames.length > 0 && (
        <SimpleSelect
          label={tr("Añadir de precios de proveedor")}
          className="w-64"
          value=""
          placeholder={tr("Añadir de precios de proveedor…")}
          onChange={(id) => {
            const p = prices.find((x) => x.id === id);
            if (p)
              propose({
                name: p.product_name,
                description: p.description,
                unit_price: 0,
                product_id: null,
                category: budgetLineCategory(p.category, p.product_name),
              });
          }}
          options={productNames.map((p) => ({ value: p.id, label: p.product_name }))}
        />
      )}
      <Dialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{tr("Precio de venta")}</DialogTitle>
            <DialogDescription>
              «{pending?.name}
              {tr("» está en la tabla de precios de proveedores. Su coste se apuntará en Costes.")}
            </DialogDescription>
          </DialogHeader>
          {pending && match && (
            <div className="grid gap-4">
              {matches.length > 1 ? (
                <Field label={tr("Proveedor")}>
                  <SimpleSelect
                    label={tr("Proveedor")}
                    value={match.id}
                    onChange={(id) => {
                      setChosen(id);
                      const m = matches.find((x) => x.id === id);
                      if (m) setPrice(suggestedSalePrice(m.unit_price).toFixed(2));
                    }}
                    options={matches.map((m) => ({
                      value: m.id,
                      label: `${m.supplier?.name ?? "Proveedor"} · ${formatEUR(m.unit_price)}`,
                    }))}
                  />
                </Field>
              ) : (
                <p className="text-sm">
                  {tr("Proveedor:")}{" "}
                  <span className="font-medium">{match.supplier?.name ?? "—"}</span>
                </p>
              )}
              <dl className="grid grid-cols-[auto_auto] justify-start gap-x-6 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{tr("Coste proveedor")}</dt>
                <dd data-testid="supplier-cost">
                  {formatEUR(match.unit_price)} /{" "}
                  {labelOf(UNIT_LABELS, match.unit_label).toLocaleLowerCase("es")}
                </dd>
                <dt className="text-muted-foreground">
                  {tr("Precio sugerido (margen mín.")} {MIN_SUGGESTED_MARGIN} %)
                </dt>
                <dd data-testid="suggested-price">
                  {formatEUR(suggestedSalePrice(match.unit_price))}
                </dd>
              </dl>
              <Field label={tr("Precio de venta por unidad")}>
                <div className="flex items-center gap-3">
                  <Input
                    aria-label={tr("Precio de venta")}
                    type="number"
                    min={0}
                    step="0.01"
                    className="w-36"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                  />
                  <MarginPill margin={priceOk ? marginOf(pvp, match.unit_price) : null} />
                </div>
              </Field>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                if (pending) onAdd(pending, null);
                setPending(null);
              }}
            >
              {tr("Añadir sin coste")}
            </Button>
            <Button
              variant="gold"
              disabled={!priceOk || !match}
              onClick={() => {
                if (!pending || !match) return;
                onAdd(
                  { ...pending, unit_price: Math.round(pvp * 100) / 100 },
                  {
                    supplier_id: match.supplier_id,
                    description: match.product_name,
                    unit_price: match.unit_price,
                    unit_label: match.unit_label,
                  },
                );
                setPending(null);
              }}
            >
              {tr("Añadir línea")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
