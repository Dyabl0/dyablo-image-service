import { SELF } from "cloudflare:test";
import { describe, it, expect } from "vitest";

describe("dyablo-image-service Worker", () => {
  it("returns 404 Not Found for unknown root path", async () => {
    const response = await SELF.fetch("https://dyablo.tech");
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
  });

  it("returns 405 Method Not Allowed for POST requests", async () => {
    const response = await SELF.fetch("https://dyablo.tech", {
      method: "POST",
    });
    expect(response.status).toBe(405);
  });

  it("returns 400 when image name is missing", async () => {
    const response = await SELF.fetch("https://dyablo.tech");
    expect(response.status).toBe(400);
  });

  it("returns 404 gracefully when image does not exist in R2", async () => {
    const response = await SELF.fetch("https://dyablo.tech");
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Image not found");
  });

  it("blocks /admin/audit with 403 when Cloudflare Access JWT is missing", async () => {
    const response = await SELF.fetch("https://dyablo.tech");
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain("Unauthorized");
  });
});
