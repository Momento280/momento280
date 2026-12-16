import { Download, MapPin } from "lucide-react";
import { toast } from "sonner";
import { briefingPieces, readBriefing } from "@/lib/briefing";
import { BRIEFING_STYLES, labelOf } from "@/lib/labels";
import { downloadMedia, mediaFileName } from "@/lib/media";
import type { Wedding } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/i18n";

/** The planner's briefing of a wedding: venue, style, the pieces she needs and her attachments. Team and planner. */
export function BriefingCard({ wedding }: { wedding: Wedding }) {
  const briefing = readBriefing(wedding.briefing);
  if (!briefing && !wedding.venue && !wedding.planner_notes) return null;
  const pieces = briefing ? briefingPieces(briefing) : [];
  return (
    <section className="rounded-xl border bg-card p-5 shadow-soft" data-testid="briefing">
      <h2 className="mb-4 text-2xl">{tr("Briefing")}</h2>
      <dl className="grid gap-3 text-sm">
        {wedding.venue && (
          <Row label={tr("Finca / espacio")}>
            <span className="flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0 text-gold-deep" /> {wedding.venue}
            </span>
          </Row>
        )}
        {briefing?.style && (
          <Row label={tr("Estilo")}>{labelOf(BRIEFING_STYLES, briefing.style)}</Row>
        )}
        {briefing?.palette && <Row label={tr("Paleta de colores")}>{briefing.palette}</Row>}
        {briefing?.style_notes && (
          <Row label={tr("Notas de estilo")}>
            <span className="whitespace-pre-line">{briefing.style_notes}</span>
          </Row>
        )}
        {pieces.length > 0 && (
          <Row label={tr("Piezas que necesita")}>
            <ul className="grid gap-1.5">
              {pieces.map((p) => (
                <li key={p.name}>
                  <span className="font-medium">{p.name}</span>
                  {p.detail && <span className="text-muted-foreground"> · {p.detail}</span>}
                </li>
              ))}
            </ul>
          </Row>
        )}
        {wedding.planner_notes && (
          <Row label={tr("Notas o peticiones adicionales")}>
            <span className="whitespace-pre-line" data-testid="planner-notes">
              {wedding.planner_notes}
            </span>
          </Row>
        )}
        {briefing && briefing.files.length > 0 && (
          <Row label={tr("Archivos adjuntos")}>
            <ul className="grid gap-1">
              {briefing.files.map((path) => {
                const name = mediaFileName(path);
                return (
                  <li key={path}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-auto max-w-full justify-start px-2 py-1"
                      onClick={() =>
                        downloadMedia(path, name).catch(() =>
                          toast.error(tr("No se ha podido descargar el archivo.")),
                        )
                      }
                    >
                      <Download /> <span className="truncate">{name}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Row>
        )}
      </dl>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-xs uppercase tracking-wider text-muted-foreground sm:pt-0.5">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
