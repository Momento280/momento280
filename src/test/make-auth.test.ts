import { afterEach, describe, expect, it } from "vitest";
import { authenticateMakeRequest } from "@/lib/make-auth.server";

const originalToken = process.env["MAKE_API_TOKEN"];

afterEach(() => {
  if (originalToken === undefined) delete process.env["MAKE_API_TOKEN"];
  else process.env["MAKE_API_TOKEN"] = originalToken;
});

const request = (authorization?: string) =>
  new Request(
    "https://app.momento280.com/api/public/make/status",
    authorization ? { headers: { Authorization: authorization } } : {},
  );

describe("Make.com authentication", () => {
  it("refuses every request until the shared token is configured", async () => {
    delete process.env["MAKE_API_TOKEN"];
    const response = await authenticateMakeRequest(request("Bearer anything"));
    expect(response?.status).toBe(503);
  });

  it("refuses a missing, malformed or incorrect token", async () => {
    process.env["MAKE_API_TOKEN"] = "correct-token";
    expect((await authenticateMakeRequest(request()))?.status).toBe(401);
    expect((await authenticateMakeRequest(request("correct-token")))?.status).toBe(401);
    expect((await authenticateMakeRequest(request("Bearer wrong-token")))?.status).toBe(401);
  });

  it("accepts only the configured bearer token", async () => {
    process.env["MAKE_API_TOKEN"] = "correct-token";
    expect(await authenticateMakeRequest(request("Bearer correct-token"))).toBeNull();
  });
});
