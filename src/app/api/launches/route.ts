import { getLaunches } from "@/lib/server/launches";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const network = new URL(request.url).searchParams.get("network") === "solana" ? "solana" : "bnb";
  return Response.json(await getLaunches(network));
}
