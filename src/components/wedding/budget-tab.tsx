import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FileUp, Plus, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { budgetQuery, productsQuery } from "@/lib/queries";
import { BUDGET_STATUSES, labelOf } from "@/lib/labels";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import { downloadMedia, mediaFileName } from "@/lib/media";
import { budgetTotal, formatDateTime, formatEUR, vatBreakdown } from "@/lib/rules";
import { EmptyState, Pill, SimpleSelect } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ImportBudgetDialog } from "@/components/wedding/budget-import";

type Item = Tables<"budget_items">;

export function BudgetTab({ weddingId, canEdit }: { weddingId: string; canEdit: boolean }) {
  const qc = useQueryClient();
  const { data } = useQuery(budgetQuery(weddingId));
  const { data: products = [] } = useQuery({ ...productsQuery, enabled: canEdit });
  const refresh = () => {
    emailNotificationsSoon();
    return qc.invalidateQueries({ queryKey: ["weddings", weddingId, "budget"] });
  };
  const fail = () => toast.error("No se ha podido guardar el presupuesto.");
  const [importing, setImporting] = useState(false);

  const setIva = useMutation({
    mutationFn: async (iva_included: boolean) => {
      const { error } = await supabase.from("budgets").upsert({ wedding_id: weddingId, iva_included }, { onConflict: "wedding_id" });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["weddings", weddingId, "budget"] }),
    onError: fail,
  });

  const addItem = useMutation({
    mutationFn: async (row: { name: string; description: string | null; unit_price: number; product_id: string | null }) => {
      const { error } = await supabase.from("budget_items").insert({ ...row, wedding_id: weddingId, quantity: 1 });
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const updateItem = useMutation({
    mutationFn: async (p: { id: string; patch: Partial<Item> }) => {
      const { error } = await supabase.from("budget_items").update(p.patch).eq("id", p.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const removeItem = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("budget_items").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const setStatus = useMutation({
    mutationFn: async (status: string) => {
      const now = new Date().toISOString();
      const patch: Partial<Tables<"budgets">> = { status };
      if (status === "enviado" && !data?.budget?.sent_at) patch.sent_at = now;
      if (status === "aceptado" && !data?.budget?.accepted_at) patch.accepted_at = now;
      const { error } = await supabase.from("budgets").update(patch).eq("wedding_id", weddingId);
      if (error) throw new Error(error.message);
      return status;
    },
    onSuccess: (status) => {
      if (status === "enviado") toast.success("Presupuesto enviado. Planner y novios han sido avisados.");
      void refresh();
    },
    onError: fail,
  });

  if (!data) return <p className="text-sm text-muted-foreground">Cargando presupuesto…</p>;
  const { budget, items } = data;
  const saved = budget?.iva_included ?? false;
  const withVat = setIva.isPending ? (setIva.variables ?? saved) : saved;
  const totals = vatBreakdown(budgetTotal(items), withVat);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-soft">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          {canEdit ? (
            <SimpleSelect label="Estado del presupuesto" className="w-44" value={budget?.status ?? "borrador"} onChange={(s) => setStatus.mutate(s)} options={BUDGET_STATUSES} />
          ) : (
            <Pill tone="gold">{labelOf(BUDGET_STATUSES, budget?.status)}</Pill>
          )}
          {canEdit && (budget?.status ?? "borrador") === "borrador" && (
            <Button variant="gold" disabled={items.length === 0 || setStatus.isPending} onClick={() => setStatus.mutate("enviado")}>
              <Send /> Enviar presupuesto
            </Button>
          )}
          {budget?.sent_at && <span>Enviado: {formatDateTime(budget.sent_at)}</span>}
          {budget?.accepted_at && <span>Aceptado: {formatDateTime(budget.accepted_at)}</span>}
        </div>
        <div className="grid justify-items-end gap-1.5">
          {withVat && (
            <dl className="grid grid-cols-[auto_auto] gap-x-4 text-right text-sm text-muted-foreground" data-testid="budget-vat">
              <dt>Subtotal</dt>
              <dd>{formatEUR(totals.subtotal)}</dd>
              <dt>IVA (21%)</dt>
              <dd>{formatEUR(totals.vat)}</dd>
            </dl>
          )}
          <p className="flex items-baseline gap-2">
            {withVat && <span className="text-sm text-muted-foreground">Total con IVA</span>}
            <span className="font-display text-3xl" data-testid="budget-total">
              {formatEUR(totals.total)}
            </span>
          </p>
          {canEdit && (
            <label className="flex items-center gap-2 text-sm">
              <Switch aria-label="Incluir IVA (21%)" checked={withVat} disabled={setIva.isPending} onCheckedChange={(on) => setIva.mutate(on)} />
              Incluir IVA (21%)
            </label>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState title="Presupuesto vacío" hint={canEdit ? "Añade productos del catálogo o una línea libre." : "Todavía no hay conceptos."} />
      ) : (
        <ul className="grid gap-2">
          {items.map((i) => (
            <li key={i.id} className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_7rem_auto] sm:items-center">
              {canEdit ? (
                <div className="grid min-w-0 gap-1.5">
                  <Input aria-label="Concepto" defaultValue={i.name} onBlur={(e) => e.target.value.trim() && e.target.value !== i.name && updateItem.mutate({ id: i.id, patch: { name: e.target.value.trim() } })} />
                  <Input
                    aria-label="Descripción"
                    className="h-8 text-sm text-muted-foreground"
                    placeholder="Descripción"
                    defaultValue={i.description ?? ""}
                    onBlur={(e) => e.target.value !== (i.description ?? "") && updateItem.mutate({ id: i.id, patch: { description: e.target.value || null } })}
                  />
                </div>
              ) : (
                <div className="min-w-0">
                  <p className="font-medium">{i.name}</p>
                  {i.description && <p className="text-sm text-muted-foreground">{i.description}</p>}
                </div>
              )}
              {canEdit ? (
                <>
                  <Input aria-label="Cantidad" type="number" min={1} defaultValue={i.quantity} onBlur={(e) => Number(e.target.value) !== i.quantity && updateItem.mutate({ id: i.id, patch: { quantity: Math.max(1, Number(e.target.value) || 1) } })} />
                  <Input aria-label="Precio unitario" type="number" min={0} step="0.01" defaultValue={i.unit_price} onBlur={(e) => Number(e.target.value) !== i.unit_price && updateItem.mutate({ id: i.id, patch: { unit_price: Math.max(0, Number(e.target.value) || 0) } })} />
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">× {i.quantity}</p>
                  <p className="text-sm text-muted-foreground">{formatEUR(i.unit_price)}</p>
                </>
              )}
              <p className="font-medium sm:text-right">{formatEUR(budgetTotal([i]))}</p>
              {canEdit && (
                <Button variant="ghost" size="icon" aria-label={`Quitar ${i.name}`} onClick={() => removeItem.mutate(i.id)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <SimpleSelect
            label="Añadir del catálogo"
            className="w-64"
            value=""
            placeholder="Añadir del catálogo…"
            onChange={(id) => {
              const p = products.find((x) => x.id === id);
              if (p) addItem.mutate({ name: p.name, description: p.description, unit_price: p.base_price, product_id: p.id });
            }}
            options={products.map((p) => ({ value: p.id, label: `${p.name} · ${formatEUR(p.base_price)}` }))}
          />
          <Button variant="outline" onClick={() => addItem.mutate({ name: "Nuevo concepto", description: null, unit_price: 0, product_id: null })}>
            <Plus /> Línea libre
          </Button>
          <Button variant="outline" onClick={() => setImporting(true)}>
            <FileUp /> Importar presupuesto
          </Button>
          {budget?.source_file_path && (
            <Button
              variant="ghost"
              className="min-w-0 text-muted-foreground"
              onClick={() => {
                const path = budget.source_file_path;
                if (path) downloadMedia(path, budget.source_file_name || mediaFileName(path)).catch(() => toast.error("No se ha podido descargar el archivo."));
              }}
            >
              <FileText /> <span className="truncate">Archivo original: {budget.source_file_name || mediaFileName(budget.source_file_path)}</span>
            </Button>
          )}
        </div>
      )}
      {canEdit && (
        <ImportBudgetDialog
          weddingId={weddingId}
          existingLines={items.length}
          previousFile={budget?.source_file_path ?? null}
          open={importing}
          onOpenChange={setImporting}
          onDone={() => void refresh()}
        />
      )}
    </div>
  );
}
