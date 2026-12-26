/*
 * Pin cache and rate limit. Uses Postgres when it is set up, and falls back to
 * memory so the app still works on a host without a database.
 */
import { and, count, eq, gt } from "drizzle-orm";
import { pinHits, pins } from "@/db/schema";

const HOUR = 3_600_000;
const PER_VISITOR_HOUR = 12;
const EVERYONE_DAY = 300;

const memoryPins = new Map<string, string>();
let memoryHits: { visitor: string; at: number }[] = [];

const database = async () => (process.env.DATABASE_URL ? (await import("@/db")).db : null);

export async function findPin(hash: string): Promise<string | undefined> {
  try {
    const db = await database();
    if (db) {
      const [row] = await db.select().from(pins).where(eq(pins.hash, hash)).limit(1);
      if (row) return row.cid;
    }
  } catch (e) {
    console.warn("pin cache unavailable", (e as Error).message);
  }
  return memoryPins.get(hash);
}

export async function savePin(hash: string, cid: string) {
  memoryPins.set(hash, cid);
  try {
    await (await database())?.insert(pins).values({ hash, cid }).onConflictDoNothing();
  } catch (e) {
    console.warn("pin cache unavailable", (e as Error).message);
  }
}

/** Records an attempt and says whether it is within limits. */
export async function allowUpload(visitor: string): Promise<boolean> {
  const hourAgo = new Date(Date.now() - HOUR);
  const dayAgo = new Date(Date.now() - 24 * HOUR);
  try {
    const db = await database();
    if (db) {
      const [[mine], [all]] = await Promise.all([
        db.select({ n: count() }).from(pinHits).where(and(eq(pinHits.visitor, visitor), gt(pinHits.createdAt, hourAgo))),
        db.select({ n: count() }).from(pinHits).where(gt(pinHits.createdAt, dayAgo)),
      ]);
      if (mine.n >= PER_VISITOR_HOUR || all.n >= EVERYONE_DAY) return false;
      await db.insert(pinHits).values({ visitor });
      return true;
    }
  } catch (e) {
    console.warn("rate limit table unavailable", (e as Error).message);
  }
  memoryHits = memoryHits.filter((h) => h.at > dayAgo.getTime());
  const mine = memoryHits.filter((h) => h.visitor === visitor && h.at > hourAgo.getTime()).length;
  if (mine >= PER_VISITOR_HOUR || memoryHits.length >= EVERYONE_DAY) return false;
  memoryHits.push({ visitor, at: Date.now() });
  return true;
}
