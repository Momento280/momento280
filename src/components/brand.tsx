import { cn } from "@/lib/utils";

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-display text-xl uppercase tracking-[0.2em]", className)}>
      Momento
      <span className="text-gold">280</span>
    </span>
  );
}
