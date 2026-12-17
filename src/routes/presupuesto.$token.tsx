import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarDays, Check, MapPin, MessageCircle, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/db";
import { emailBudgetAccepted } from "@/lib/prospect-public.functions";
import { isDemo } from "@/lib/demo/mode";
import { demoHasToken } from "@/lib/demo/client";
import { publicBudgetQuery, type PublicBudget, type PublicBudgetLine } from "@/lib/queries";
import { PRODUCT_CATEGORIES, labelEs } from "@/lib/labels";
import {
  budgetQuestionLink,
  budgetSections,
  DEFAULT_VAT_PERCENTAGE,
  budgetTotal,
  lineTotal,
  vatAt,
  vatPercentText,
} from "@/lib/rules";
import { Wordmark } from "@/components/brand";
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
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Public page for potential clients: no account, always in Spanish, so its texts skip the translation system.
export const Route = createFileRoute("/presupuesto/$token")({
  ssr: false,
  loader: async ({ context, params }) => {
    if (!UUID.test(params.token)) throw notFound();
    const data = await context.queryClient.ensureQueryData(publicBudgetQuery(params.token));
    if (!data) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Tu presupuesto · Momento280" },
      { name: "description", content: "Consulta y acepta tu presupuesto de Momento280." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Tu presupuesto · Momento280" },
      { property: "og:description", content: "Consulta y acepta tu presupuesto de Momento280." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PublicBudgetPage,
  errorComponent: () => (
    <Shell>
      <Message title="No se ha podido cargar" text="Vuelve a abrir el enlace dentro de un momento." />
    </Shell>
  ),
  notFoundComponent: () => (
    <Shell>
      <Message title="Página no encontrada" text="El enlace no es correcto o ha dejado de existir." />
    </Shell>
  ),
});

const eur = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);
const longDate = (iso: string) => format(parseISO(iso), "d 'de' MMMM 'de' yyyy", { locale: es });

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card px-4 py-6 text-center">
        <Wordmark className="text-2xl" />
        <div className="mx-auto mt-3 h-px w-12 bg-gold" />
      </header>
      <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">{children}</main>
    </div>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="py-16 text-center">
      <h1 className="text-3xl sm:text-4xl">{title}</h1>
      <p className="mt-3 text-muted-foreground">{text}</p>
    </div>
  );
}

function PublicBudgetPage() {
  const { token } = Route.useParams();
  const { data } = useSuspenseQuery(publicBudgetQuery(token));
  const open = !!data && !data.unavailable;

  useEffect(() => {
    if (!open) return;
    void supabase.rpc("mark_prospect_viewed", { p_token: token }).then(() => undefined);
  }, [open, token]);

  return (
    <Shell>
      {!data || data.unavailable ? (
        <Message
          title="Este presupuesto ya no está disponible"
          text="Si crees que es un error, escríbenos y lo revisamos contigo."
        />
      ) : (
        <Budget token={token} budget={data} />
      )}
    </Shell>
  );
}

type OpenBudget = Extract<PublicBudget, { unavailable: false }>;

