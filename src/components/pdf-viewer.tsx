import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { useSignedUrls } from "@/lib/media";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

async function openPdf(url: string) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ).default;
  return pdfjs.getDocument({ url });
}

const THUMBNAIL_WIDTH = 480;

/** First page of a stored PDF as a small picture; a document icon while it loads or when it cannot be read. */
export function PdfThumbnail({
  path,
  label,
  className,
}: {
  path: string | null;
  label: string;
  className?: string;
}) {
  const { data } = useSignedUrls(path ? [path] : []);
  const url = path ? data?.[path] : undefined;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | undefined;
    setReady(false);
    void (async () => {
      const loading = await openPdf(url);
      task = loading;
      const doc = await loading.promise;
      const page = await doc.getPage(1);
      const canvas = canvasRef.current;
      if (cancelled || !canvas) return;
      const viewport = page.getViewport({
        scale: THUMBNAIL_WIDTH / page.getViewport({ scale: 1 }).width,
      });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
      if (!cancelled) setReady(true);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [url]);

  return (
    <div className={cn("relative overflow-hidden bg-secondary", className)}>
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
          <FileText className="size-9 opacity-50" aria-hidden />
        </div>
      )}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        data-testid="pdf-thumbnail"
        data-ready={ready}
        className={cn("size-full object-cover object-top", !ready && "invisible")}
      />
      <span className="absolute top-2 left-2 rounded bg-foreground/80 px-1.5 py-0.5 text-[0.625rem] font-medium tracking-widest text-background uppercase">
        {tr("PDF")}
      </span>
    </div>
  );
}

/** Shows a PDF page by page. Pages are drawn here because phones only show the first page of an embedded PDF. */
export function PdfViewer({ url, className }: { url: string; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | undefined;
    setDoc(null);
    setFailed(false);
    void (async () => {
      const loading = await openPdf(url);
      task = loading;
      const loaded = await loading.promise;
      if (!cancelled) {
        setDoc(loaded);
        setPage(1);
      }
    })().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [url]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!doc || !canvas) return;
    let render: { cancel: () => void } | undefined;
    void (async () => {
      const p = await doc.getPage(page);
      const width = canvas.parentElement?.clientWidth ?? 600;
      const scale =
        (width / p.getViewport({ scale: 1 }).width) * Math.min(window.devicePixelRatio || 1, 2);
      const viewport = p.getViewport({ scale });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const task = p.render({ canvas, viewport });
      render = task;
      await task.promise;
    })().catch(() => undefined);
    return () => render?.cancel();
  }, [doc, page]);

  if (failed)
    return (
      <p
        className={cn(
          "rounded-lg bg-secondary p-6 text-center text-sm text-muted-foreground",
          className,
        )}
      >
        {tr("No se ha podido abrir el PDF. Podéis descargarlo.")}
      </p>
    );

  return (
    <div className={cn("grid gap-2", className)}>
      <div className="max-h-[60vh] overflow-auto rounded-lg bg-secondary">
        {!doc && (
          <p className="p-10 text-center text-sm text-muted-foreground">{tr("Abriendo PDF…")}</p>
        )}
        <canvas
          ref={canvasRef}
          data-testid="pdf-page"
          className={cn("mx-auto block h-auto w-full", !doc && "hidden")}
        />
      </div>
      {doc && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button
            variant="outline"
            size="icon"
            aria-label={tr("Página anterior")}
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </Button>
          <span data-testid="pdf-pages">
            {tr("Página")} {page} {tr("de")} {doc.numPages}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label={tr("Página siguiente")}
            disabled={page >= doc.numPages}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
    </div>
  );
}
