const unauthorized = () =>
  Response.json(
    { error: "Unauthorized" },
    { status: 401, headers: { "Cache-Control": "no-store", "WWW-Authenticate": "Bearer" } },
  );

// Make.com calls these public routes with its own shared token, never with a user's session.
export async function authenticateMakeRequest(request: Request): Promise<Response | null> {
  const expectedToken = process.env["MAKE_API_TOKEN"];
  if (!expectedToken) {
    return Response.json(
      { error: "Make integration is not configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
  if (!match?.[1]) return unauthorized();

  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  if (!timingSafeEqual(digest(match[1]), digest(expectedToken))) return unauthorized();
  return null;
}
