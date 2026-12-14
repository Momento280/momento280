import { AlertTriangle, CheckCircle2, Download, Upload, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { downloadBlob, readTextFile } from "@/lib/guest-files";
import { SUPPLIER_PRICE_CATEGORIES, UNIT_LABELS, labelOf } from "@/lib/labels";
import {
  PRICE_CSV_TEMPLATE,
  formatEUR,
  readPriceCsv,
  sameProductName,
  type PriceImportError,
  type PriceImportRow,
} from "@/lib/rules";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

type ExistingPrice = { id: string; supplier_id: string; product_name: string };
type Supplier = { id: string; name: string };
type Parsed = { rows: PriceImportRow[]; errors: PriceImportError[] };
type RowError = { row: number; reason: string };
type Result = { imported: number; suppliersCreated: number; skipped: number; errors: RowError[] };

const PREVIEW_ROWS = 5;
const BATCH = 25;

function issueText(e: PriceImportError): string {
  if (e.issue === "product") return tr("Falta el producto.");
  if (e.issue === "supplier") return tr("Falta el proveedor.");
  if (e.issue === "category")
    return e.value ? tr("Categoría desconocida: {0}.", { 0: e.value }) : tr("Falta la categoría.");
  return e.value ? tr("Precio no válido: {0}.", { 0: e.value }) : tr("Falta el precio.");
}

/** Upload a CSV of supplier prices, check it in a preview and save it; suppliers the file names and the app lacks are created. Team only. */
export function ImportSupplierPricesDialog({
  open,
  onOpenChange,
  prices,
  suppliers,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  prices: ExistingPrice[];
  suppliers: Supplier[];
  onDone: () => void;
}) {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [fileName, setFileName] = useState("");
  const [over, setOver] = useState(false);
  const [duplicates, setDuplicates] = useState<"overwrite" | "skip">("skip");
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const running = progress !== null;

  function reset() {
    setParsed(null);
    setFileName("");
    setOver(false);
    setDuplicates("skip");
    setProgress(null);
    setResult(null);
  }

  async function read(file: File) {
    if (!/\.csv$/i.test(file.name)) {
      toast.error(tr("El archivo debe ser un CSV."));
      return;
    }
    try {
      const found = readPriceCsv(await readTextFile(file), SUPPLIER_PRICE_CATEGORIES);
      if (found.rows.length === 0 && found.errors.length === 0) {
        toast.error(tr("El archivo no tiene precios."));
        return;
      }
      setFileName(file.name);
      setParsed(found);
    } catch {
      toast.error(tr("No se ha podido leer el archivo."));
    }
  }

  const supplierOf = (name: string, list: Supplier[] = suppliers) =>
    list.find((s) => sameProductName(s.name, name));
  const existingOf = (row: PriceImportRow, supplierId: string | undefined) =>
    supplierId
      ? prices.find(
          (p) => p.supplier_id === supplierId && sameProductName(p.product_name, row.product),
        )
      : undefined;

  const rows = parsed?.rows ?? [];
  const newSuppliers = rows.reduce<string[]>(
    (names, r) =>
      supplierOf(r.supplier) || names.some((n) => sameProductName(n, r.supplier))
        ? names
        : [...names, r.supplier],
    [],
  );
  const repeated = rows.filter((r) => existingOf(r, supplierOf(r.supplier)?.id)).length;
  const toImport = duplicates === "skip" ? rows.length - repeated : rows.length;

  async function run() {
    if (!parsed) return;
    setProgress(0);
    try {
      const known = [...suppliers];
      if (newSuppliers.length > 0) {
        const { data, error } = await supabase
          .from("suppliers")
          .insert(newSuppliers.map((name) => ({ name, type: "otro" })))
          .select("id, name");
        if (error) throw new Error(error.message);
        known.push(...data);
      }
      const today = new Date().toLocaleDateString("sv-SE");
      const errors: RowError[] = parsed.errors.map((e) => ({ row: e.row, reason: issueText(e) }));
      const failed = (row: number) =>
        errors.push({ row, reason: tr("No se ha podido guardar.") });
      let imported = 0;
      let skipped = 0;
      let handled = 0;
      const step = (n: number) => {
        handled += n;
        setProgress(Math.round((handled / Math.max(1, parsed.rows.length)) * 100));
      };
      const fresh: { row: number; values: ReturnType<typeof valuesOf> }[] = [];
      const valuesOf = (r: PriceImportRow, supplierId: string) => ({
        supplier_id: supplierId,
        product_name: r.product,
        category: r.category,
        unit_price: r.unit_price,
        unit_label: r.unit_label,
        description: r.description,
        notes: r.notes,
        valid_from: today,
      });
      for (const r of parsed.rows) {
        const supplier = supplierOf(r.supplier, known);
        if (!supplier) {
          failed(r.row);
          step(1);
          continue;
        }
        const existing = existingOf(r, supplier.id);
        if (!existing) {
          fresh.push({ row: r.row, values: valuesOf(r, supplier.id) });
        } else if (duplicates === "skip") {
          skipped += 1;
          step(1);
        } else {
          const { error } = await supabase
            .from("supplier_prices")
            .update({ ...valuesOf(r, supplier.id), updated_at: new Date().toISOString() })
            .eq("id", existing.id);
          if (error) failed(r.row);
          else imported += 1;
          step(1);
        }
      }
      for (let i = 0; i < fresh.length; i += BATCH) {
        const batch = fresh.slice(i, i + BATCH);
        const { error } = await supabase.from("supplier_prices").insert(batch.map((b) => b.values));
        if (error) batch.forEach((b) => failed(b.row));
        else imported += batch.length;
        step(batch.length);
      }
      errors.sort((a, b) => a.row - b.row);
      setResult({ imported, suppliersCreated: newSuppliers.length, skipped, errors });
      onDone();
    } catch {
      toast.error(tr("No se ha podido importar el archivo."));
    } finally {
      setProgress(null);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (running) return;
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {result ? tr("Importación completada") : tr("Importar CSV")}
          </DialogTitle>
          <DialogDescription>
            {result
              ? fileName
              : tr(
                  "Columnas: producto, proveedor, categoria, precio_unitario, unidad, descripcion y notas. Los proveedores que no existan se crean.",
                )}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <ul className="grid gap-3 text-sm" data-testid="price-import-result">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="size-5 shrink-0 text-success" />
              {tr("{0} precios importados correctamente", { 0: result.imported })}
            </li>
            {result.skipped > 0 && (
              <li className="flex items-center gap-2 text-muted-foreground">
                <CheckCircle2 className="size-5 shrink-0" />
                {tr("{0} precios ya existentes sin cambios", { 0: result.skipped })}
              </li>
            )}
            <li className="flex items-center gap-2">
              <AlertTriangle className="size-5 shrink-0 text-gold" />
              {tr("{0} proveedores nuevos creados", { 0: result.suppliersCreated })}
            </li>
            <li className="flex items-start gap-2">
              <XCircle className="size-5 shrink-0 text-destructive" />
              <div className="min-w-0">
                {tr("{0} filas con errores", { 0: result.errors.length })}
                <ErrorList errors={result.errors} />
              </div>
            </li>
          </ul>
        ) : running ? (
          <div className="grid gap-3 py-4">
            <p className="text-sm text-muted-foreground">{tr("Importando...")}</p>
            <Progress
              value={progress}
              aria-label={tr("Importando...")}
              className="bg-gold/20 [&>div]:bg-gold"
            />
          </div>
        ) : !parsed ? (
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const file = e.dataTransfer.files[0];
              if (file) void read(file);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground transition-colors hover:border-gold focus-within:border-gold",
              over && "border-gold bg-gold/5",
            )}
          >
            <Upload className="size-6 text-gold" />
            {tr("Arrastra un archivo CSV o haz clic para seleccionar")}
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              aria-label={tr("Archivo CSV")}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void read(file);
              }}
            />
          </label>
        ) : (
          <div className="grid gap-4">
            <div>
              <p className="eyebrow mb-2">
                {tr("Vista previa")} · {fileName}
              </p>
              {rows.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{tr("Producto")}</TableHead>
                        <TableHead>{tr("Proveedor")}</TableHead>
                        <TableHead>{tr("Categoría")}</TableHead>
                        <TableHead className="text-right">{tr("Precio")}</TableHead>
                        <TableHead>{tr("Unidad")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.slice(0, PREVIEW_ROWS).map((r) => (
                        <TableRow key={r.row} data-testid="price-import-row">
                          <TableCell className="font-medium">{r.product}</TableCell>
                          <TableCell>{r.supplier}</TableCell>
                          <TableCell>{labelOf(SUPPLIER_PRICE_CATEGORIES, r.category)}</TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            {formatEUR(r.unit_price)}
                          </TableCell>
                          <TableCell>{labelOf(UNIT_LABELS, r.unit_label)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {tr("Ninguna fila del archivo se puede importar.")}
                </p>
              )}
            </div>
            <p className="font-medium" data-testid="price-import-summary">
              {tr("Se importarán {0} precios", { 0: toImport })}
            </p>
            {newSuppliers.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {tr("Se crearán {0} proveedores nuevos: {1}", {
                  0: newSuppliers.length,
                  1: newSuppliers.join(", "),
                })}
              </p>
            )}
            {repeated > 0 && (
              <div className="rounded-xl border bg-warning-soft/40 p-4">
                <p className="mb-3 text-sm">
                  {tr("{0} precios ya existen con el mismo producto y proveedor. ¿Qué hacemos?", {
                    0: repeated,
                  })}
                </p>
                <RadioGroup
                  value={duplicates}
                  onValueChange={(v) => setDuplicates(v === "overwrite" ? "overwrite" : "skip")}
                  className="grid gap-2"
                >
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="skip" /> {tr("Saltar los que ya existen")}
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <RadioGroupItem value="overwrite" /> {tr("Sobrescribir con los del archivo")}
                  </label>
                </RadioGroup>
              </div>
            )}
            {parsed.errors.length > 0 && (
              <div className="text-sm">
                <p className="flex items-center gap-2 text-destructive">
                  <XCircle className="size-4 shrink-0" />
                  {tr("{0} filas con errores", { 0: parsed.errors.length })}
                </p>
                <ErrorList
                  errors={parsed.errors.map((e) => ({ row: e.row, reason: issueText(e) }))}
                />
              </div>
            )}
          </div>
        )}

        <DialogFooter className="items-center gap-3 sm:justify-between">
          {result ? (
            <span />
          ) : (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              onClick={() =>
                downloadBlob(
                  new Blob(["\uFEFF", PRICE_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" }),
                  "plantilla-precios-proveedores.csv",
                )
              }
            >
              <Download className="size-4" /> {tr("Descargar plantilla CSV")}
            </button>
          )}
          {result ? (
            <Button
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
            >
              {tr("Cerrar")}
            </Button>
          ) : (
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={running}
                onClick={() => {
                  reset();
                  onOpenChange(false);
                }}
              >
                {tr("Cancelar")}
              </Button>
              <Button variant="gold" disabled={running || toImport === 0} onClick={() => void run()}>
                {tr("Importar")}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ErrorList({ errors }: { errors: RowError[] }) {
  if (errors.length === 0) return null;
  return (
    <ul className="mt-1 max-h-40 overflow-y-auto text-xs text-muted-foreground">
      {errors.map((e, i) => (
        <li key={`${e.row}-${i}`}>
          {tr("Fila {0}: {1}", { 0: e.row, 1: e.reason })}
        </li>
      ))}
    </ul>
  );
}
