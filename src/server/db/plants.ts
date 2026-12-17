import type { Point } from "../../world/map.ts";
import type { PlantKind, PlantOnReef } from "../../world/plants.ts";
import { BURNS } from "../../world/plants.ts";
import type { BurnRow, Room } from "../planting.ts";
import {
  SOON_FOR_MS,
  LOOKED_FOR_MS,
  LOOK_LATER_MS,
  LOOK_SOON_MS,
  tally,
} from "../planting.ts";

/**
 * What holders have planted on the reef, and the orders for burns that may
 * yet plant something. A plant is there for good, with the name its burn
 * goes by on Solana. Whose wallet it was is on Solana for anyone to read,
 * and is not kept with it. An order is let go of once it is done with.
 */

/** An order for a burn that was made ready for a wallet. */
export interface OrderRow {
  id: string;
  kind: PlantKind;
  wallet: string;
  /** The account the burn was to come out of. */
  account: string;
  /** Where its holder's fish was. */
  near: Point;
  madeAt: number;
}

interface SavedOrder extends Record<string, SqlStorageValue> {
  id: string;
  kind: PlantKind;
  wallet: string;
  account: string;
  x: number;
  y: number;
  made_at: number;
}

/** Everything planted, oldest first. */
export const plantsOn = (sql: SqlStorage): PlantOnReef[] =>
  sql
    .exec<{ id: number; kind: PlantKind; bed: number }>(
      "SELECT id, kind, bed FROM plants ORDER BY id"
    )
    .toArray();

/** How many things are planted. */
export const countPlants = (sql: SqlStorage): number =>
  sql.exec<{ count: number }>("SELECT COUNT(*) AS count FROM plants").one()
    .count;

const kindsIn = (
  sql: SqlStorage,
  query: string,
  ...given: string[]
): PlantKind[] =>
  sql
    .exec<{ kind: PlantKind }>(query, ...given)
    .toArray()
    .map(({ kind }) => kind);

/** How much of the reef is taken, or kept for a burn that may turn up. */
export const roomOn = (sql: SqlStorage): Room => ({
  looking: tally(kindsIn(sql, "SELECT kind FROM burn_orders")),
  planted: tally(kindsIn(sql, "SELECT kind FROM plants")),
});

/** Takes down an order, before the burn for it is made ready. */
export const takeOrder = (
  sql: SqlStorage,
  order: Omit<OrderRow, "account" | "madeAt">,
  real: number
): void => {
  sql.exec(
    `INSERT INTO burn_orders (id, kind, wallet, x, y, made_at, asked_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    order.id,
    order.kind,
    order.wallet,
    order.near.x,
    order.near.y,
    real,
    real
  );
};

/** Notes the account an order's burn is to come out of, once it is ready to be signed. */
export const readyOrder = (
  sql: SqlStorage,
  id: string,
  account: string
): void => {
  sql.exec("UPDATE burn_orders SET account = ? WHERE id = ?", account, id);
};

/** Lets go of an order, as it is done with or was never given to be signed. */
export const endOrder = (sql: SqlStorage, id: string): void => {
  sql.exec("DELETE FROM burn_orders WHERE id = ?", id);
};

/** How many orders a wallet has had taken down that are still kept. */
export const ordersOf = (sql: SqlStorage, wallet: string): number =>
  sql
    .exec<{ count: number }>(
      "SELECT COUNT(*) AS count FROM burn_orders WHERE wallet = ?",
      wallet
    )
    .one().count;

/**
 * How many coins a wallet may have burned that the reef has yet to hear of.
 * Having fewer by that many is not having sold.
 */
export const mayHaveBurned = (sql: SqlStorage, wallet: string): number => {
  let coins = 0;

  for (const kind of kindsIn(
    sql,
    "SELECT kind FROM burn_orders WHERE wallet = ? AND account IS NOT NULL",
    wallet
  )) {
    coins += BURNS[kind];
  }

  return coins;
};

/** The order whose burn is to be looked for next, if one is due, and that it was. */
export const nextOrder = (sql: SqlStorage, real: number): OrderRow | null => {
  const [saved] = sql
    .exec<SavedOrder>(
      `UPDATE burn_orders SET asked_at = ?1 WHERE id = (
         SELECT id FROM burn_orders
         WHERE account IS NOT NULL
           AND asked_at <= ?1 - IIF(made_at > ?1 - ?2, ?3, ?4)
         ORDER BY asked_at LIMIT 1
       ) RETURNING id, kind, wallet, account, x, y, made_at`,
      real,
      SOON_FOR_MS,
      LOOK_SOON_MS,
      LOOK_LATER_MS
    )
    .toArray();

  return saved === undefined
    ? null
    : {
        account: saved.account,
        id: saved.id,
        kind: saved.kind,
        madeAt: saved.made_at,
        near: { x: saved.x, y: saved.y },
        wallet: saved.wallet,
      };
};

/** Lets go of orders that were never made ready, as when the reef stopped in the middle of one. */
export const forgetUnready = (sql: SqlStorage, real: number): void => {
  sql.exec(
    "DELETE FROM burn_orders WHERE account IS NULL AND made_at < ?",
    real - LOOKED_FOR_MS
  );
};

/** Whether a burn has planted something already. */
export const isPlanted = (sql: SqlStorage, signature: string): boolean =>
  sql.exec("SELECT 1 FROM plants WHERE signature = ?", signature).toArray()
    .length > 0;

/** Plants something, for good. */
export const savePlant = (
  sql: SqlStorage,
  plant: Omit<BurnRow, "id">
): void => {
  sql.exec(
    "INSERT INTO plants (kind, bed, signature, coins, real_at) VALUES (?, ?, ?, ?, ?)",
    plant.kind,
    plant.bed,
    plant.signature,
    plant.coins,
    plant.real_at
  );
};

/** The latest burns, newest first. */
export const latestBurns = (sql: SqlStorage, most: number): BurnRow[] =>
  sql
    .exec<BurnRow>(
      "SELECT id, kind, bed, signature, coins, real_at FROM plants ORDER BY id DESC LIMIT ?",
      most
    )
    .toArray();

/** How many coins have been burned for what is planted, all together. */
export const coinsBurned = (sql: SqlStorage): number =>
  sql
    .exec<{ coins: number }>(
      "SELECT COALESCE(SUM(coins), 0) AS coins FROM plants"
    )
    .one().coins;
