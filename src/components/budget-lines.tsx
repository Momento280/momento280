import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { formatEUR, lineQuantity, lineTotal } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { Pill } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";

export type BudgetLineRow = {
  id: string;
  name: string;
  description: string | null;
  quantity: number;
  unit_price: number;
  rejected?: boolean;
};
export type BudgetLinePatch = {
  name?: string;
  description?: string | null;
  quantity?: number;
  unit_price?: number;
};

type Props = {
  items: BudgetLineRow[];
  /** The team edits, removes and drags lines. */
  editable: boolean;
  onUpdate?: (id: string, patch: BudgetLinePatch) => void;
  onRemove?: (id: string) => void;
  onReorder?: (ids: string[]) => void;
  /** Planner and couple strike lines out or bring them back. */
  onStrike?: (id: string, rejected: boolean) => void;
  /** The planner changes how many units of a line she wants, nothing else. */
  onQuantity?: (id: string, quantity: number) => void;
};

/** Budget lines in their saved order: draggable for the team, strikeable for planner and couple. */
export function BudgetLines({
  items,
  editable,
  onUpdate,
  onRemove,
  onReorder,
  onStrike,
  onQuantity,
}: Props) {
  // The order shown right after a drop, until the saved order comes back.
  const [dropped, setDropped] = useState<string[] | null>(null);
  useEffect(() => setDropped(null), [items]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const byId = new Map(items.map((i) => [i.id, i]));
  const ordered = dropped ? dropped.flatMap((id) => byId.get(id) ?? []) : items;

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = ordered.map((i) => i.id);
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    setDropped(next);
    onReorder?.(next);
  }

  if (!editable) {
    return (
      <ul className="grid gap-2">
        {ordered.map((i) => (
          <li
            key={i.id}
            data-testid="budget-line"
            data-rejected={i.rejected ? "true" : "false"}
            className={cn(
              "grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_5rem_7rem_7rem_auto] sm:items-center",
              i.rejected && "bg-muted/50 text-muted-foreground",
            )}
          >
            <div className="min-w-0">
              <p className={cn("font-medium", i.rejected && "line-through")}>{i.name}</p>
              {i.description && (
                <p className={cn("text-sm text-muted-foreground", i.rejected && "line-through")}>
                  {i.description}
                </p>
              )}
              {i.rejected && <Pill className="mt-1.5">{tr("Descartada · no suma")}</Pill>}
            </div>
            {onQuantity ? (
              <Input
                key={i.quantity}
                aria-label={tr("Cantidad de {0}", { 0: i.name })}
                type="number"
                min={1}
                step={1}
                defaultValue={i.quantity}
                onBlur={(e) => {
                  const quantity = lineQuantity(e.target.value);
                  if (quantity === null) e.target.value = String(i.quantity);
                  else if (quantity !== i.quantity) onQuantity(i.id, quantity);
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">× {i.quantity}</p>
            )}
            <p className="text-sm text-muted-foreground">{formatEUR(i.unit_price)}</p>
            <p className={cn("font-medium sm:text-right", i.rejected && "line-through")}>
              {formatEUR(lineTotal(i))}
            </p>
            {onStrike && (
              <Button
                variant="outline"
                size="sm"
                aria-pressed={i.rejected ?? false}
                aria-label={
                  i.rejected
                    ? tr("Recuperar {0}", { 0: i.name })
                    : tr("Descartar {0}", { 0: i.name })
                }
                onClick={() => onStrike(i.id, !i.rejected)}
              >
                {i.rejected ? <RotateCcw /> : <X />}{" "}
                {i.rejected ? tr("Recuperar") : tr("Descartar")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <DndContext
      id="budget-lines"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ordered.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className="grid gap-2">
          {ordered.map((i) => (
            <SortableLine
              key={i.id}
              item={i}
              canDrag={Boolean(onReorder) && ordered.length > 1}
              onUpdate={onUpdate}
              onRemove={onRemove}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableLine({
  item: i,
  canDrag,
  onUpdate,
  onRemove,
}: {
  item: BudgetLineRow;
  canDrag: boolean;
  onUpdate: Props["onUpdate"];
  onRemove: Props["onRemove"];
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: i.id });
  const struck = i.rejected ? "text-muted-foreground line-through" : "";
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-testid="budget-line"
      data-rejected={i.rejected ? "true" : "false"}
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[auto_minmax(0,1fr)_5rem_7rem_7rem_auto] sm:items-center",
        i.rejected && "bg-muted/50",
        isDragging && "relative z-10 border-gold shadow-soft",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={!canDrag}
        aria-label={tr("Mover {0}", { 0: i.name })}
        className="flex size-8 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-secondary active:cursor-grabbing disabled:cursor-default disabled:opacity-30"
      >
        <GripVertical className="size-4" />
      </button>
      <div className="grid min-w-0 gap-1.5">
        <Input
          aria-label={tr("Concepto")}
          className={struck}
          defaultValue={i.name}
          onBlur={(e) =>
            e.target.value.trim() &&
            e.target.value !== i.name &&
            onUpdate?.(i.id, { name: e.target.value.trim() })
          }
        />
        <Input
          aria-label={tr("Descripción")}
          className="h-8 text-sm text-muted-foreground"
          placeholder={tr("Descripción")}
          defaultValue={i.description ?? ""}
          onBlur={(e) =>
            e.target.value !== (i.description ?? "") &&
            onUpdate?.(i.id, { description: e.target.value || null })
          }
        />
        {i.rejected && (
          <Pill className="justify-self-start">{tr("Descartada por el cliente · no suma")}</Pill>
        )}
      </div>
      <div className="col-span-2 grid grid-cols-[5rem_7rem_minmax(0,1fr)_auto] items-center gap-3 sm:contents">
        <Input
          aria-label={tr("Cantidad")}
          type="number"
          min={1}
          defaultValue={i.quantity}
          onBlur={(e) =>
            Number(e.target.value) !== i.quantity &&
            onUpdate?.(i.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
          }
        />
        <Input
          aria-label={tr("Precio unitario")}
          type="number"
          min={0}
          step="0.01"
          defaultValue={i.unit_price}
          onBlur={(e) =>
            Number(e.target.value) !== i.unit_price &&
            onUpdate?.(i.id, { unit_price: Math.max(0, Number(e.target.value) || 0) })
          }
        />
        <p className={cn("text-right font-medium", struck)}>{formatEUR(lineTotal(i))}</p>
        <Button
          variant="ghost"
          size="icon"
          aria-label={tr("Quitar {0}", { 0: i.name })}
          onClick={() => onRemove?.(i.id)}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}
