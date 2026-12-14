import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Wedding } from "@/lib/queries";
import { removeImages, uploadImage } from "@/lib/media";
import { coupleInitials } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { MediaImage } from "@/components/bits";
import { tr } from "@/lib/i18n";

/** The couple's photo in a circle, or their initials on gold when the wedding has none. */
export function CouplePhoto({
  wedding,
  className,
}: {
  wedding: Pick<Wedding, "name" | "couple_photo_path">;
  className?: string | undefined;
}) {
  if (wedding.couple_photo_path) {
    return (
      <MediaImage
        path={wedding.couple_photo_path}
        alt={tr("Foto de {0}", { 0: wedding.name })}
        className={cn(
          "size-20 shrink-0 rounded-full ring-2 ring-gold ring-offset-2 ring-offset-background",
          className,
        )}
      />
    );
  }
  return (
    <div
      role="img"
      aria-label={tr("Iniciales de {0}", { 0: wedding.name })}
      className={cn(
        "flex size-20 shrink-0 items-center justify-center rounded-full bg-gold font-display text-3xl tracking-wide text-gold-foreground",
        className,
      )}
    >
      {coupleInitials(wedding.name)}
    </div>
  );
}

/** Uploads a new couple photo for the wedding and removes the one it replaces. */
export function useCouplePhotoUpload(wedding: Wedding) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const previous = wedding.couple_photo_path;
      const path = await uploadImage(`weddings/${wedding.id}/couple`, file);
      const { error } = await supabase.rpc("set_couple_photo", {
        _wedding_id: wedding.id,
        _path: path,
      });
      if (error) {
        await removeImages([path]);
        throw new Error(error.message);
      }
      if (previous) await removeImages([previous]);
    },
    onSuccess: () => {
      toast.success(tr("Foto de los novios guardada."));
      return qc.invalidateQueries({ queryKey: ["weddings"] });
    },
    onError: () => toast.error(tr("No se ha podido subir la foto.")),
  });
}

/** The couple's photo with a button to upload or change it (team and the wedding's planner). */
export function CouplePhotoEditor({ wedding }: { wedding: Wedding }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useCouplePhotoUpload(wedding);
  const label = wedding.couple_photo_path
    ? tr("Cambiar foto de los novios")
    : tr("Subir foto de los novios");
  return (
    <div className="relative shrink-0">
      <CouplePhoto wedding={wedding} className={upload.isPending ? "opacity-50" : undefined} />
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload.mutate(file);
        }}
      />
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
        className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full border bg-background text-foreground shadow-sm transition-colors hover:border-gold hover:text-gold-deep focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:opacity-60"
      >
        <Camera className="size-4" />
      </button>
    </div>
  );
}
