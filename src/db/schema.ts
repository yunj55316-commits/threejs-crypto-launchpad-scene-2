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

/** Launches seen on the launchpad contracts, so history outlives the public RPC's short window. */
export const launches = pgTable(
  "launches",
  {
    address: text("address").primaryKey(),
    network: text("network").notNull(),
    name: text("name").notNull(),
    symbol: text("symbol").notNull(),
    creator: text("creator").notNull().default(""),
    pool: text("pool").notNull().default(""),
    tx: text("tx").notNull().default(""),
    icon: text("icon").notNull().default(""),
    config: text("config").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("launches_network_created_idx").on(t.network, t.createdAt)],
);

/** Launches already announced on Telegram. */
export const alerts = pgTable("alerts", {
  address: text("address").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});
