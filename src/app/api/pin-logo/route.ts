/*
 * Pins a token logo to public IPFS through Pinata. The JWT stays on the server.
 * Only the 256×256 PNG that the create form produces is accepted.
 */
import { createHash } from "node:crypto";
import { allowUpload, findPin, savePin } from "./store";

export const runtime = "nodejs";

const MAX_BYTES = 400 * 1024;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const fail = (error: string, status: number) => Response.json({ error }, { status });

function gatewayUrl(cid: string) {
  const host = (process.env.PINATA_GATEWAY || "gateway.pinata.cloud").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return `https://${host}/ipfs/${cid}`;
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("Uploads are only accepted from this site.", 403);
  if (request.headers.get("content-type") !== "image/png") return fail("Send a PNG image.", 415);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return fail("That image is too large.", 413);

  const image = Buffer.from(await request.arrayBuffer());
  if (image.length > MAX_BYTES) return fail("That image is too large.", 413);
  if (image.length < 24 || !image.subarray(0, 8).equals(PNG) || image.readUInt32BE(16) !== 256 || image.readUInt32BE(20) !== 256)
    return fail("That is not a logo made by this form.", 400);

  const hash = createHash("sha256").update(image).digest("hex");
  const known = await findPin(hash);
  if (known) return Response.json({ url: gatewayUrl(known) });

  const jwt = process.env.PINATA_JWT?.trim();
  if (!jwt) return fail("Logo pinning isn't set up yet: the site owner needs to add PINATA_JWT.", 503);

  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (!(await allowUpload(createHash("sha256").update(forwarded).digest("hex"))))
    return fail("Too many uploads right now. Try again later.", 429);

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(image)], { type: "image/png" }), `logo-${hash.slice(0, 12)}.png`);
  // Pinata v3 uploads are private unless asked otherwise
  form.append("network", "public");

  try {
    const res = await fetch("https://uploads.pinata.cloud/v3/files", {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}` },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      console.error("Pinata upload failed", res.status, (await res.text()).slice(0, 300));
      return fail(res.status === 401 || res.status === 403 ? "Pinata rejected the site's key." : "Pinata could not pin the image. Try again.", 502);
    }
    const cid = ((await res.json()) as { data?: { cid?: string } }).data?.cid;
    if (!cid) return fail("Pinata returned no file ID. Try again.", 502);
    await savePin(hash, cid);
    return Response.json({ url: gatewayUrl(cid) });
  } catch {
    return fail("Could not reach Pinata. Try again.", 502);
  }
}
