import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import type { GuestDraft } from "@/lib/rules";

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["guests"],
  properties: {
    guests: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["full_name", "table", "menu", "allergies", "notes"],
        properties: {
          full_name: { type: "string" },
          table: { type: "string" },
          menu: { type: "string" },
          allergies: { type: "string" },
          notes: { type: "string" },
        },
      },
    },
  },
} as const;

/** Reads a photographed or scanned guest list. Returns no guests when the photo cannot be read. */
export async function extractGuestsFromImage(imageDataUrl: string): Promise<{ guests: GuestDraft[]; error: string | null }> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions:
        "Extraes listas de invitados de boda a partir de una foto o captura. Devuelve cada persona que aparezca, con su nombre tal como está escrito. " +
        "table: la mesa o grupo si aparece (por ejemplo 'Mesa 3'), si no, cadena vacía. menu: el menú si aparece, si no, vacío. " +
        "allergies: alergias o intolerancias si aparecen. notes: cualquier otra anotación de esa persona. No inventes datos que no se lean en la imagen.",
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "Lee la lista de invitados de esta imagen." },
            { type: "input_image", image_url: imageDataUrl, detail: "high" },
          ],
        },
      ],
      text: { format: { type: "json_schema", name: "guest_list", schema, strict: true } },
    });
    let text = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
    }
    const parsed = JSON.parse(text) as { guests: GuestDraft[] };
    return { guests: parsed.guests.filter((g) => g.full_name.trim()).slice(0, 1000), error: null };
  } catch (error) {
    console.error("guest list image read failed", error instanceof GatewayError ? error.code : error instanceof Error ? error.message : "unknown");
    return { guests: [], error: "No se ha podido leer la imagen." };
  }
}
