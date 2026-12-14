import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileUp, Lock, Plus, Search, Settings2, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { seatingQuery, type Role } from "@/lib/queries";
import { buildSheetBlob, downloadBlob } from "@/lib/guest-files";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import {
  SEATING_LOCK_DAYS,
  allergenSummary,
  canEditSeating,
  formatDateTime,
  guestExportRows,
  menuSummary,
  plain,
  seatingLocked,
} from "@/lib/rules";
import { EmptyState, Field, Pill, SimpleSelect } from "@/components/bits";
import { ImportGuestsDialog } from "@/components/wedding/seating-import";
import { MenusDialog } from "@/components/wedding/seating-menus";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

type Guest = Tables<"guests">;
type Draft = {
  id: string | null;
  full_name: string;
  table_id: string;
  menu_id: string;
  allergen_ids: string[];
  allergies: string;
  notes: string;
};

export function SeatingSection({
  weddingId,
  weddingDate,
  weddingName,
  role,
  showHistory,
}: {
  weddingId: string;
  weddingDate: string;
  weddingName: string;
  role: Role;
  showHistory: boolean;
}) {
  const qc = useQueryClient();
  const { data } = useQuery(seatingQuery(weddingId));
  const [draft, setDraft] = useState<Draft | null>(null);
  const [view, setView] = useState<"mesas" | "az">("mesas");
  const [search, setSearch] = useState("");
  const [importing, setImporting] = useState(false);
  const [managing, setManaging] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | "all" | null>(null);
  const [alsoTables, setAlsoTables] = useState(false);
  const [exportMode, setExportMode] = useState<"mesas" | "alfabetico">("mesas");
  const [exportFormat, setExportFormat] = useState<"xlsx" | "csv">("xlsx");
  const canEdit = canEditSeating(role, weddingDate);
  const locked = seatingLocked(weddingDate);
  const refresh = () => {
    emailNotificationsSoon();
    return qc.invalidateQueries({ queryKey: ["weddings", weddingId, "seating"] });
  };
  const fail = () => toast.error(tr("No se ha podido guardar el cambio."));

  const addTable = useMutation({
    mutationFn: async (position: number) => {
      const { error } = await supabase
        .from("seating_tables")
        .insert({ wedding_id: weddingId, name: `Mesa ${position}`, position });
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: fail,
  });
  const renameTable = useMutation({
    mutationFn: async (p: { id: string; name: string }) => {
      const { error } = await supabase
        .from("seating_tables")
        .update({ name: p.name })
        .eq("id", p.id);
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
        menu_id: d.menu_id === "none" ? null : d.menu_id,
        allergen_ids: d.allergen_ids,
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

  const removeAll = useMutation({
    mutationFn: async () => {
      const { data: count, error } = await supabase.rpc("delete_all_guests", {
        _wedding_id: weddingId,
        _remove_tables: alsoTables,
      });
      if (error) throw new Error(error.message);
      return count;
    },
    onSuccess: (count) => {
      toast.success(tr("{0} invitados eliminados.", { 0: count }));
      void refresh();
    },
    onError: () => toast.error(tr("No se han podido eliminar los invitados.")),
  });

  if (!data) return <p className="text-sm text-muted-foreground">{tr("Cargando seating…")}</p>;
  const { tables, guests, changes, menus, allergens } = data;
  const menuName = (g: Guest) => menus.find((m) => m.id === g.menu_id)?.name ?? tr("Sin menú");
  const tableName = (g: Guest) => tables.find((t) => t.id === g.table_id)?.name ?? null;
  const allergyNames = (g: Guest) => [
    ...allergens.filter((a) => g.allergen_ids.includes(a.id)).map((a) => a.name),
    ...(g.allergies ? [g.allergies] : []),
  ];
  const defaultMenu = menus[0]?.id ?? null;
  const unseated = guests.filter((g) => !g.table_id);
  const byMenu = menuSummary(guests, menus);
  const byAllergen = allergenSummary(guests, allergens);
  const tableOptions = [
    { value: "none", label: tr("Sin mesa") },
    ...tables.map((t) => ({ value: t.id, label: t.name })),
  ];
  const menuOptions = menus.length
    ? menus.map((m) => ({ value: m.id, label: m.name }))
    : [{ value: "none", label: tr("Sin menú") }];
  const edit = (g: Guest) =>
    setDraft({
      id: g.id,
      full_name: g.full_name,
      table_id: g.table_id ?? "none",
      menu_id: g.menu_id ?? defaultMenu ?? "none",
      allergen_ids: g.allergen_ids,
      allergies: g.allergies ?? "",
      notes: g.notes ?? "",
    });
  const blank = (tableId: string): Draft => ({
    id: null,
    full_name: "",
    table_id: tableId,
    menu_id: defaultMenu ?? "none",
    allergen_ids: [],
    allergies: "",
    notes: "",
  });
  const sorted = [...guests]
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "es"))
    .filter((g) => plain(g.full_name).includes(plain(search)));

  async function exportList() {
    try {
      const rows = guestExportRows(
        guests.map((g) => ({
          full_name: g.full_name,
          table: tableName(g),
          menu: menuName(g),
          allergies: allergyNames(g).join(", "),
          notes: g.notes ?? "",
        })),
        exportMode,
        tables.map((t) => t.name),
      );
      const blob = await buildSheetBlob(rows, exportFormat);
      downloadBlob(
        blob,
        `invitados-${plain(weddingName).replace(/[^a-z0-9]+/g, "-")}.${exportFormat}`,
      );
    } catch {
      toast.error(tr("No se ha podido generar el archivo."));
    }
  }

  const pills = (g: Guest) => (
    <span className="flex shrink-0 flex-wrap justify-end gap-1">
      {g.menu_id !== defaultMenu && <Pill tone="gold">{menuName(g)}</Pill>}
      {allergyNames(g).map((a) => (
        <Pill key={a} tone="red">
          {a}
        </Pill>
      ))}
    </span>
  );
  const guestRow = (g: Guest) => {
    const inner = (
      <>
        <span className="min-w-0 truncate">{g.full_name}</span>
        {pills(g)}
      </>
    );
    const cls =
      "grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-1 py-1.5 text-left text-sm";
    return (
      <li
        key={g.id}
        className="border-b border-border/60 last:border-0"
        title={g.notes ?? undefined}
      >
        {canEdit ? (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
            <button
              type="button"
              className={`${cls} rounded hover:bg-accent`}
              onClick={() => edit(g)}
            >
              {inner}
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-destructive"
              aria-label={tr("Eliminar a {0}", { 0: g.full_name })}
              onClick={() => setRemoving({ id: g.id, name: g.full_name })}
            >
              <Trash2 />
            </Button>
          </div>
        ) : (
          <div className={cls}>{inner}</div>
        )}
      </li>
    );
  };

  return (
    <div className="grid gap-6">
      {locked && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-gold/50 bg-gold-soft p-4 text-sm text-gold-foreground"
        >
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>
            {role === "admin"
              ? tr(
                  "Quedan {0} días o menos para la boda: planner y novios ya no pueden cambiar el seating. El equipo sí.",
                  { 0: SEATING_LOCK_DAYS },
                )
              : tr(
                  "Los cambios en el seating están bloqueados a {0} días de la boda. Contacta con Momento280 para cualquier modificación.",
                  { 0: SEATING_LOCK_DAYS },
                )}
          </p>
        </div>
      )}

      <div className="grid gap-4 rounded-xl border bg-card p-4 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <span>
              <strong className="font-display text-2xl font-medium" data-testid="guest-count">
                {guests.length}
              </strong>{" "}
              {tr("invitados")}
            </span>
            <span>
              <strong className="font-display text-2xl font-medium">{tables.length}</strong>{" "}
              {tr("mesas")}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit && (
              <>
                <Button variant="outline" onClick={() => setImporting(true)}>
                  <FileUp /> {tr("Importar lista")}
                </Button>
                <Button variant="outline" onClick={() => addTable.mutate(tables.length + 1)}>
                  <Plus /> {tr("Añadir mesa")}
                </Button>
                <Button variant="gold" onClick={() => setDraft(blank(tables[0]?.id ?? "none"))}>
                  <UserPlus /> {tr("Añadir invitado")}
                </Button>
              </>
            )}
            {canEdit && guests.length > 0 && (
              <Button
                variant="destructive"
                onClick={() => {
                  setAlsoTables(false);
                  setRemoving("all");
                }}
              >
                <Trash2 /> {tr("Eliminar todos los invitados")}
              </Button>
            )}
            <Popover onOpenChange={(o) => o && void import("xlsx")}>
              <PopoverTrigger asChild>
                <Button variant="outline" disabled={guests.length === 0}>
                  <Download /> {tr("Exportar lista")}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="grid w-64 gap-3">
                <Field label={tr("Orden")}>
                  <SimpleSelect
                    label={tr("Orden de la lista")}
                    value={exportMode}
                    onChange={(v) => setExportMode(v === "alfabetico" ? "alfabetico" : "mesas")}
                    options={[
                      { value: "mesas", label: tr("Por mesas") },
                      { value: "alfabetico", label: tr("Alfabético") },
                    ]}
                  />
                </Field>
                <Field label={tr("Formato")}>
                  <SimpleSelect
                    label={tr("Formato del archivo")}
                    value={exportFormat}
                    onChange={(v) => setExportFormat(v === "csv" ? "csv" : "xlsx")}
                    options={[
                      { value: "xlsx", label: "Excel (.xlsx)" },
                      { value: "csv", label: "CSV" },
                    ]}
                  />
                </Field>
                <Button onClick={() => void exportList()}>
                  <Download /> {tr("Descargar")}
                </Button>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {guests.length > 0 && (
          <div className="grid gap-4 border-t pt-4 md:grid-cols-2" data-testid="seating-summary">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="eyebrow">{tr("Por menú")}</p>
                {canEdit && (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-xs text-gold-deep underline-offset-2 hover:underline"
                    onClick={() => setManaging(true)}
                  >
                    <Settings2 className="size-3" /> {tr("Menús y alérgenos")}
                  </button>
                )}
              </div>
              <table className="w-full text-sm">
                <tbody>
                  {byMenu.map((m) => (
                    <tr key={m.name} className="border-b border-border/60 last:border-0">
                      <td className="py-1.5">{m.name}</td>
                      <td className="py-1.5 text-right font-medium">{m.count}</td>
                      <td className="w-14 py-1.5 text-right text-muted-foreground">{m.pct} %</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <p className="eyebrow mb-2">{tr("Por alérgeno")}</p>
              {byAllergen.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {tr("Ningún invitado con alérgenos marcados.")}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {byAllergen.map((a) => (
                    <Pill key={a.name} tone="red">
                      {a.name}: {a.count}
                    </Pill>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
        {guests.length === 0 && canEdit && (
          <button
            type="button"
            className="inline-flex items-center gap-1 justify-self-start text-xs text-gold-deep underline-offset-2 hover:underline"
            onClick={() => setManaging(true)}
          >
            <Settings2 className="size-3" /> {tr("Menús y alérgenos")}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          role="tablist"
          aria-label={tr("Vista del listado")}
          className="inline-flex rounded-lg border bg-card p-1"
        >
          {(
            [
              ["mesas", tr("Por mesas")],
              ["az", tr("Orden alfabético")],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm transition-colors",
                view === v
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "az" && (
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label={tr("Buscar invitado")}
              placeholder={tr("Buscar por nombre…")}
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}
      </div>

      {tables.length === 0 && guests.length === 0 ? (
        <EmptyState
          title={tr("Seating sin empezar")}
          hint={
            canEdit
              ? tr("Importa vuestra lista o crea la primera mesa para empezar a sentar invitados.")
              : tr("Todavía no está disponible.")
          }
        />
      ) : view === "az" ? (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-soft">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="border-b text-left text-xs tracking-wider text-muted-foreground uppercase">
                <th className="px-4 py-2.5 font-normal">{tr("Nombre")}</th>
                <th className="px-4 py-2.5 font-normal">{tr("Mesa")}</th>
                <th className="px-4 py-2.5 font-normal">{tr("Menú")}</th>
                <th className="px-4 py-2.5 font-normal">{tr("Alergias")}</th>
                {canEdit && <th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {sorted.map((g) => (
                <tr
                  key={g.id}
                  className={cn(
                    "border-b border-border/60 last:border-0",
                    canEdit && "cursor-pointer hover:bg-accent",
                  )}
                  onClick={canEdit ? () => edit(g) : undefined}
                >
                  <td className="px-4 py-2 font-medium">{g.full_name}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {tableName(g) ?? tr("Sin mesa")}
                  </td>
                  <td className="px-4 py-2">{menuName(g)}</td>
                  <td className="px-4 py-2">{allergyNames(g).join(", ") || "—"}</td>
                  {canEdit && (
                    <td className="px-2 py-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        aria-label={tr("Eliminar a {0}", { 0: g.full_name })}
                        onClick={(e) => {
                          e.stopPropagation();
                          setRemoving({ id: g.id, name: g.full_name });
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    {tr("Ningún invitado coincide con la búsqueda.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tables.map((t) => {
            const list = guests.filter((g) => g.table_id === t.id);
            return (
              <section
                key={t.id}
                aria-label={t.name}
                className="rounded-xl border bg-card p-4 shadow-soft"
              >
                <header className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  {canEdit ? (
                    <Input
                      aria-label={tr("Nombre de la mesa")}
                      defaultValue={t.name}
                      className="h-8 border-transparent px-1 font-display text-xl shadow-none hover:border-input"
                      onBlur={(e) =>
                        e.target.value.trim() &&
                        e.target.value.trim() !== t.name &&
                        renameTable.mutate({ id: t.id, name: e.target.value.trim() })
                      }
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
                      <Plus /> {tr("Invitado")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={tr("Eliminar {0}", { 0: t.name })}
                      onClick={() => removeTable.mutate(t.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </section>
            );
          })}
          {unseated.length > 0 && (
            <section
              aria-label={tr("Sin mesa")}
              className="rounded-xl border border-dashed bg-card p-4"
            >
              <h3 className="mb-2 text-xl">{tr("Sin mesa")}</h3>
              <ul>{unseated.map(guestRow)}</ul>
            </section>
          )}
        </div>
      )}

      {showHistory && (
        <section className="rounded-xl border bg-card p-5 shadow-soft">
          <h3 className="mb-3 text-2xl">{tr("Historial de cambios")}</h3>
          {changes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tr("Sin cambios registrados.")}</p>
          ) : (
            <ul className="grid gap-2.5">
              {changes.map((c) => (
                <li key={c.id} className="text-sm">
                  <span className="font-medium">{c.user_name}</span>{" "}
                  <span className="text-foreground/80">
                    {c.description.charAt(0).toLowerCase() + c.description.slice(1)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {formatDateTime(c.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {draft?.id ? tr("Editar invitado") : tr("Añadir invitado")}
            </DialogTitle>
            <DialogDescription>
              {tr("Cada cambio queda registrado en el historial.")}
            </DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Nombre completo")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Nombre completo")}
                  value={draft.full_name}
                  onChange={(e) => setDraft({ ...draft, full_name: e.target.value })}
                />
              </Field>
              <Field label={tr("Mesa")}>
                <SimpleSelect
                  label={tr("Mesa")}
                  value={draft.table_id}
                  onChange={(table_id) => setDraft({ ...draft, table_id })}
                  options={tableOptions}
                />
              </Field>
              <Field label={tr("Menú")}>
                <SimpleSelect
                  label={tr("Menú")}
                  value={draft.menu_id}
                  onChange={(menu_id) => setDraft({ ...draft, menu_id })}
                  options={menuOptions}
                />
              </Field>
              <Field label={tr("Alérgenos")} className="sm:col-span-2">
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr("Alérgenos")}>
                  {allergens.map((a) => {
                    const on = draft.allergen_ids.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            allergen_ids: on
                              ? draft.allergen_ids.filter((x) => x !== a.id)
                              : [...draft.allergen_ids, a.id],
                          })
                        }
                        className={cn(
                          "rounded-full border px-3 py-1 text-sm transition-colors",
                          on
                            ? "border-destructive bg-destructive/10 text-destructive"
                            : "bg-card text-muted-foreground hover:border-foreground/40",
                        )}
                      >
                        {a.icon ? `${a.icon} ` : ""}
                        {a.name}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <Field label={tr("Otras alergias")} className="sm:col-span-2">
                <Input
                  aria-label={tr("Otras alergias")}
                  placeholder={tr("Si no está en la lista, escríbela aquí")}
                  value={draft.allergies}
                  onChange={(e) => setDraft({ ...draft, allergies: e.target.value })}
                />
              </Field>
              <Field label={tr("Notas")} className="sm:col-span-2">
                <Textarea
                  aria-label={tr("Notas")}
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                />
              </Field>
            </div>
          )}
          <DialogFooter className="gap-2">
            {draft?.id && (
              <Button variant="outline" onClick={() => draft.id && removeGuest.mutate(draft.id)}>
                <Trash2 /> {tr("Quitar invitado")}
              </Button>
            )}
            <Button
              disabled={!draft?.full_name.trim() || saveGuest.isPending}
              onClick={() => draft && saveGuest.mutate(draft)}
            >
              {tr("Guardar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl">
              {removing === "all" ? tr("Eliminar todos los invitados") : tr("Eliminar invitado")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {removing === "all"
                ? tr(
                    "¿Estás seguro de que quieres eliminar todos los invitados de esta boda ({0})? Esta acción no se puede deshacer.",
                    { 0: guests.length },
                  )
                : tr("¿Quieres eliminar a {0} de la lista de invitados?", {
                    0: removing?.name ?? "",
                  })}
            </AlertDialogDescription>
            {removing === "all" && tables.length > 0 && (
              <label className="flex items-center gap-2 pt-1 text-sm">
                <Checkbox checked={alsoTables} onCheckedChange={(c) => setAlsoTables(c === true)} />
                {tr("Eliminar también las")} {tables.length}{" "}
                {tr("mesas (si no, se conservan vacías)")}
              </label>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (removing === "all") removeAll.mutate();
                else if (removing) removeGuest.mutate(removing.id);
              }}
            >
              {removing === "all" ? tr("Eliminar todos") : tr("Eliminar")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {canEdit && (
        <>
          <ImportGuestsDialog
            weddingId={weddingId}
            menus={menus}
            allergens={allergens}
            open={importing}
            onOpenChange={setImporting}
            onDone={refresh}
          />
          <MenusDialog
            weddingId={weddingId}
            menus={menus}
            allergens={allergens}
            guests={guests}
            open={managing}
            onOpenChange={setManaging}
            onChanged={refresh}
          />
        </>
      )}
    </div>
  );
}
