import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/db";
import type { Tables } from "@/integrations/supabase/types";
import {
  GUEST_TEMPLATE_ROWS,
  buildSheetBlob,
  downloadBlob,
  guestFileKind,
  imageToDataUrl,
  readGuestFile,
} from "@/lib/guest-files";
import { readGuestListImage } from "@/lib/guest-import.functions";
import { isDemo } from "@/lib/demo/mode";

import {
  GUEST_FIELDS,
  cleanGuestDrafts,
  guestRowDoubt,
  matchMenuName,
  normalizeTableName,
  splitAllergies,
  type GuestDraft,
  type GuestField,
} from "@/lib/rules";
import { cn } from "@/lib/utils";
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
import { tr } from "@/lib/i18n";

type Sheet = { headers: string[]; rows: string[][] };
type Mapping = Record<GuestField, string>;
const ACCEPT = ".xlsx,.xls,.csv,.docx,.jpg,.jpeg,.png,.webp,image/*";

function applyMapping(sheet: Sheet, mapping: Mapping): GuestDraft[] {
  const at = (row: string[], field: GuestField) =>
    mapping[field] === "none" ? "" : (row[Number(mapping[field])] ?? "");
  return sheet.rows
    .map((row) => ({
      full_name: at(row, "full_name"),
      table: at(row, "table"),
      menu: at(row, "menu"),
      allergies: at(row, "allergies"),
      notes: at(row, "notes"),
    }))
    .filter((g) => g.full_name.trim());
}

