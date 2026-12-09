import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Option } from "@/lib/labels";

/** Horizontal board; cards are dragged between columns with the mouse. */
export function Kanban<T>({
  columns,
  items,
  getId,
  getStatus,
  onMove,
  renderCard,
}: {
  columns: Option[];
  items: T[];
  getId: (item: T) => string;
  getStatus: (item: T) => string;
  onMove: (id: string, status: string) => void;
  renderCard: (item: T) => ReactNode;
}) {
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0">
      {columns.map((col) => {
        const list = items.filter((i) => getStatus(i) === col.value);
        return (
          <section
            key={col.value}
            aria-label={col.label}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(col.value);
            }}
            onDragLeave={() => setOver((o) => (o === col.value ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = e.dataTransfer.getData("text/plain");
              if (id) onMove(id, col.value);
            }}
            className={cn(
              "flex w-[82vw] max-w-72 shrink-0 snap-start flex-col rounded-xl border bg-secondary/50 p-2.5 transition-colors sm:w-64",
              over === col.value && "border-gold bg-gold-soft",
            )}
          >
            <header className="mb-2 flex items-center justify-between px-1.5 pt-1">
              <h2 className="font-sans text-xs font-medium uppercase tracking-wider text-muted-foreground">{col.label}</h2>
              <span className="text-xs text-muted-foreground">{list.length}</span>
            </header>
            <div className="flex min-h-24 flex-col gap-2">
              {list.map((item) => (
                <div
                  key={getId(item)}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", getId(item));
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  className="cursor-grab active:cursor-grabbing"
                >
                  {renderCard(item)}
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
