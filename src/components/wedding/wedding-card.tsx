import { Link } from "@tanstack/react-router";
import { CalendarHeart, Users } from "lucide-react";
import type { Wedding } from "@/lib/queries";
import { daysUntil, formatShortDate } from "@/lib/rules";

export function WeddingCard({ wedding, plannerName }: { wedding: Wedding; plannerName?: string | undefined }) {
  const left = daysUntil(wedding.wedding_date);
  return (
    <Link
      to="/bodas/$bodaId"
      params={{ bodaId: wedding.id }}
      draggable={false}
      className="block rounded-lg border bg-card p-3 shadow-soft transition-colors hover:border-gold"
    >
      <p className="truncate font-display text-xl">{wedding.name}</p>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
        <CalendarHeart className="size-3.5 shrink-0" /> {formatShortDate(wedding.wedding_date)}
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
        <Users className="size-3.5 shrink-0" /> {wedding.guests ?? "—"} invitados
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        {plannerName ? `${plannerName} · ` : ""}
        {left >= 0 ? `Faltan ${left} días` : "Celebrada"}
      </p>
    </Link>
  );
}