function Budget({ token, budget }: { token: string; budget: OpenBudget }) {
  const qc = useQueryClient();
  const key = publicBudgetQuery(token).queryKey;
  const notifyTeam = useServerFn(emailBudgetAccepted);
  const [confirming, setConfirming] = useState(false);
  const [justAccepted, setJustAccepted] = useState(false);
  const accepted = budget.status === "aceptado";
  const vatPercentage = Number(budget.vat_percentage ?? DEFAULT_VAT_PERCENTAGE);
  const totals = vatAt(budgetTotal(budget.items), vatPercentage);
  const sections = budgetSections(budget.items);

  const strike = useMutation({
    mutationFn: async (p: { id: string; struck: boolean }) => {
      const { error } = await supabase.rpc("strike_prospect_item", {
        p_token: token,
        item_id: p.id,
        struck: p.struck,
      });
      if (error) throw new Error(error.message);
    },
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData(key);
      qc.setQueryData(key, (old: PublicBudget | null | undefined) => {
        if (!old || old.unavailable) return old;
        const items = old.items.map((i) => (i.id === p.id ? { ...i, rejected: p.struck } : i));
        return { ...old, items };
      });
      return { before };
    },
    onError: (_e, _p, ctx) => {
      qc.setQueryData(key, ctx?.before);
      toast.error("No se ha podido guardar el cambio. Inténtalo de nuevo.");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const accept = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("accept_prospect_budget", { p_token: token });
      if (error) throw new Error(error.message);
      // The team's notice already exists; its email is a courtesy that must not undo the acceptance.
      // An example budget of the demo has no team to email.
      if (isDemo() && demoHasToken(token)) return;
      await notifyTeam({ data: { token } }).catch(() => undefined);
    },
    onSuccess: () => {
      setJustAccepted(true);
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: () => toast.error("No se ha podido aceptar el presupuesto. Inténtalo de nuevo."),
  });

  return (
    <div className="grid gap-8">
      <section aria-label="Datos del evento" className="text-center">
        <p className="eyebrow mb-2">Presupuesto</p>
        <h1 className="text-4xl break-words sm:text-5xl">{budget.contact_name}</h1>
        {(budget.wedding_date || budget.venue) && (
          <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
            {budget.wedding_date && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-4 text-gold-deep" /> {longDate(budget.wedding_date)}
              </span>
            )}
            {budget.venue && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4 text-gold-deep" /> {budget.venue}
              </span>
            )}
          </div>
        )}
      </section>

      {accepted && (
        <section
          role="status"
          className="rounded-xl border bg-success-soft p-6 text-center shadow-soft"
        >
          <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-success text-background">
            <Check className="size-6" />
          </span>
          <h2 className="text-2xl">
            Presupuesto aceptado
            {budget.accepted_at ? ` el ${longDate(budget.accepted_at.slice(0, 10))}` : ""}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {justAccepted
              ? "¡Gracias! Hemos recibido tu confirmación. Nos pondremos en contacto contigo para los siguientes pasos."
              : "Ya tenemos tu confirmación. Si necesitas cambiar algo, escríbenos."}
          </p>
        </section>
      )}

      {budget.items.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-muted-foreground">
          Estamos preparando tu presupuesto. Vuelve a abrir este enlace en unos días.
        </p>
      ) : (
        <>
          {!accepted && (
            <p className="text-center text-sm text-muted-foreground">
              Puedes quitar lo que no necesites: el total se actualiza al momento.
            </p>
          )}
          <div className="grid gap-6">
            {sections.map((s) => (
              <section key={s.category} aria-label={labelEs(PRODUCT_CATEGORIES, s.category)}>
                <div className="mb-2 flex items-baseline justify-between gap-3 border-b border-gold/50 pb-1.5">
                  <h2 className="text-2xl">{labelEs(PRODUCT_CATEGORIES, s.category)}</h2>
                  <span className="text-sm text-muted-foreground">{eur(s.subtotal)}</span>
                </div>
                <ul className="grid gap-2">
                  {s.items.map((i) => (
                    <Line
                      key={i.id}
                      line={i}
                      {...(accepted
                        ? {}
                        : { onToggle: () => strike.mutate({ id: i.id, struck: !i.rejected }) })}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <section
            aria-label="Totales"
            className="grid gap-2 rounded-xl border bg-card p-5 shadow-soft"
          >
            <Total label="Subtotal" value={eur(totals.subtotal)} testId="subtotal" />
            <Total label={`IVA (${vatPercentText(vatPercentage)}%)`} value={eur(totals.vat)} testId="iva" />
            <div className="mt-1 flex items-baseline justify-between gap-3 border-t pt-3">
              <span className="text-lg font-medium">Total</span>
              <span className="font-display text-4xl" data-testid="total">
                {eur(totals.total)}
              </span>
            </div>
          </section>
        </>
      )}

      <div className="grid gap-3">
        {!accepted && budget.items.length > 0 && (
          <Button
            variant="gold"
            className="h-14 text-base"
            disabled={totals.subtotal <= 0 || accept.isPending}
            onClick={() => setConfirming(true)}
          >
            <Check /> Aceptar presupuesto
          </Button>
        )}
        <Button asChild variant="outline" className="h-12">
          <a href={budgetQuestionLink(budget.contact_name)} target="_blank" rel="noreferrer">
            <MessageCircle /> Tengo dudas
          </a>
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Aceptar el presupuesto?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirmas el presupuesto por {eur(totals.total)} (IVA incluido). Después ya no podrás
              quitar ni recuperar líneas desde aquí.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction onClick={() => accept.mutate()}>Sí, aceptar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Total({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span data-testid={testId}>{value}</span>
    </div>
  );
}

function Line({ line, onToggle }: { line: PublicBudgetLine; onToggle?: () => void }) {
  const struck = line.rejected;
  return (
    <li
      data-testid="budget-line"
      data-rejected={struck ? "true" : "false"}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 rounded-lg border bg-card p-3.5",
        struck && "bg-muted/50 text-muted-foreground",
      )}
    >
      <div className="min-w-0">
        <p className={cn("font-medium break-words", struck && "line-through")}>{line.name}</p>
        {line.description && (
          <p className={cn("text-sm text-muted-foreground", struck && "line-through")}>
            {line.description}
          </p>
        )}
        <p className={cn("mt-1 text-sm text-muted-foreground", struck && "line-through")}>
          {line.quantity} × {eur(line.unit_price)}
        </p>
      </div>
      <p className={cn("shrink-0 text-right font-medium", struck && "line-through")}>
        {eur(lineTotal(line))}
      </p>
      {onToggle && (
        <Button
          variant={struck ? "outline" : "ghost"}
          size="sm"
          aria-pressed={struck}
          aria-label={`${struck ? "Recuperar" : "Quitar"} ${line.name}`}
          className="col-span-2 justify-self-end"
          onClick={onToggle}
        >
          {struck ? <RotateCcw /> : <X />} {struck ? "Recuperar" : "Quitar"}
        </Button>
      )}
    </li>
  );
}
