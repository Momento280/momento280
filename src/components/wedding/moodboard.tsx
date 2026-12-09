import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Wedding } from "@/lib/queries";
import { removeImages, uploadImage } from "@/lib/media";
import { FileButton, MediaImage } from "@/components/bits";

export function Moodboard({ wedding, canEdit }: { wedding: Wedding; canEdit: boolean }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["weddings"] });

  const add = useMutation({
    mutationFn: async (files: File[]) => {
      const paths = await Promise.all(files.map((f) => uploadImage(`weddings/${wedding.id}/moodboard`, f)));
      const { error } = await supabase.from("weddings").update({ moodboard: [...wedding.moodboard, ...paths] }).eq("id", wedding.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: () => toast.error("No se han podido subir las imágenes."),
  });
  const remove = useMutation({
    mutationFn: async (path: string) => {
      const { error } = await supabase.from("weddings").update({ moodboard: wedding.moodboard.filter((p) => p !== path) }).eq("id", wedding.id);
      if (error) throw new Error(error.message);
      await removeImages([path]);
    },
    onSuccess: refresh,
  });

  return (
    <div>
      {wedding.moodboard.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no hay imágenes en el moodboard.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {wedding.moodboard.map((p) => (
            <div key={p} className="relative">
              <MediaImage path={p} alt="Imagen del moodboard" className="aspect-[4/5] w-full rounded-lg" />
              {canEdit && (
                <button type="button" aria-label="Quitar imagen" onClick={() => remove.mutate(p)} className="absolute top-1.5 right-1.5 rounded-full bg-background/90 p-1 shadow-sm">
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {canEdit && (
        <div className="mt-4">
          <FileButton label="Añadir al moodboard" multiple disabled={add.isPending} onFiles={(f) => add.mutate(f)} />
        </div>
      )}
    </div>
  );
}
