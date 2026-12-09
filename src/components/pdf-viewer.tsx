import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
      const loading = pdfjs.getDocument({ url });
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
      const scale = (width / p.getViewport({ scale: 1 }).width) * Math.min(window.devicePixelRatio || 1, 2);
      const viewport = p.getViewport({ scale });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const task = p.render({ canvas, viewport });
      render = task;
      await task.promise;
    })().catch(() => undefined);
    return () => render?.cancel();
  }, [doc, page]);

  if (failed) return <p className={cn("rounded-lg bg-secondary p-6 text-center text-sm text-muted-foreground", className)}>No se ha podido abrir el PDF. Podéis descargarlo.</p>;

  return (
    <div className={cn("grid gap-2", className)}>
      <div className="max-h-[60vh] overflow-auto rounded-lg bg-secondary">
        {!doc && <p className="p-10 text-center text-sm text-muted-foreground">Abriendo PDF…</p>}
        <canvas ref={canvasRef} data-testid="pdf-page" className={cn("mx-auto block h-auto w-full", !doc && "hidden")} />
      </div>
      {doc && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button variant="outline" size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft />
          </Button>
          <span data-testid="pdf-pages">
            Página {page} de {doc.numPages}
          </span>
          <Button variant="outline" size="icon" aria-label="Página siguiente" disabled={page >= doc.numPages} onClick={() => setPage(page + 1)}>
            <ChevronRight />
          </Button>
        </div>
      )}
    </div>
  );
}
