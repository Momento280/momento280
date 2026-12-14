import { Link } from "@tanstack/react-router";
import { CalendarHeart, Users } from "lucide-react";
import type { Wedding } from "@/lib/queries";
import { daysUntil, formatShortDate, type Margin } from "@/lib/rules";
import { MediaImage } from "@/components/bits";
import { MarginPill } from "@/components/wedding/margin-pill";
import { tr } from "@/lib/i18n";

export function WeddingCard({
  wedding,
  plannerName,
  margin,
}: {
  wedding: Wedding;
  plannerName?: string | undefined;
  /** Team only: the wedding's margin, or null when no costs are recorded. Leave out to hide it. */
  margin?: Margin | null | undefined;
}) {
  const left = daysUntil(wedding.wedding_date);
  return (
    <Link
      to="/bodas/$bodaId"
      params={{ bodaId: wedding.id }}
      draggable={false}
      className="block overflow-hidden rounded-lg border bg-card shadow-soft transition-colors hover:border-gold"
    >
      {wedding.couple_photo_path && (
        <MediaImage
          path={wedding.couple_photo_path}
          alt={tr("Foto de {0}", { 0: wedding.name })}
          className="pointer-events-none h-24 w-full"
        />
      )}
      <div className="p-3">
        <p className="truncate font-display text-xl">{wedding.name}</p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarHeart className="size-3.5 shrink-0" /> {formatShortDate(wedding.wedding_date)}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Users className="size-3.5 shrink-0" /> {wedding.guests ?? "—"} {tr("invitados")}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {plannerName ? `${plannerName} · ` : ""}
          {left >= 0 ? tr("Faltan {0} días", { 0: left }) : tr("Celebrada")}
        </p>
        {margin !== undefined && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
            {tr("Margen")} <MarginPill margin={margin} />
          </p>
        )}
      </div>
    </Link>
  );
}
