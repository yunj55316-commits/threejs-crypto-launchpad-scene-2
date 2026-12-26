/*
 * Pins a Solana token's metadata JSON to public IPFS. The JSON is rebuilt here from checked
 * fields, so this endpoint cannot be used to host arbitrary files.
 */
import { createHash } from "node:crypto";
import { isTelegramLink } from "@/config";
import { allowUpload, findPin, savePin } from "../pin-logo/store";

export const runtime = "nodejs";

const fail = (error: string, status: number) => Response.json({ error }, { status });

function gatewayUrl(cid: string) {
  const host = (process.env.PINATA_GATEWAY || "gateway.pinata.cloud").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return `https://${host}/ipfs/${cid}`;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("Uploads are only accepted from this site.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > 8192) return fail("That request is too large.", 413);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Send JSON.", 400);

  const name = text(body.name, 32);
  const symbol = text(body.symbol, 10);
  const image = text(body.image, 200);
  const description = text(body.description, 500);
  const telegram = text(body.telegram, 256);
  if (!name || !symbol) return fail("A name and symbol are required.", 400);
  if (image && !/^https:\/\/[^\s]+\/ipfs\/[a-zA-Z0-9]+$/.test(image)) return fail("The logo must be a pinned IPFS link.", 400);
  if (telegram && !isTelegramLink(telegram)) return fail("The Telegram link must look like https://t.me/yourgroup.", 400);

  const json = JSON.stringify({
    name,
    symbol,
    description,
    ...(image && { image }),
    ...(telegram && { extensions: { telegram } }),
  });
  const hash = createHash("sha256").update(json).digest("hex");
  const known = await findPin(hash);
  if (known) return Response.json({ url: gatewayUrl(known) });

  const jwt = process.env.PINATA_JWT?.trim();
  if (!jwt) return fail("Solana launches need metadata on IPFS: the site owner needs to add PINATA_JWT.", 503);

  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (!(await allowUpload(createHash("sha256").update(visitor).digest("hex"))))
    return fail("Too many uploads right now. Try again later.", 429);

  const form = new FormData();
  form.append("file", new Blob([json], { type: "application/json" }), `token-${hash.slice(0, 12)}.json`);
  form.append("network", "public");
  try {
    const res = await fetch("https://uploads.pinata.cloud/v3/files", {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return fail("Pinata could not pin the token details. Try again.", 502);
    const cid = ((await res.json()) as { data?: { cid?: string } }).data?.cid;
    if (!cid) return fail("Pinata returned no file ID. Try again.", 502);
    await savePin(hash, cid);
    return Response.json({ url: gatewayUrl(cid) });
  } catch {
    return fail("Could not reach Pinata. Try again.", 502);
  }
}
