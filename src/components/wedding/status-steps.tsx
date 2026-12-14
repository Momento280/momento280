import { Check } from "lucide-react";
import { CANCELLED_STATUS, WEDDING_STEPS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

export function StatusSteps({ status }: { status: string }) {
  const current = WEDDING_STEPS.findIndex((s) => s.value === status);
  if (status === CANCELLED_STATUS)
    return (
      <p className="rounded-lg bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
        {tr("Boda cancelada")}
      </p>
    );
  return (
    <ol className="grid gap-3 sm:grid-cols-3 sm:gap-x-2 sm:gap-y-5 lg:grid-cols-7">
      {WEDDING_STEPS.map((s, i) => (
        <li
          key={s.value}
          className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2"
          aria-current={i === current ? "step" : undefined}
        >
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs",
              i < current && "border-gold bg-gold text-gold-foreground",
              i === current && "border-primary bg-primary text-primary-foreground",
              i > current && "text-muted-foreground",
            )}
          >
            {i < current ? <Check className="size-3.5" /> : i + 1}
          </span>
          <span className={cn("text-sm", i === current ? "font-medium" : "text-muted-foreground")}>
            {s.label}
          </span>
          <span
            className={cn("hidden h-px w-full sm:block", i <= current ? "bg-gold" : "bg-border")}
          />
        </li>
      ))}
    </ol>
  );
}
