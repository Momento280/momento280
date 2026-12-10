/** Pill colour of each prospect status. */
export function prospectTone(status: string): "neutral" | "gold" | "yellow" | "green" | "red" {
  if (status === "presupuesto_enviado") return "gold";
  if (status === "seguimiento") return "yellow";
  if (status === "aceptado") return "green";
  if (status === "rechazado") return "red";
  return "neutral";
}
