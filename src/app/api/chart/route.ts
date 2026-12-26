/* Recent trades on a BNB Chain bonding curve, read from the curve's own events. */
import { isAddress, parseAbi } from "viem";
import { bscClient, recentWindow } from "@/lib/server/launches";
import { findCurve } from "@/launch/chain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const events = parseAbi([
  "event CurveBuy(address indexed buyer, address indexed recipient, uint256 quoteIn, uint256 tokensOut, uint256 fee, uint256 tax)",
  "event CurveSell(address indexed seller, address indexed recipient, uint256 tokensIn, uint256 quoteOut, uint256 fee, uint256 tax)",
]);

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!isAddress(token, { strict: false })) return Response.json({ error: "Enter a BNB Chain token address." }, { status: 400 });
  try {
    const curve = await findCurve(token);
    if (!curve) return Response.json({ error: "That token was not launched on Genius.fun." }, { status: 404 });
    const { fromBlock, toBlock, timeOf } = await recentWindow();
    const logs = await bscClient.getLogs({ address: curve, events, fromBlock, toBlock });
    const trades = logs.slice(-300).map((l) => {
      const buy = l.eventName === "CurveBuy";
      const a = l.args as { quoteIn?: bigint; tokensOut?: bigint; tokensIn?: bigint; quoteOut?: bigint; fee?: bigint; tax?: bigint };
      const fees = (a.fee ?? 0n) + (a.tax ?? 0n);
      // Price before fees, on the curve itself
      const quote = buy ? a.quoteIn! - fees : a.quoteOut! + fees;
      const tokens = buy ? a.tokensOut! : a.tokensIn!;
      return {
        t: timeOf(l.blockNumber),
        side: buy ? "buy" : "sell",
        quote: Number(buy ? a.quoteIn! : a.quoteOut!) / 1e18,
        price: tokens ? Number(quote) / Number(tokens) : 0,
      };
    });
    return Response.json({ curve, trades: trades.filter((t) => t.price > 0) });
  } catch (e) {
    console.warn("chart failed", (e as Error).message);
    return Response.json({ error: "Could not read BNB Chain right now." }, { status: 502 });
  }
}
