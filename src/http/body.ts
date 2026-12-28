import type { IncomingMessage } from "node:http";

export async function readBody(req: IncomingMessage, limit = 1_000_000): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > limit) throw new Error("Request body too large");
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export function parseForm(body: Buffer): Record<string, string | string[]> {
  const params = new URLSearchParams(body.toString("utf8"));
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const all = params.getAll(key);
    out[key] = all.length > 1 ? all : all[0] || "";
  }
  return out;
}

export function parseJson(body: Buffer): unknown {
  if (!body.length) return {};
  return JSON.parse(body.toString("utf8"));
}
