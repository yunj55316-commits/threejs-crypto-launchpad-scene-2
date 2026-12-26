import { index, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** Images already pinned, so the same picture is never uploaded twice. */
export const pins = pgTable("pins", {
  hash: text("hash").primaryKey(),
  cid: text("cid").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One row per upload attempt, for rate limiting. Visitor addresses are stored hashed. */
export const pinHits = pgTable(
  "pin_hits",
  {
    id: serial("id").primaryKey(),
    visitor: text("visitor").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("pin_hits_created_idx").on(t.createdAt)],
);
