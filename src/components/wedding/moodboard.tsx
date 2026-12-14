import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Wedding } from "@/lib/queries";
import {
  downloadMedia,
  isPdfPath,
  mediaFileName,
  removeImages,
  uploadFile,
  uploadImage,
  useSignedUrls,
} from "@/lib/media";
import { PdfThumbnail, PdfViewer } from "@/components/pdf-viewer";
import { FileButton, MediaImage } from "@/components/bits";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { tr } from "@/lib/i18n";

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

function PdfDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const { data } = useSignedUrls([path]);
  const url = data?.[path];
  const name = mediaFileName(path, tr("Documento del moodboard"));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl break-words">{name}</DialogTitle>
          <DialogDescription>{tr("Documento del moodboard")}</DialogDescription>
        </DialogHeader>
        {url ? (
          <PdfViewer url={url} />
        ) : (
          <p className="rounded-lg bg-secondary p-10 text-center text-sm text-muted-foreground">
            {tr("Abriendo PDF…")}
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() =>
              downloadMedia(path, name).catch(() =>
                toast.error(tr("No se ha podido descargar el archivo.")),
              )
            }
          >
            <Download /> {tr("Descargar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Full-screen view of the moodboard's images, one at a time, with previous and next. */
function ImageLightbox({
  paths,
  path,
  onChange,
  onClose,
}: {
  paths: string[];
  path: string;
  onChange: (path: string) => void;
  onClose: () => void;
}) {
  const { data } = useSignedUrls(paths);
  const index = Math.max(0, paths.indexOf(path));
  const url = data?.[path];
  const touchX = useRef<number | null>(null);
  const many = paths.length > 1;
  const go = (step: number) => {
    const next = paths[(index + step + paths.length) % paths.length];
    if (next) onChange(next);
  };
  const arrow =
    "absolute top-1/2 z-10 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition-colors hover:bg-white/30";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="flex h-[94vh] w-[96vw] max-w-none flex-col gap-0 border-0 bg-black/95 p-0 text-white sm:max-w-none [&>button]:text-white"
        onKeyDown={(e) => {
          if (!many) return;
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{tr("Imagen del moodboard")}</DialogTitle>
          <DialogDescription>
            {tr("Imagen")} {index + 1} {tr("de")} {paths.length}
          </DialogDescription>
        </DialogHeader>
        <div
          className="relative min-h-0 flex-1"
          onTouchStart={(e) => {
            touchX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const end = e.changedTouches[0]?.clientX;
            if (
              many &&
              touchX.current !== null &&
              end !== undefined &&
              Math.abs(end - touchX.current) > 50
            )
              go(end < touchX.current ? 1 : -1);
            touchX.current = null;
          }}
        >
          {url ? (
            <img
              src={url}
              alt={tr("Imagen {0} del moodboard", { 0: index + 1 })}
              data-testid="lightbox-image"
              className="absolute inset-0 size-full object-contain p-2 sm:p-6"
            />
          ) : (
            <p className="absolute inset-0 flex items-center justify-center text-sm text-white/70">
              {tr("Abriendo imagen…")}
            </p>
          )}
          {many && (
            <>
              <button
                type="button"
                aria-label={tr("Imagen anterior")}
                onClick={() => go(-1)}
                className={`${arrow} left-2 sm:left-4`}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                aria-label={tr("Imagen siguiente")}
                onClick={() => go(1)}
                className={`${arrow} right-2 sm:right-4`}
              >
                <ChevronRight />
              </button>
            </>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <p className="text-sm text-white/80" data-testid="lightbox-counter">
            {index + 1} / {paths.length}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadMedia(path, mediaFileName(path, tr("Imagen del moodboard"))).catch(() =>
                toast.error(tr("No se ha podido descargar la imagen.")),
              )
            }
          >
            <Download /> {tr("Descargar")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function Moodboard({ wedding, canEdit }: { wedding: Wedding; canEdit: boolean }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["weddings"] });
  const [viewing, setViewing] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState<string | null>(null);
  const images = wedding.moodboard.filter((p) => !isPdfPath(p));

  const add = useMutation({
    mutationFn: async (files: File[]) => {
      if (files.some((f) => !isPdf(f) && !f.type.startsWith("image/"))) throw new Error("formato");
      const folder = `weddings/${wedding.id}/moodboard`;
      const paths = await Promise.all(
        files.map((f) => (isPdf(f) ? uploadFile(folder, f) : uploadImage(folder, f))),
      );
      const { error } = await supabase
        .from("weddings")
        .update({ moodboard: [...wedding.moodboard, ...paths] })
        .eq("id", wedding.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e) =>
      toast.error(
        e.message === "formato"
          ? tr("Solo se pueden añadir imágenes y PDF.")
          : tr("No se han podido subir los archivos."),
      ),
  });
  const remove = useMutation({
    mutationFn: async (path: string) => {
      const { error } = await supabase
        .from("weddings")
        .update({ moodboard: wedding.moodboard.filter((p) => p !== path) })
        .eq("id", wedding.id);
      if (error) throw new Error(error.message);
      await removeImages([path]);
    },
    onSuccess: refresh,
  });

  return (
    <div>
      {wedding.moodboard.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {tr("Todavía no hay imágenes ni documentos en el moodboard.")}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {wedding.moodboard.map((p) => {
            const name = mediaFileName(p, tr("Documento del moodboard"));
            return (
              <div key={p} className="relative">
                {isPdfPath(p) ? (
                  <div
                    className="relative overflow-hidden rounded-lg border"
                    data-testid="moodboard-pdf"
                  >
                    <button
                      type="button"
                      aria-label={tr("Abrir {0}", { 0: name })}
                      onClick={() => setViewing(p)}
                      className="block w-full cursor-zoom-in"
                    >
                      <PdfThumbnail
                        path={p}
                        label={tr("Primera página de {0}", { 0: name })}
                        className="aspect-[4/5] w-full transition-transform duration-300 hover:scale-[1.03]"
                      />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 bg-background/90 py-1.5 pr-1.5 pl-3">
                      <p className="truncate text-sm" title={name}>
                        {name}
                      </p>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={tr("Descargar {0}", { 0: name })}
                        onClick={() =>
                          downloadMedia(p, name).catch(() =>
                            toast.error(tr("No se ha podido descargar el archivo.")),
                          )
                        }
                      >
                        <Download />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label={tr("Ampliar imagen {0} del moodboard", {
                      0: images.indexOf(p) + 1,
                    })}
                    onClick={() => setZoomed(p)}
                    className="block w-full cursor-zoom-in overflow-hidden rounded-lg"
                  >
                    <MediaImage
                      path={p}
                      alt={tr("Imagen del moodboard")}
                      className="aspect-[4/5] w-full transition-transform duration-300 hover:scale-[1.03]"
                    />
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    aria-label={isPdfPath(p) ? tr("Quitar {0}", { 0: name }) : tr("Quitar imagen")}
                    onClick={() => remove.mutate(p)}
                    className="absolute top-1.5 right-1.5 rounded-full bg-background/90 p-1 shadow-sm"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {canEdit && (
        <div className="mt-4">
          <FileButton
            label={tr("Añadir al moodboard")}
            multiple
            accept="image/*,application/pdf,.pdf"
            disabled={add.isPending}
            onFiles={(f) => add.mutate(f)}
          />
        </div>
      )}
      {viewing && <PdfDialog path={viewing} onClose={() => setViewing(null)} />}
      {zoomed && images.includes(zoomed) && (
        <ImageLightbox
          paths={images}
          path={zoomed}
          onChange={setZoomed}
          onClose={() => setZoomed(null)}
        />
      )}
    </div>
  );
}
