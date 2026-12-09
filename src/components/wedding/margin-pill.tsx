import { formatPct, marginTone, type Margin } from "@/lib/rules";
import { Pill } from "@/components/bits";

/** Margin % with its colour; "—" when there are no costs to compare against. */
export function MarginPill({ margin, className }: { margin: Margin | null; className?: string }) {
  if (!margin) return <span className={className}>—</span>;
  return (
    <Pill tone={marginTone(margin.pct)} {...(className ? { className } : {})}>
      {formatPct(margin.pct)}
    </Pill>
  );
}
