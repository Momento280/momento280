import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Download, FilePlus2, Send, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/db";
import { invoicesQuery, studioSettingsQuery, weddingBillingQuery } from "@/lib/queries";
import { INVOICE_STATUSES, labelOf } from "@/lib/labels";
import { downloadInvoicePdf } from "@/lib/invoice-pdf";
import { emailNotificationsSoon } from "@/lib/notify-emails";
import {
  INVOICE_DUE_DAYS,
  addDays,
  budgetTotal,
  canInvoice,
  formatDate,
  formatEUR,
  invoiceStatus,
  madridDate,
  vatBreakdown,
} from "@/lib/rules";
import { Field, Pill, SimpleSelect } from "@/components/bits";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";
import { isDemo } from "@/lib/demo/mode";

type Billing = { client_name: string; client_nif: string; client_address: string };
const EMPTY: Billing = { client_name: "", client_nif: "", client_address: "" };
const TONE = { borrador: "neutral", emitida: "gold", pagada: "green", vencida: "red" } as const;

/** Billing details and invoices of a wedding. The team generates and issues invoices; everyone sees issued ones. */
export function InvoicesSection({
  weddingId,
  weddingName,
  isAdmin,
  budgetStatus,
  budgetIva,
}: {
  weddingId: string;
  weddingName: string;
  isAdmin: boolean;
  budgetStatus: string | null;
  budgetIva: boolean;
}) {
  const qc = useQueryClient();
  const { data: invoices = [] } = useQuery(invoicesQuery(weddingId));
  const { data: billing } = useQuery(weddingBillingQuery(weddingId));
  const { data: studio } = useQuery(studioSettingsQuery);
  const [creating, setCreating] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [issuing, setIssuing] = useState<string | null>(null);
  const today = madridDate();
  const refresh = () => qc.invalidateQueries({ queryKey: ["weddings", weddingId, "invoices"] });

  const setStatus = useMutation({
    mutationFn: async (p: { id: string; status: string }) => {
      const { error } = await supabase.from("invoices").update({ status: p.status }).eq("id", p.id);
      if (error) throw new Error(error.message);
      return p.status;
    },
    onSuccess: (status) => {
      if (status === "emitida") {
        toast.success(tr("Factura emitida. Planner y novios ya pueden verla."));
        emailNotificationsSoon();
      }
      setIssuing(null);
      void refresh();
    },
    onError: () => toast.error(tr("No se ha podido cambiar la factura.")),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("invoices").delete().eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: () => toast.error(tr("No se ha podido eliminar el borrador.")),
  });
  const pdf = useMutation({
    mutationFn: async (inv: (typeof invoices)[number]) => {
      if (!studio) throw new Error("studio");
      await downloadInvoicePdf({
        number: inv.invoice_number,
        issuedAt: inv.issued_at,
        dueAt: inv.due_at,
        weddingName,
        client: { name: inv.client_name, nif: inv.client_nif, address: inv.client_address },
        studio,
        items: inv.items,
        withVat: inv.iva_included,
        notes: inv.notes,
      });
    },
    onError: () => toast.error(tr("No se ha podido generar el PDF.")),
  });

  const allowed = canInvoice(budgetStatus);
  const missingStudio = studio && (!studio.nif || !studio.address || !studio.iban);

  return (
    <section
      className="grid gap-4 rounded-xl border bg-card p-5 shadow-soft"
      aria-label={tr("Facturación")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl">{tr("Facturación")}</h3>
          <p className="text-sm text-muted-foreground">
            {isAdmin
              ? tr("Datos del cliente y facturas de esta boda.")
              : tr("Rellenad los datos que deben aparecer en la factura.")}
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap gap-2">
            {/* The studio's own details are off limits in the demo. */}
            {!isDemo() && (
              <Button variant="ghost" onClick={() => setStudioOpen(true)}>
                <Building2 /> {tr("Datos de Momento280")}
              </Button>
            )}
            <Button variant="gold" disabled={!allowed} onClick={() => setCreating(true)}>
              <FilePlus2 /> {tr("Generar factura")}
            </Button>
          </div>
        )}
      </div>
      {isAdmin && !allowed && (
        <p className="text-sm text-muted-foreground">
          {tr("Podrás generar la factura cuando el presupuesto esté aceptado.")}
        </p>
      )}
      {isAdmin && missingStudio && (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-sm">
          {tr("Faltan datos de Momento280 para las facturas (")}
          {[
            !studio.nif && tr("NIF"),
            !studio.address && tr("dirección"),
            !studio.iban && tr("IBAN"),
          ]
            .filter(Boolean)
            .join(", ")}
          {tr("). Rellénalos en «Datos de Momento280».")}
        </p>
      )}

      <BillingForm weddingId={weddingId} billing={billing ?? null} />

      {invoices.length > 0 && (
        <ul className="grid gap-2">
          {invoices.map((inv) => {
            const shown = invoiceStatus(inv.status, inv.due_at, today);
            const total = vatBreakdown(budgetTotal(inv.items), inv.iva_included).total;
            return (
              <li
                key={inv.id}
                data-testid="invoice"
                className="grid gap-3 rounded-lg border p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{inv.invoice_number ?? tr("Borrador")}</span>
                    <Pill tone={TONE[shown as keyof typeof TONE] ?? "neutral"}>
                      {labelOf(INVOICE_STATUSES, shown)}
                    </Pill>
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {inv.client_name} · {formatDate(inv.issued_at)}
                    {inv.due_at ? tr(" · vence {0}", { 0: formatDate(inv.due_at) }) : ""} ·{" "}
                    <span className="text-foreground">{formatEUR(total)}</span>
                    {inv.iva_included ? tr(" con IVA") : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && inv.status === "borrador" && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={tr("Eliminar borrador")}
                        onClick={() => remove.mutate(inv.id)}
                      >
                        <Trash2 />
                      </Button>
                      <Button variant="gold" size="sm" onClick={() => setIssuing(inv.id)}>
                        <Send /> {tr("Emitir factura")}
                      </Button>
                    </>
                  )}
                  {isAdmin && inv.status !== "borrador" && (
                    <SimpleSelect
                      label={tr("Estado de la factura")}
                      className="w-36"
                      value={inv.status}
                      onChange={(status) => setStatus.mutate({ id: inv.id, status })}
                      options={INVOICE_STATUSES.filter((o) => o.value !== "borrador")}
                    />
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pdf.isPending || !studio}
                    onClick={() => pdf.mutate(inv)}
                  >
                    <Download /> {tr("PDF")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {isAdmin && (
        <>
          <CreateInvoiceDialog
            open={creating}
            onOpenChange={setCreating}
            weddingId={weddingId}
            billing={billing ?? null}
            budgetIva={budgetIva}
            onDone={() => void refresh()}
          />
          <StudioDialog open={studioOpen} onOpenChange={setStudioOpen} />
          <AlertDialog open={issuing !== null} onOpenChange={(o) => !o && setIssuing(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="font-display text-2xl">
                  {tr("Emitir factura")}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {tr(
                    "Recibirá el siguiente número de factura y ya no podrá modificarse ni eliminarse. La planner y los novios podrán verla y descargarla.",
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{tr("Cancelar")}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => issuing && setStatus.mutate({ id: issuing, status: "emitida" })}
                >
                  {tr("Emitir")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </section>
  );
}

function BillingForm({ weddingId, billing }: { weddingId: string; billing: Billing | null }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<Billing>(billing ?? EMPTY);
  useEffect(() => setForm(billing ?? EMPTY), [billing]);
  const save = useMutation({
    mutationFn: async (b: Billing) => {
      const row = {
        wedding_id: weddingId,
        client_name: b.client_name.trim(),
        client_nif: b.client_nif.trim(),
        client_address: b.client_address.trim(),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase
        .from("wedding_billing")
        .upsert(row, { onConflict: "wedding_id" });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Datos de facturación guardados."));
      void qc.invalidateQueries({ queryKey: ["weddings", weddingId, "billing"] });
    },
    onError: () => toast.error(tr("No se han podido guardar los datos.")),
  });
  const saved = billing ?? EMPTY;
  const changed =
    form.client_name !== saved.client_name ||
    form.client_nif !== saved.client_nif ||
    form.client_address !== saved.client_address;
  return (
    <form
      className="grid gap-3 rounded-lg bg-secondary/40 p-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(form);
      }}
    >
      <p className="text-sm font-medium sm:col-span-2">{tr("Datos de facturación")}</p>
      <Field label={tr("Nombre completo o razón social")}>
        <Input
          aria-label={tr("Nombre completo o razón social")}
          value={form.client_name}
          onChange={(e) => setForm({ ...form, client_name: e.target.value })}
        />
      </Field>
      <Field label={tr("NIF / CIF")}>
        <Input
          aria-label={tr("NIF / CIF")}
          value={form.client_nif}
          onChange={(e) => setForm({ ...form, client_nif: e.target.value })}
        />
      </Field>
      <Field label={tr("Dirección")} className="sm:col-span-2">
        <Input
          aria-label={tr("Dirección de facturación")}
          value={form.client_address}
          onChange={(e) => setForm({ ...form, client_address: e.target.value })}
        />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" variant="outline" disabled={!changed || save.isPending}>
          {tr("Guardar datos de facturación")}
        </Button>
      </div>
    </form>
  );
}

function CreateInvoiceDialog({
  open,
  onOpenChange,
  weddingId,
  billing,
  budgetIva,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  weddingId: string;
  billing: Billing | null;
  budgetIva: boolean;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const today = madridDate();
  const fresh = () => ({
    ...(billing ?? EMPTY),
    issued: today,
    due: addDays(today, INVOICE_DUE_DAYS),
    iva: budgetIva,
    notes: "",
  });
  const [form, setForm] = useState(fresh);
  useEffect(() => {
    if (open) setForm(fresh());
  }, [open]);
  const create = useMutation({
    mutationFn: async () => {
      const client = {
        client_name: form.client_name.trim(),
        client_nif: form.client_nif.trim(),
        client_address: form.client_address.trim(),
      };
      const { error } = await supabase.rpc("create_invoice", {
        _wedding_id: weddingId,
        _client_name: client.client_name,
        _client_nif: client.client_nif,
        _client_address: client.client_address,
        _issued_at: form.issued,
        _due_at: form.due,
        _iva_included: form.iva,
        _notes: form.notes,
      });
      if (error) throw new Error(error.message);
      // Keep the wedding's billing details in step with what went on the invoice.
      await supabase
        .from("wedding_billing")
        .upsert(
          { wedding_id: weddingId, ...client, updated_at: new Date().toISOString() },
          { onConflict: "wedding_id" },
        );
    },
    onSuccess: () => {
      toast.success(tr("Borrador de factura creado. Revísalo y pulsa «Emitir factura»."));
      onOpenChange(false);
      void qc.invalidateQueries({ queryKey: ["weddings", weddingId, "billing"] });
      onDone();
    },
    onError: () => toast.error(tr("No se ha podido generar la factura.")),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("Generar factura")}</DialogTitle>
          <DialogDescription>
            {tr(
              "Se copian las líneas del presupuesto (sin las descartadas). Comprueba los datos de facturación del cliente.",
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tr("Nombre completo o razón social")} className="sm:col-span-2">
            <Input
              aria-label={tr("Cliente")}
              value={form.client_name}
              onChange={(e) => setForm({ ...form, client_name: e.target.value })}
            />
          </Field>
          <Field label={tr("NIF / CIF")}>
            <Input
              aria-label={tr("NIF del cliente")}
              value={form.client_nif}
              onChange={(e) => setForm({ ...form, client_nif: e.target.value })}
            />
          </Field>
          <Field label={tr("Dirección")}>
            <Input
              aria-label={tr("Dirección del cliente")}
              value={form.client_address}
              onChange={(e) => setForm({ ...form, client_address: e.target.value })}
            />
          </Field>
          <Field label={tr("Fecha de emisión")}>
            <Input
              aria-label={tr("Fecha de emisión")}
              type="date"
              value={form.issued}
              onChange={(e) => setForm({ ...form, issued: e.target.value })}
            />
          </Field>
          <Field label={tr("Vencimiento")}>
            <Input
              aria-label={tr("Vencimiento")}
              type="date"
              value={form.due}
              onChange={(e) => setForm({ ...form, due: e.target.value })}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Switch
              aria-label={tr("Factura con IVA (21%)")}
              checked={form.iva}
              onCheckedChange={(iva) => setForm({ ...form, iva })}
            />{" "}
            {tr("Factura con IVA (21%)")}
          </label>
          <Field label={tr("Notas (salen en la factura)")} className="sm:col-span-2">
            <Textarea
              aria-label={tr("Notas de la factura")}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="gold"
            disabled={!form.client_name.trim() || !form.issued || create.isPending}
            onClick={() => create.mutate()}
          >
            {tr("Crear borrador")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Studio = {
  legal_name: string;
  nif: string;
  address: string;
  email: string;
  phone: string;
  iban: string;
};

function StudioDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const { data } = useQuery(studioSettingsQuery);
  const [form, setForm] = useState<Studio | null>(null);
  useEffect(() => {
    if (open && data)
      setForm({
        legal_name: data.legal_name,
        nif: data.nif ?? "",
        address: data.address ?? "",
        email: data.email ?? "",
        phone: data.phone ?? "",
        iban: data.iban ?? "",
      });
  }, [open, data]);
  const save = useMutation({
    mutationFn: async (f: Studio) => {
      const clean = (s: string) => s.trim() || null;
      const { error } = await supabase
        .from("studio_settings")
        .update({
          legal_name: f.legal_name.trim() || "Momento280",
          nif: clean(f.nif),
          address: clean(f.address),
          email: clean(f.email),
          phone: clean(f.phone),
          iban: clean(f.iban.replace(/\s+/g, " ")),
          updated_at: new Date().toISOString(),
        })
        .eq("id", true);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Datos de Momento280 guardados."));
      onOpenChange(false);
      void qc.invalidateQueries({ queryKey: ["studio-settings"] });
    },
    onError: () => toast.error(tr("No se han podido guardar los datos.")),
  });
  const fields: { key: keyof Studio; label: string }[] = [
    { key: "legal_name", label: tr("Razón social") },
    { key: "nif", label: "NIF" },
    { key: "address", label: tr("Dirección") },
    { key: "email", label: tr("Email") },
    { key: "phone", label: tr("Teléfono") },
    { key: "iban", label: tr("IBAN (cuenta bancaria)") },
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{tr("Datos de Momento280")}</DialogTitle>
          <DialogDescription>
            {tr("Salen en todas las facturas como emisor y forma de pago.")}
          </DialogDescription>
        </DialogHeader>
        {form && (
          <div className="grid gap-3">
            {fields.map((f) => (
              <Field key={f.key} label={f.label}>
                <Input
                  aria-label={f.label}
                  value={form[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                />
              </Field>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button disabled={!form || save.isPending} onClick={() => form && save.mutate(form)}>
            {tr("Guardar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