/** Upload a full guest list, check it in an editable preview and add it to the seating in one go. */
export function ImportGuestsDialog({
  weddingId,
  menus,
  allergens,
  open,
  onOpenChange,
  onDone,
}: {
  weddingId: string;
  menus: Tables<"wedding_menus">[];
  allergens: Tables<"allergens">[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const readImage = useServerFn(readGuestListImage);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [rows, setRows] = useState<GuestDraft[] | null>(null);
  const [fileName, setFileName] = useState("");
  const menuNames = menus.map((m) => m.name);
  const clean = (list: GuestDraft[]) =>
    list.map((g) => ({
      ...g,
      full_name: g.full_name.trim(),
      table: normalizeTableName(g.table),
      menu: matchMenuName(g.menu, menuNames),
    }));

  // Only the last file chosen counts: a slower, earlier read must never bring its preview back.
  const readId = useRef(0);

  function reset() {
    readId.current += 1;
    read.reset();
    setSheet(null);
    setMapping(null);
    setRows(null);
    setFileName("");
  }

  const read = useMutation({
    mutationFn: async (file: File) => {
      const kind = guestFileKind(file);
      // A new file replaces the previous one and its preview before anything is read.
      reset();
      const id = readId.current;
      if (!kind) throw new Error("formato");
      setFileName(file.name);
      if (kind === "image") {
        if (isDemo()) throw new Error("demo");
        const result = await readImage({ data: { image: await imageToDataUrl(file) } });
        if (result.error) throw new Error("imagen");
        return { id, parsed: { kind: "list" as const, guests: cleanGuestDrafts(result.guests) } };
      }
      return { id, parsed: await readGuestFile(file) };
    },
    onSuccess: ({ id, parsed }) => {
      if (id !== readId.current) return;
      if (parsed.kind === "list") {
        if (parsed.guests.length === 0)
          toast.error(tr("No hemos encontrado invitados en el archivo."));
        else setRows(clean(parsed.guests));
        return;
      }
      if (parsed.rows.length === 0) {
        toast.error(tr("El archivo está vacío."));
        return;
      }
      const guess = parsed.mapping;
      const m = Object.fromEntries(
        GUEST_FIELDS.map((f) => [
          f.value,
          guess[f.value] != null ? String(guess[f.value]) : "none",
        ]),
      ) as Mapping;
      setSheet({ headers: parsed.headers, rows: parsed.rows });
      setMapping(m);
      setRows(clean(applyMapping(parsed, m)));
    },
    onError: (e) =>
      toast.error(
        e.message === "demo"
          ? tr("En modo demo no se leen fotos ni PDF: prueba con un Excel o un CSV.")
          : e.message === "formato"
          ? tr("Formato no admitido. Sube un Excel, CSV, Word (.docx) o una foto.")
          : e.message === "imagen"
            ? tr("No se ha podido leer la foto. Prueba con una imagen más nítida.")
            : tr("No se ha podido leer el archivo."),
      ),
  });

  const confirm = useMutation({
    mutationFn: async (list: GuestDraft[]) => {
      const payload = list
        .filter((g) => g.full_name.trim())
        .map((g) => {
          const split = splitAllergies(
            g.allergies,
            allergens.map((a) => a.name),
          );
          return {
            full_name: g.full_name.trim(),
            table: g.table.trim(),
            menu: g.menu.trim(),
            allergen_ids: allergens.filter((a) => split.names.includes(a.name)).map((a) => a.id),
            allergies: split.other,
            notes: g.notes.trim(),
          };
        });
      const { data, error } = await supabase.rpc("import_guests", {
        _wedding_id: weddingId,
        _rows: payload,
      });
      if (error) throw new Error(error.message);
      return data;
    },
    onSuccess: (count) => {
      toast.success(tr("{0} invitados importados.", { 0: count }));
      reset();
      onOpenChange(false);
      onDone();
    },
    onError: () => toast.error(tr("No se ha podido importar la lista.")),
  });

  async function template() {
    try {
      downloadBlob(await buildSheetBlob(GUEST_TEMPLATE_ROWS, "xlsx"), "plantilla-invitados.xlsx");
    } catch {
      toast.error(tr("No se ha podido generar la plantilla."));
    }
  }

  const setCell = (i: number, field: GuestField, value: string) =>
    setRows((prev) =>
      prev ? prev.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)) : prev,
    );
  const columnOptions = sheet
    ? [
        { value: "none", label: tr("No importar") },
        ...sheet.headers.map((h, i) => ({ value: String(i), label: h || `Columna ${i + 1}` })),
      ]
    : [];
  const needsName = mapping?.full_name === "none";
  const valid = rows?.filter((r) => r.full_name.trim()).length ?? 0;
  const newMenus = [
    ...new Set((rows ?? []).map((r) => r.menu).filter((m) => m && !menuNames.includes(m))),
  ];
  const fileHas = {
    tables: (rows ?? []).some((r) => r.table.trim()),
    menus: (rows ?? []).some((r) => r.menu.trim()),
  };
  const doubts = (rows ?? []).filter((r) => guestRowDoubt(r, fileHas)).length;
  const menuOptions = [
    { value: "none", label: tr("Por defecto") },
    ...[...menuNames, ...newMenus].map((m) => ({ value: m, label: m })),
  ];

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
          <DialogTitle className="font-display text-2xl">
            {tr("Importar lista de invitados")}
          </DialogTitle>
          <DialogDescription>
            {rows
              ? tr("{0} · revisad la lista antes de confirmar. Podéis corregir cualquier dato.", {
                  0: fileName,
                })
              : tr(
                  "Subid un Excel o CSV, un Word (.docx) o una foto de la lista. Antes de guardar veréis una vista previa.",
                )}
          </DialogDescription>
        </DialogHeader>

        {!rows ? (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-6">
              {read.isPending ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> {tr("Leyendo")} {fileName}…
                </p>
              ) : (
                <FileButton
                  label={tr("Elegir archivo")}
                  variant="gold"
                  accept={ACCEPT}
                  onFiles={(f) => f[0] && read.mutate(f[0])}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
              <p>{tr("¿Empezáis de cero? Rellenad nuestra plantilla y subidla.")}</p>
              <Button variant="outline" onClick={() => void template()}>
                <Download /> {tr("Descargar plantilla")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            {sheet && mapping && (
              <div className="rounded-xl border bg-secondary/50 p-3">
                <p className="mb-2 text-sm">
                  {needsName
                    ? tr("No hemos reconocido las columnas. Indicad cuál corresponde a cada dato:")
                    : tr("Columnas del archivo usadas para cada dato:")}
                </p>
                <div className="grid gap-2 sm:grid-cols-5">
                  {GUEST_FIELDS.map((f) => (
                    <label
                      key={f.value}
                      className="grid min-w-0 gap-1 text-xs text-muted-foreground"
                    >
                      {f.label}
                      <SimpleSelect
                        label={tr("Columna para {0}", { 0: f.label })}
                        className="w-full min-w-0 [&>span]:truncate"
                        value={mapping[f.value]}
                        options={columnOptions}
                        onChange={(v) => {
                          const next = { ...mapping, [f.value]: v };
                          setMapping(next);
                          setRows(clean(applyMapping(sheet, next)));
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
            {doubts > 0 && (
              <p
                className="rounded-lg bg-warning-soft px-3 py-2 text-sm"
                data-testid="import-doubts"
              >
                {doubts === 1
                  ? tr("Hay 1 fila en amarillo")
                  : tr("Hay {0} filas en amarillo", { 0: doubts })}
                {tr(
                  ": le falta la mesa o el menú, o el nombre no se ha leído bien. Revisadlas antes de importar.",
                )}
              </p>
            )}
            <div className="max-h-[45vh] overflow-auto rounded-xl border">
              <table className="w-full min-w-[46rem] text-sm" data-testid="import-preview">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b text-left text-xs tracking-wider text-muted-foreground uppercase">
                    <th className="px-2 py-2 font-normal">{tr("Nombre completo")}</th>
                    <th className="w-32 px-2 py-2 font-normal">{tr("Mesa")}</th>
                    <th className="w-40 px-2 py-2 font-normal">{tr("Menú")}</th>
                    <th className="w-40 px-2 py-2 font-normal">{tr("Alergias")}</th>
                    <th className="w-40 px-2 py-2 font-normal">{tr("Notas")}</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr
                      key={i}
                      data-doubt={guestRowDoubt(r, fileHas)}
                      className={cn(
                        "border-b border-border/60 last:border-0",
                        guestRowDoubt(r, fileHas) && "bg-warning-soft",
                      )}
                    >
                      <td className="p-1">
                        <Input
                          aria-label={tr("Nombre, fila {0}", { 0: i + 1 })}
                          className="h-8"
                          value={r.full_name}
                          onChange={(e) => setCell(i, "full_name", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label={tr("Mesa, fila {0}", { 0: i + 1 })}
                          className="h-8"
                          placeholder={tr("Sin mesa")}
                          value={r.table}
                          onChange={(e) => setCell(i, "table", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <SimpleSelect
                          label={tr("Menú, fila {0}", { 0: i + 1 })}
                          className="h-8"
                          value={r.menu || "none"}
                          options={menuOptions}
                          onChange={(v) => setCell(i, "menu", v === "none" ? "" : v)}
                        />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label={tr("Alergias, fila {0}", { 0: i + 1 })}
                          className="h-8"
                          value={r.allergies}
                          onChange={(e) => setCell(i, "allergies", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <Input
                          aria-label={tr("Notas, fila {0}", { 0: i + 1 })}
                          className="h-8"
                          value={r.notes}
                          onChange={(e) => setCell(i, "notes", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={tr("Quitar fila {0}", { 0: i + 1 })}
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
            <p className="text-sm text-muted-foreground">
              {tr("Las mesas que no existan se crearán solas")}
              {newMenus.length > 0
                ? tr(", igual que los menús nuevos ({0})", { 0: newMenus.join(", ") })
                : ""}
              {tr(". Los invitados se añaden a los que ya hay.")}
            </p>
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
              accept={ACCEPT}
              disabled={confirm.isPending}
              onFiles={(f) => f[0] && read.mutate(f[0])}
            />
            <Button
              variant="gold"
              disabled={valid === 0 || confirm.isPending}
              onClick={() => confirm.mutate(rows)}
            >
              {tr("Importar")} {valid} {tr("invitados")}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
