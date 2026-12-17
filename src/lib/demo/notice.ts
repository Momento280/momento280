import { toast } from "sonner";
import { tr } from "@/lib/i18n";

/** Tells a demo visitor that the email they just "sent" went nowhere. */
export function demoEmailNotice(): void {
  toast.info(tr("Modo demo: no se ha enviado ningún email real."));
}
