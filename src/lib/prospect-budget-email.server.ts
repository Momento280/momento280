import { EmailAPIError } from "@lovable.dev/email-js";
import { buildBudgetPdf, budgetPdfName, type PaymentDetails, type PdfLine } from "@/lib/budget-pdf";
import { BUDGET_CONTACT_EMAIL } from "@/lib/email-templates/prospect-email-layout";
import { sendTemplateEmail } from "@/lib/email-templates/send-email";
import { formatDate, publicBudgetUrl } from "@/lib/rules";

export type BudgetEmailOutcome =
  | { sent: true; pdf: boolean }
  | { sent: false; reason: "bloqueado" | "dominio_pendiente" | "fallido" };

type ProspectForEmail = {
  id: string;
  contact_name: string;
  wedding_date: string | null;
  venue: string | null;
  public_token: string;
  vat_percentage: number;
};

/** The budget as the client sees it on the public page: amounts with VAT. Null when it cannot be drawn. */
async function budgetPdfBytes(
  prospect: ProspectForEmail,
  items: PdfLine[],
  payment: Partial<PaymentDetails>,
): Promise<Uint8Array | null> {
  try {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import("jspdf/dist/jspdf.es.min.js"),
      import("jspdf-autotable"),
    ]);
    const doc = buildBudgetPdf(
      { jsPDF, autoTable },
      { title: prospect.contact_name, date: prospect.wedding_date, items,
        withVat: true,
        vatPercentage: Number(prospect.vat_percentage),
      },
      payment,
    );
    return new Uint8Array(doc.output("arraybuffer"));
  } catch (error) {
    console.error("budget pdf failed", error instanceof Error ? error.message : "unknown");
    return null;
  }
}

/** Codes that mean no email can leave right now, with or without the PDF. */
const BLOCKING = new Set(["domain_not_verified", "emails_disabled"]);

/**
 * Emails a prospect their budget: the link to the public page and the PDF. When the PDF cannot be
 * drawn or attached, the email still goes out with the link alone.
 */
export async function sendProspectBudgetEmail(
  to: string,
  prospect: ProspectForEmail,
  items: PdfLine[],
  payment: Partial<PaymentDetails>,
): Promise<BudgetEmailOutcome> {
  const pdf = await budgetPdfBytes(prospect, items, payment);
  const stamp = Date.now();
  const send = (withPdf: boolean) =>
    sendTemplateEmail("presupuesto-prospecto", to, {
      templateData: {
        nombre: prospect.contact_name,
        lugar: prospect.venue,
        fecha: prospect.wedding_date ? formatDate(prospect.wedding_date) : null,
        enlace: publicBudgetUrl(prospect.public_token),
        conPdf: withPdf,
      },
      idempotencyKey: `prospect-budget-${prospect.id}-${stamp}${withPdf ? "" : "-link"}`,
      replyTo: BUDGET_CONTACT_EMAIL,
      ...(withPdf && pdf
        ? {
            attachments: [
              {
                filename: budgetPdfName(prospect.contact_name),
                content: pdf,
                content_type: "application/pdf",
              },
            ],
          }
        : {}),
    });

  let withPdf = pdf !== null;
  try {
    let result;
    try {
      result = await send(withPdf);
    } catch (error) {
      const code = error instanceof EmailAPIError ? error.code : undefined;
      const limited = error instanceof EmailAPIError && error.status === 429;
      if (!withPdf || limited || (code && BLOCKING.has(code))) throw error;
      console.error("budget email with pdf failed, sending the link alone", code ?? "unknown");
      withPdf = false;
      result = await send(false);
    }
    return result.sent ? { sent: true, pdf: withPdf } : { sent: false, reason: "bloqueado" };
  } catch (error) {
    const code = error instanceof EmailAPIError ? error.code : undefined;
    console.error(
      "budget email failed",
      code ?? (error instanceof Error ? error.message : "unknown"),
    );
    return { sent: false, reason: code === "domain_not_verified" ? "dominio_pendiente" : "fallido" };
  }
}
