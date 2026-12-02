import { createRemoteJWKSet, jwtVerify } from "jose";

export interface Env {
  IMAGES_BUCKET: R2Bucket;
  DB: D1Database;
  AI: Ai;
  POLICY_AUD: string;
  TEAM_DOMAIN: string;
}

const FALLBACK_ALT_TEXT = "Product image (description temporarily unavailable)";
const VISION_MODEL = "@cf/meta/llama-3.2-11b-vision-instruct";

let jwksCache: ReturnType<typeof createRemoteJWKSet> | null = null;

async function verifyAccessJwt(request: Request, env: Env) {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) {
    throw new Error("Missing Cf-Access-Jwt-Assertion header");
  }

  if (!jwksCache) {
    jwksCache = createRemoteJWKSet(
      new URL(`${env.TEAM_DOMAIN}/cdn-cgi/access/certs`)
    );
  }

  const { payload } = await jwtVerify(token, jwksCache, {
    issuer: env.TEAM_DOMAIN,
    audience: env.POLICY_AUD,
  });

  return {
    email: (payload.email as string) || "unknown",
    sub: (payload.sub as string) || null,
    verified: true,
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    if (url.pathname.startsWith("/img/")) {
      const imageName = decodeURIComponent(url.pathname.slice("/img/".length));
      if (!imageName) {
        return new Response("Image name is required", { status: 400 });
      }
      return handleImageRequest(request, env, ctx, imageName);
    }

    if (url.pathname === "/admin/audit") {
      return handleAdminAudit(request, env);
    }

    return new Response("Not Found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;

async function handleImageRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  imageName: string
): Promise<Response> {
  const cache = caches.default;
  const cacheKey = new Request(request.url, { method: "GET" });

  // 1. Check Cache API first
  const cachedResponse = await cache.match(cacheKey);
  if (cachedResponse) {
    const hitResponse = new Response(cachedResponse.body, cachedResponse);
    hitResponse.headers.set("X-Cache-Status", "HIT");
    return hitResponse;
  }

  // 2. Fetch from private R2 bucket
  let object: R2ObjectBody | null;
  try {
    object = await env.IMAGES_BUCKET.get(imageName);
  } catch (err) {
    console.error("R2 storage error:", err);
    return new Response("Storage error retrieving image", { status: 502 });
  }

  if (!object) {
    return new Response("Image not found", { status: 404 });
  }

  const contentType = object.httpMetadata?.contentType || guessContentType(imageName);
  const imageBytes = await object.arrayBuffer();

  // 3. Look up existing alt-text in D1
  let altText: string | null = null;
  let aiError: string | null = null;
  let shouldPersistToD1 = false;

  try {
    const row = await env.DB.prepare("SELECT alt_text FROM images WHERE name = ?")
      .bind(imageName)
      .first<{ alt_text: string }>();

    if (row?.alt_text) {
      altText = row.alt_text;
    }
  } catch (err) {
    console.error("D1 lookup error:", err);
  }

  // 4. Generate alt-text via Workers AI if not in D1
  if (!altText) {
    const generated = await generateAltText(env.AI, imageBytes, contentType);
    if (generated.text) {
      altText = generated.text;
      shouldPersistToD1 = true;
    } else {
      altText = FALLBACK_ALT_TEXT;
      aiError = generated.error;
    }
  }

  const safeAltText = altText.replace(/[\r\n]+/g, " ").trim();

  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": imageBytes.byteLength.toString(),
    "X-Alt-Text": safeAltText,
    "X-Cache-Status": "MISS",
    "Cache-Control": "public, max-age=86400, s-maxage=86400",
    "ETag": object.httpEtag,
  });

  if (aiError) {
    headers.set("X-AI-Error", aiError.replace(/[\r\n]+/g, " ").slice(0, 200));
  }

  const response = new Response(imageBytes, { status: 200, headers });

  // 5. Background D1 & Cache API writes via ctx.waitUntil
  ctx.waitUntil(
    (async () => {
      const tasks: Promise<unknown>[] = [];

      if (shouldPersistToD1) {
        tasks.push(
          env.DB.prepare(
            "INSERT INTO images (name, alt_text, content_type, size_bytes) VALUES (?, ?, ?, ?) ON CONFLICT(name) DO UPDATE SET alt_text = excluded.alt_text"
          )
            .bind(imageName, safeAltText, contentType, imageBytes.byteLength)
            .run()
            .catch((e) => console.error("Background D1 write failed:", e))
        );
      }

      if (!aiError && request.method === "GET") {
        const responseToCache = response.clone();
        responseToCache.headers.delete("X-Cache-Status");
        tasks.push(
          cache
            .put(cacheKey, responseToCache)
            .catch((e) => console.error("Background Cache write failed:", e))
        );
      }

      await Promise.all(tasks);
    })()
  );

  return response;
}

async function generateAltText(
  ai: Ai,
  imageBytes: ArrayBuffer,
  contentType: string
): Promise<{ text: string | null; error: string | null }> {
  const bytes = new Uint8Array(imageBytes);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const dataUri = `data:${contentType};base64,${btoa(binary)}`;

  const payload = {
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Write a concise, single-sentence accessibility alt-text describing this product image.",
          },
          {
            type: "image_url",
            image_url: { url: dataUri },
          },
        ],
      },
    ],
    max_tokens: 80,
  };

  try {
    const result = await ai.run(VISION_MODEL as keyof AiModels, payload as never);
    return { text: extractText(result), error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes("agree") || msg.toLowerCase().includes("license")) {
      try {
        await ai.run(VISION_MODEL as keyof AiModels, { prompt: "agree" } as never);
        const retryResult = await ai.run(VISION_MODEL as keyof AiModels, payload as never);
        return { text: extractText(retryResult), error: null };
      } catch (retryErr) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        return { text: null, error: retryMsg };
      }
    }
    return { text: null, error: msg };
  }
}

function extractText(result: unknown): string | null {
  if (typeof result === "object" && result !== null) {
    const record = result as Record<string, unknown>;
    const text = record.response ?? record.description ?? record.caption;
    if (typeof text === "string" && text.trim().length > 0) {
      return text.trim();
    }
  }
  return null;
}

async function handleAdminAudit(request: Request, env: Env): Promise<Response> {
  let identity: { email: string; sub: string | null; verified: boolean };
  try {
    identity = await verifyAccessJwt(request, env);
  } catch (err) {
    return Response.json(
      {
        error: "Unauthorized: Invalid or missing Cloudflare Access JWT",
        detail: err instanceof Error ? err.message : "JWT verification failed",
      },
      { status: 403 }
    );
  }

  const cf = request.cf;
  const session = {
    identity,
    network: {
      ip: request.headers.get("CF-Connecting-IP") || "127.0.0.1",
      country: cf?.country || "Unknown",
      city: cf?.city || "Unknown",
      colo: cf?.colo || "LOCAL",
    },
  };

  let images: Record<string, unknown>[] = [];
  let dbError: string | null = null;

  try {
    const { results } = await env.DB.prepare(
      "SELECT name, alt_text, content_type, size_bytes, created_at FROM images ORDER BY created_at DESC"
    ).all();
    images = results || [];
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Failed to query D1";
  }

  return Response.json(
    {
      timestamp: new Date().toISOString(),
      session,
      inventory: {
        total_processed: images.length,
        error: dbError,
        images,
      },
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

function guessContentType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase();
  const map: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
  };
  return (ext && map[ext]) || "application/octet-stream";
}
