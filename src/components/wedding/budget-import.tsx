import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/db";
import {
  BUDGET_FILE_ACCEPT,
  budgetFileKind,
  readBudgetImage,
  readBudgetPdf,
  readBudgetSheet,
} from "@/lib/budget-files";
import { readBudgetDocument } from "@/lib/budget-import.functions";
import { isDemo } from "@/lib/demo/mode";

import { PRODUCT_CATEGORIES } from "@/lib/labels";
import { removeImages, uploadFile } from "@/lib/media";
import { budgetTotal, formatEUR, parseAmount } from "@/lib/rules";
import { FileButton, SimpleSelect } from "@/components/bits";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { tr } from "@/lib/i18n";

type Row = { concept: string; category: string; quantity: string; unit_price: string };
const qty = (r: Row) => Math.max(1, Math.round(parseAmount(r.quantity) ?? 1));
const price = (r: Row) => Math.max(0, parseAmount(r.unit_price) ?? 0);

/** Upload a budget made elsewhere, check its lines in an editable preview and turn them into budget lines. Team only. */
export function ImportBudgetDialog({
  target,
  existingLines,
  open,
  onOpenChange,
  onDone,
}: {
  /** A wedding keeps the original file next to its budget; a prospect only gets the lines. */
  target: { weddingId: string; previousFile: string | null } | { prospectId: string };
  existingLines: number;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const readDocument = useServerFn(readBudgetDocument);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"add" | "replace" | null>(null);
  // Only the last file chosen counts.
  const readId = useRef(0);

  function reset() {
    readId.current += 1;
    read.reset();
    setRows(null);
    setFile(null);
    setMode(null);
  }

  const read = useMutation({
    mutationFn: async (picked: File) => {
      const kind = budgetFileKind(picked);
      reset();
      const id = readId.current;
      if (!kind) throw new Error("formato");
      setFile(picked);
      if (kind === "sheet") return { id, lines: await readBudgetSheet(picked) };
      if (isDemo()) throw new Error("demo");
      const result = await readDocument({
        data: kind === "pdf" ? await readBudgetPdf(picked) : await readBudgetImage(picked),
      });
      if (result.error) throw new Error("lectura");
      return { id, lines: result.lines };
    },
    onSuccess: ({ id, lines }) => {
      if (id !== readId.current) return;
      if (lines.length === 0) {
        toast.error(tr("No hemos encontrado conceptos con precio en el archivo."));
        setFile(null);
        return;
      }
      setRows(
        lines.map((l) => ({
          concept: l.concept,
          category: l.category,
          quantity: String(l.quantity),
          unit_price: String(l.unit_price),
        })),
      );
    },
    onError: (e) => {
      setFile(null);
      toast.error(
        e.message === "demo"
          ? tr("En modo demo no se leen fotos ni PDF: prueba con un Excel o un CSV.")
          : e.message === "formato"
            ? tr("Formato no admitido. Sube un PDF, una imagen (JPG o PNG) o un Excel/CSV.")
          : e.message === "lectura"
            ? tr(
                "No se ha podido leer el documento. Prueba con un archivo más nítido o con el Excel.",
              )
            : tr("No se ha podido leer el archivo."),
      );
    },
  });

  const confirm = useMutation({
    mutationFn: async (list: Row[]) => {
      if (!file) throw new Error("archivo");
      const payload = list
        .filter((r) => r.concept.trim())
        .map((r) => ({
          name: r.concept.trim(),
          category: r.category,
          quantity: qty(r),
          unit_price: price(r),
        }));
      if ("prospectId" in target) {
        const { data, error } = await supabase.rpc("import_prospect_items", {
          _prospect_id: target.prospectId,
          _rows: payload,
          _replace: mode === "replace",
        });
        if (error) throw new Error(error.message);
        return data;
      }
      // The original file is kept as a reference next to the budget.
      const path = await uploadFile(`weddings/${target.weddingId}/budget`, file);
      const { data, error } = await supabase.rpc("import_budget_items", {
        _wedding_id: target.weddingId,
        _rows: payload,
        _replace: mode === "replace",
        _file_path: path,
        _file_name: file.name,
      });
      if (error) {
        await removeImages([path]);
        throw new Error(error.message);
      }
      if (target.previousFile) await removeImages([target.previousFile]);
      return data;
    },
    onSuccess: (count) => {
      toast.success(tr("{0} líneas importadas al presupuesto.", { 0: count }));
      reset();
      onOpenChange(false);
      onDone();
    },
    onError: () => toast.error(tr("No se ha podido importar el presupuesto.")),
  });

  const setCell = (i: number, patch: Partial<Row>) =>
    setRows((prev) => (prev ? prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) : prev));
  const valid = rows?.filter((r) => r.concept.trim()) ?? [];
  const total = budgetTotal(valid.map((r) => ({ quantity: qty(r), unit_price: price(r) })));
  const needsChoice = existingLines > 0 && mode === null;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("Importar presupuesto")}</DialogTitle>
          <DialogDescription>
            {rows && file
              ? tr(
                  "{0} · revisa las líneas antes de confirmar. Puedes corregir, quitar o añadir lo que haga falta.",
                  { 0: file.name },
                )
              : tr(
                  "Sube un presupuesto hecho en otra plataforma (PDF, imagen JPG o PNG, Excel o CSV). Antes de guardar verás una vista previa.",
                )}
          </DialogDescription>
        </DialogHeader>

        {!rows ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-6">
            {read.isPending ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> {tr("Leyendo")}{" "}
                {file?.name ?? tr("el archivo")}…
              </p>
            ) : (
              <FileButton
                label={tr("Elegir archivo")}
                variant="gold"
                accept={BUDGET_FILE_ACCEPT}
                onFiles={(f) => f[0] && read.mutate(f[0])}
              />
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="max-h-[45vh] overflow-auto rounded-xl border">
              <table className="w-full min-w-[46rem] text-sm" data-testid="budget-import-preview">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr className="border-b text-left text-xs tracking-wider text-muted-foreground uppercase">
                    <th className="px-2 py-2 font-normal">{tr("Concepto")}</th>
                    <th className="w-40 px-2 py-2 font-normal">{tr("Categoría")}</th>
                    <th className="w-24 px-2 py-2 font-normal">{tr("Cantidad")}</th>
                    <th className="w-32 px-2 py-2 font-normal">{tr("Precio unitario")}</th>
                    <th className="w-28 px-2 py-2 text-right font-normal">{tr("Total")}</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0">
                      <td className="p-1">
                        <Input
                          aria-label={tr("Concepto, línea {0}", { 0: i + 1 })}
                          className="h-8"
                          value={r.concept}
                          onChange={(e) => setCell(i, { concept: e.target.value })}
                        />
                      </td>
                      <td className="p-1">
                        <SimpleSelect
                          label={tr("Categoría, línea {0}", { 0: i + 1 })}
                          className="h-8"
                          value={r.category}
                          options={PRODUCT_CATEGORIES}
                          onChange={(category) => setCell(i, { category })}
                        />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label={tr("Cantidad, línea {0}", { 0: i + 1 })}
                          className="h-8"
                          type="number"
                          min={1}
                          step={1}
                          value={r.quantity}
                          onChange={(e) => setCell(i, { quantity: e.target.value })}
                        />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label={tr("Precio unitario, línea {0}", { 0: i + 1 })}
                          className="h-8"
                          type="number"
                          min={0}
                          step="0.01"
                          value={r.unit_price}
                          onChange={(e) => setCell(i, { unit_price: e.target.value })}
                        />
                      </td>
                      <td
                        className="px-2 text-right whitespace-nowrap"
                        data-testid={`line-total-${i + 1}`}
                      >
                        {formatEUR(budgetTotal([{ quantity: qty(r), unit_price: price(r) }]))}
                      </td>
                      <td className="p-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={tr("Quitar línea {0}", { 0: i + 1 })}
                          onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                        >
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                variant="outline"
                onClick={() =>
                  setRows([
                    ...rows,
                    { concept: "", category: "otros", quantity: "1", unit_price: "0" },
                  ])
                }
              >
                <Plus /> {tr("Añadir línea")}
              </Button>
              <p className="text-sm text-muted-foreground">
                {tr("Total de las líneas:")}{" "}
                <strong
                  className="font-display text-xl font-medium text-foreground"
                  data-testid="budget-import-total"
                >
                  {formatEUR(total)}
                </strong>
              </p>
            </div>
            {existingLines > 0 && (
              <div className="grid gap-2 rounded-xl border bg-secondary/50 p-3 text-sm">
                <p>
                  {tr("Ya hay un presupuesto con")} {existingLines}{" "}
                  {existingLines === 1 ? tr("línea") : tr("líneas")}
                  {tr(". ¿Quieres reemplazarlo o añadir las nuevas líneas?")}
                </p>
                <RadioGroup
                  value={mode ?? ""}
                  onValueChange={(v) => setMode(v === "replace" ? "replace" : "add")}
                  className="gap-2"
                >
                  <label className="flex items-center gap-2">
                    <RadioGroupItem value="add" /> {tr("Añadir las nuevas líneas")}
                  </label>
                  <label className="flex items-center gap-2">
                    <RadioGroupItem value="replace" /> {tr("Reemplazar el presupuesto actual")}
                  </label>
                </RadioGroup>
                {mode === "replace" && (
                  <p className="text-muted-foreground">
                    {tr("Se eliminarán las líneas actuales y los costes registrados en ellas.")}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {rows && (
          <DialogFooter className="gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              {tr("Cancelar")}
            </Button>
            <FileButton
              label={tr("Subir otro archivo")}
              accept={BUDGET_FILE_ACCEPT}
              disabled={confirm.isPending}
              onFiles={(f) => f[0] && read.mutate(f[0])}
            />
            <Button
              variant="gold"
              disabled={valid.length === 0 || needsChoice || confirm.isPending}
              onClick={() => confirm.mutate(rows)}
            >
              {tr("Importar")} {valid.length} {valid.length === 1 ? tr("línea") : tr("líneas")}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
