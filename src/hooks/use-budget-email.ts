import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { sendBudgetEmail } from "@/lib/lead-emails.functions";
import { tr } from "@/lib/i18n";
import { isDemo } from "@/lib/demo/mode";
import { demoEmailNotice } from "@/lib/demo/notice";

/** Sends the "Presupuesto enviado" email after a lead has been moved to that status. */
export function useBudgetEmail() {
  const qc = useQueryClient();
  const send = useServerFn(sendBudgetEmail);
  return useMutation({
    mutationFn: async (leadId: string) => {
      if (isDemo()) {
        demoEmailNotice();
        return { outcome: "no_aplica" as const };
      }
      return send({ data: { leadId } });
    },
    onSuccess: ({ outcome }) => {
      if (outcome === "enviado")
        toast.success(tr("Se ha enviado al lead el email de presupuesto."));
      else if (outcome === "sin_email")
        toast.info(tr("Este lead no tiene email: no se le ha enviado el aviso de presupuesto."));
      else if (outcome === "bloqueado")
        toast.info(tr("Este lead ha pedido no recibir emails: no se le ha enviado el aviso."));
      else if (outcome === "dominio_pendiente")
        toast.info(
          tr(
            "El dominio de email aún se está verificando: el email de presupuesto no se ha enviado.",
          ),
        );
      else if (outcome === "fallido")
        toast.error(tr("No se ha podido enviar el email de presupuesto."));
      void qc.invalidateQueries({ queryKey: ["leads"] });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: () => toast.error(tr("No se ha podido enviar el email de presupuesto.")),
  });
}
