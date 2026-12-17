import type { PlantKind } from "../../world/plants.ts";
import { BURNS, PLANT_NAMES } from "../../world/plants.ts";
import type { Json } from "../json.ts";
import { isList, isNumber, isObject, isText } from "../json.ts";
import { addressBytes } from "../solana/address.ts";
import { COIN_PROGRAMS, burnCoins, writeMemo } from "../solana/tokens.ts";
import { unsignedFor } from "../solana/transaction.ts";
import type { Rpc } from "./coin.ts";

/**
 * A burn of the reef's coin, for something to be planted. The reef makes it
 * ready, and the holder's own wallet signs it, pays for it and sends it: the
 * reef can burn nothing of anyone's, and sends nothing here.
 *
 * Nothing a page says of a burn is believed. Each is made with the name of
 * its order written in it, and the reef looks for that name among what the
 * wallet has done, reads the transaction, and plants only once Solana has
 * settled it for good with the right number of the right coin burned.
 */

/** What an order for a burn is written down as, for a wallet to show. */
export const memoFor = (kind: PlantKind, order: string): string =>
  `Kotako's reef: burned to plant a ${PLANT_NAMES[kind][0]}. Order ${order}`;

/** What is under a name in something that may not be an object at all. */
const under = (
  value: Json | undefined,
  ...names: string[]
): Json | undefined => {
  let found = value;

  for (const name of names) {
    found = isObject(found) ? found[name] : undefined;
  }

  return found;
};

const listIn = (value: Json | undefined): Json[] =>
  isList(value) ? value : [];

const WHOLE = /^\d+$/u;

/** A count of the smallest parts of a coin, as Solana writes one. */
const partsOf = (value: Json | undefined): bigint =>
  isText(value) && WHOLE.test(value) ? BigInt(value) : 0n;

const isCoinProgram = (value: Json | undefined): value is string =>
  isText(value) && COIN_PROGRAMS.some((program) => program === value);

/** One account a wallet has of the coin. */
interface Account {
  address: string;
  program: string;
  parts: bigint;
  decimals: number;
}

const readAccount = (value: Json): Account[] => {
  const address = under(value, "pubkey");
  const program = under(value, "account", "owner");

  const held = under(value, "account", "data", "parsed", "info", "tokenAmount");

  const decimals = under(held, "decimals");

  return isText(address) &&
    addressBytes(address) !== null &&
    isCoinProgram(program) &&
    isNumber(decimals)
    ? [{ address, decimals, parts: partsOf(under(held, "amount")), program }]
    : [];
};

/** So many whole coins in the smallest parts there are of them. */
const inParts = (coins: number, decimals: number): bigint =>
  BigInt(coins) * 10n ** BigInt(decimals);

/** What a burn is for: which coin, whose, for what and by which order. */
export interface Order {
  id: string;
  kind: PlantKind;
  mint: string;
  wallet: string;
}

/** A burn ready for its wallet, or why none could be made ready. */
export type BurnReady =
  | {
      ok: true;
      /** The account it is burned out of, or the largest of them. */
      account: string;
      /** The whole transaction in base 64, not signed. */
      wire: string;
    }
  | { ok: false; why: "few" | "unread" };

/**
 * Makes a burn ready for a wallet to sign. It is taken from the wallet's
 * largest account of the coin, and from the next where that is not enough.
 */
export const prepareBurn = async (
  rpc: Rpc,
  { id, kind, mint, wallet }: Order
): Promise<BurnReady> => {
  const [held, latest] = await Promise.all([
    rpc("getTokenAccountsByOwner", [
      wallet,
      { mint },
      { encoding: "jsonParsed" },
    ]),
    rpc("getLatestBlockhash", [{ commitment: "confirmed" }]),
  ]);

  const blockhash = under(latest, "value", "blockhash");

  if (!isText(blockhash)) {
    return { ok: false, why: "unread" };
  }

  const accounts = listIn(under(held, "value"))
    .flatMap(readAccount)
    .toSorted((one, other) => Number(other.parts - one.parts));

  const [largest] = accounts;

  if (largest === undefined) {
    return { ok: false, why: "few" };
  }

  let wanted = inParts(BURNS[kind], largest.decimals);

  const burns = accounts.flatMap(({ address, decimals, parts, program }) => {
    const taken = parts < wanted ? parts : wanted;
    wanted -= taken;

    return taken === 0n
      ? []
      : [
          burnCoins({
            account: address,
            decimals,
            mint,
            parts: taken,
            program,
            wallet,
          }),
        ];
  });

  return wanted > 0n
    ? { ok: false, why: "few" }
    : {
        account: largest.address,
        ok: true,
        wire: unsignedFor(
          wallet,
          [...burns, writeMemo(memoFor(kind, id))],
          blockhash
        ),
      };
};

/** Some of the coin one thing done in a transaction burned, if it did. */
interface Burned {
  parts: bigint;
  decimals: number;
}

const readBurn = (
  done: Json,
  { mint, wallet }: Pick<Order, "mint" | "wallet">
): Burned[] => {
  const info = under(done, "parsed", "info");
  const decimals = under(info, "tokenAmount", "decimals");

  return isCoinProgram(under(done, "programId")) &&
    under(done, "parsed", "type") === "burnChecked" &&
    under(info, "mint") === mint &&
    under(info, "authority") === wallet &&
    isNumber(decimals)
    ? [{ decimals, parts: partsOf(under(info, "tokenAmount", "amount")) }]
    : [];
};

/**
 * Whether a transaction, as Solana gives it read out, did what an order was
 * for: it went through, it has the order written in it, and the wallet
 * burned at least as much of the coin as what it plants takes.
 */
export const didBurn = (transaction: Json, order: Order): boolean => {
  const meta = under(transaction, "meta");

  const done = listIn(
    under(transaction, "transaction", "message", "instructions")
  );

  const memo = memoFor(order.kind, order.id);
  const written = done.some((each) => under(each, "parsed") === memo);

  // What says nothing of how it went is not taken to have gone well.
  if (!isObject(meta) || meta.err !== null || !written) {
    return false;
  }

  const burns = done.flatMap((each) => readBurn(each, order));
  const [first] = burns;
  const parts = burns.reduce((sum, each) => sum + each.parts, 0n);

  return (
    first !== undefined && parts >= inParts(BURNS[order.kind], first.decimals)
  );
};

/** How many of the latest things done with an account are looked through. */
const LOOKED_THROUGH = 100;

/**
 * Looks for the burn an order was for, among what was done with the account
 * it was to come out of, and gives the name it goes by on Solana. Null if it
 * is not there, or not settled for good yet. It throws if Solana will not
 * say.
 */
export const findBurn = async (
  rpc: Rpc,
  order: Order & { account: string }
): Promise<string | null> => {
  const settled = { commitment: "finalized" };

  const signatures = listIn(
    await rpc("getSignaturesForAddress", [
      order.account,
      { ...settled, limit: LOOKED_THROUGH },
    ])
  ).flatMap((each) => {
    const memo = under(each, "memo");
    const signature = under(each, "signature");

    return isText(memo) && memo.includes(order.id) && isText(signature)
      ? [signature]
      : [];
  });

  for (const signature of signatures) {
    // oxlint-disable-next-line no-await-in-loop -- the first that is right is the one, and there is hardly ever another.
    const transaction = await rpc("getTransaction", [
      signature,
      {
        ...settled,
        encoding: "jsonParsed",
        maxSupportedTransactionVersion: 1,
      },
    ]);

    if (didBurn(transaction, order)) {
      return signature;
    }
  }

  return null;
};
