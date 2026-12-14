import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { templatesQuery } from "@/lib/queries";
import { renderTemplate } from "@/lib/rules";
import { Field, PageHeader, Pill } from "@/components/bits";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { tr } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/_admin/plantillas")({
  loader: ({ context }) => context.queryClient.ensureQueryData(templatesQuery),
  head: () => ({
    meta: [
      { title: tr("Plantillas de email · Momento280") },
      { name: "description", content: tr("Textos de los emails de seguimiento.") },
    ],
  }),
  component: TemplatesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function TemplatesPage() {
  const { data: templates } = useSuspenseQuery(templatesQuery);
  return (
    <div>
      <PageHeader eyebrow={tr("Seguimiento")} title={tr("Plantillas de email")} />
      <p className="mb-6 max-w-2xl text-muted-foreground">
        {tr(
          "Estos textos se usan en los emails de seguimiento a los leads. Puedes usar las variables",
        )}{" "}
        <Pill tone="gold">{"[nombre]"}</Pill> {tr("y")} <Pill tone="gold">{"[fecha_boda]"}</Pill>.
      </p>
      <div className="grid gap-6">
        {templates.map((t) => (
          <TemplateEditor key={t.id} template={t} />
        ))}
      </div>
    </div>
  );
}

function TemplateEditor({ template }: { template: Tables<"email_templates"> }) {
  const qc = useQueryClient();
  const [subject, setSubject] = useState(template.subject);
  const [body, setBody] = useState(template.body);
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("email_templates")
        .update({ subject: subject.trim(), body, updated_at: new Date().toISOString() })
        .eq("id", template.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(tr("Plantilla guardada."));
      void qc.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: () => toast.error(tr("No se ha podido guardar la plantilla.")),
  });
  const sample = { nombre: "Elena", fecha_boda: "2027-05-08" };
  const dirty = subject !== template.subject || body !== template.body;

  return (
    <section
      aria-label={template.name}
      className="grid gap-5 rounded-xl border bg-card p-5 shadow-soft lg:grid-cols-2"
    >
      <div className="grid content-start gap-4">
        <h2 className="text-2xl">{template.name}</h2>
        <Field label={tr("Asunto")}>
          <Input
            aria-label={tr("Asunto de {0}", { 0: template.name })}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </Field>
        <Field label={tr("Cuerpo")}>
          <Textarea
            aria-label={tr("Cuerpo de {0}", { 0: template.name })}
            rows={9}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </Field>
        <div className="flex justify-end">
          <Button
            disabled={!dirty || !subject.trim() || !body.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {tr("Guardar plantilla")}
          </Button>
        </div>
      </div>
      <div className="rounded-lg bg-secondary/60 p-5">
        <p className="eyebrow mb-3">{tr("Vista previa")}</p>
        <p className="font-medium">{renderTemplate(subject, sample)}</p>
        <p className="mt-3 text-sm whitespace-pre-line text-foreground/80">
          {renderTemplate(body, sample)}
        </p>
      </div>
    </section>
  );
}
