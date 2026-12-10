import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { budgetLineFrom, type BudgetDraft } from "@/lib/rules";

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["lines"],
  properties: {
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["concept", "quantity", "unit_price", "total"],
        properties: {
          concept: { type: "string" },
          quantity: { type: ["number", "null"] },
          unit_price: { type: ["number", "null"] },
          total: { type: ["number", "null"] },
        },
      },
    },
  },
} as const;

type RawLine = { concept: string; quantity: number | null; unit_price: number | null; total: number | null };

/** Reads the lines of a budget made elsewhere, from its text or from pictures of its pages. Returns no lines when it cannot be read. */
export async function extractBudgetLines(input: { text: string; images: string[] }): Promise<{ lines: BudgetDraft[]; error: string | null }> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions:
        "Extraes las líneas de un presupuesto de boda (papelería, decoración, señalética) hecho en otra plataforma. " +
        "Devuelve una línea por cada concepto facturable, en el orden del documento. concept: el concepto tal como está escrito, con su descripción breve si la tiene. " +
        "quantity: las unidades, o null si no aparecen. unit_price: el precio por unidad sin IVA, o null si no aparece. total: el importe de la línea sin IVA, o null si no aparece. " +
        "Los importes son números con punto decimal, sin símbolo de moneda (1.250,50 € es 1250.5). " +
        "No incluyas filas de subtotal, total, IVA, descuentos globales, pagos ni datos de contacto. No inventes líneas ni importes que no estén en el documento.",
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: input.text ? `Estas son las líneas de texto del presupuesto (las columnas van separadas por « | »):\n\n${input.text}` : "Lee las líneas del presupuesto de estas imágenes." },
            ...input.images.map((image_url) => ({ type: "input_image" as const, image_url, detail: "high" as const })),
          ],
        },
      ],
      text: { format: { type: "json_schema", name: "budget_lines", schema, strict: true } },
    });
    let text = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
    }
    const parsed = JSON.parse(text) as { lines: RawLine[] };
    const lines = parsed.lines.map(budgetLineFrom).filter((l): l is BudgetDraft => l !== null).slice(0, 300);
    return { lines, error: null };
  } catch (error) {
    console.error("budget document read failed", error instanceof GatewayError ? error.code : error instanceof Error ? error.message : "unknown");
    return { lines: [], error: "No se ha podido leer el documento." };
  }
}
