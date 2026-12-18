import type { PocketPage, PocketTrade } from "../world/pages.ts";
import type { BuySize } from "../world/wares.ts";
import { SIZE_SHARES, shellNameOf, tidyShellName } from "../world/wares.ts";
import type { Priced } from "./jobs/market.ts";
import type { Ware } from "./jobs/scan.ts";
import { LAMPORTS_A_SOL } from "./jobs/shell.ts";
import type { PocketSeen } from "./mind/observation.ts";

/**
 * Kotako's pocket: what it holds to swap with the turtle, and the rules a
 * swap is held to. The mind chooses which shell, how much of the pocket,
 * and where it would let go. Everything else is settled here, by rule:
 * which shells there are, how much a swap may come to, how many there may
 * be in a day, and when the turtle takes a shell back unasked. Nothing a
 * visitor or Kotako writes changes any of it.
 *
 * Kotako is told of sand dollars and shells. A sand dollar is one SOL and a
 * shell is a coin, and the mind is told neither.
 */

/** How the pocket is run: for practice, where nothing is really swapped. */
export type PocketMode = "practice";

export interface PocketSettings {
  mode: PocketMode;
  /** What the pocket begins with, in lamports. There is never any more. */
  seed: number;
  /** The reef's key for the market, if it has one. */
  key: string | null;
}

/** The most a pocket may be begun with, in SOL: a guard against a slip. */
const SEED_MOST = 100;

/**
 * The settings for the pocket, or null on a reef with none: one where it is
 * not turned on, or is given nothing to begin with.
 */
export const readPocketSettings = (
  mode: string | undefined,
  sol: string | undefined,
  key: string | undefined
): PocketSettings | null => {
  const seed = Number(
    sol === undefined || sol.trim() === "" ? Number.NaN : sol
  );

  if (mode !== "practice" || !(seed > 0) || seed > SEED_MOST) {
    return null;
  }

  return {
    key: key === undefined || key.trim() === "" ? null : key.trim(),
    mode,
    seed: Math.round(seed * LAMPORTS_A_SOL),
  };
};

/** How many shells Kotako can hold at once: one to an arm. */
export const ARMS = 8;

/** How many swaps Kotako may ask the turtle for in a day. */
export const TRADES_A_DAY = 4;

/** The most of the pocket that may be in one shell, from 0 to 1. */
export const SHELL_SHARE_MOST = SIZE_SHARES.full;

/**
 * How far over that a shell may run before a buy of it is turned down: a
 * shell bought as a full share is a hair over it the moment its price
 * ticks up, and that is no reason to say so.
 */
const SHARE_SLACK = 1.02;

/**
 * How little of what it began with a pocket may come to before it buys no
 * more, from 0 to 1. Below it Kotako may still sell.
 */
export const STOP_SHARE = 0.2;

/** How often what Kotako holds is priced, in real milliseconds. */
export const PRICES_EVERY_MS = 2 * 60 * 1000;

/** How often the turtle's shells are found afresh, in real milliseconds. */
export const SCAN_EVERY_MS = 10 * 60 * 1000;

/**
 * How long a swap that was asked for may wait to be made, in real
 * milliseconds. One that has waited longer, with the market out of reach,
 * is not made at all: what it was asked at is no longer what it would get.
 */
export const TRADE_KEPT_MS = 10 * 60 * 1000;

/** How often what the pocket is worth is written down for its line. */
export const WORTH_EVERY_MS = 60 * 60 * 1000;

/** A shell Kotako holds. */
export interface Holding {
  /** The coin it is. */
  mint: string;
  /** What Kotako knows it as. */
  shell: string;
  /** Its ticker, for the page, where that is plain enough to show. */
  symbol: string | null;
  decimals: number;
  /** How much of it there is, in its smallest unit. */
  raw: string;
  /** What was paid for it in all, in lamports. */
  cost: number;
  /** How far under what was paid the turtle takes it back, in percent. */
  floor: number;
  /** How far over what was paid is enough, in percent. */
  target: number;
  /** When it was first bought, in real milliseconds. */
  boughtAt: number;
  /** What it was worth when it was last priced, in lamports. */
  worth: number;
}

/** A shell the turtle carries, with what Kotako knows it as. */
export interface Carried extends Ware {
  shell: string;
}

export interface PocketState {
  /** The sand dollars not in any shell, in lamports. */
  lamports: number;
  holdings: Holding[];
  wares: Carried[];
  /** What SOL was worth when it was last priced, in dollars. */
  solUsd: number;
  /** When the turtle's shells were last found, in real milliseconds. */
  scannedAt: number;
  /** When what is held was last priced. */
  pricedAt: number;
  /** When what the pocket is worth was last written down. */
  worthAt: number;
}

/** A pocket with what it begins with, and nothing done with it yet. */
export const newPocket = (seed: number): PocketState => ({
  holdings: [],
  lamports: seed,
  pricedAt: 0,
  scannedAt: 0,
  solUsd: 0,
  wares: [],
  worthAt: 0,
});

/** Everything the pocket comes to, in lamports. */
export const worthOf = ({ holdings, lamports }: PocketState): number =>
  lamports + holdings.reduce((sum, { worth }) => sum + worth, 0);

/** The shell Kotako holds by a name, however the name was written. */
export const heldAs = (state: PocketState, shell: string): Holding | null =>
  state.holdings.find((held) => held.shell === tidyShellName(shell)) ?? null;

/** The shell the turtle carries by a name, however the name was written. */
export const carriedAs = (state: PocketState, shell: string): Carried | null =>
  state.wares.find((ware) => ware.shell === tidyShellName(shell)) ?? null;

/**
 * Gives each thing the scan found the name Kotako knows it by. A thing
 * Kotako holds, or that the turtle carried last time, keeps its name. A new
 * one is named from its address, and moves along a name at a time while the
 * one it comes to is taken: Kotako has to be able to tell any two apart.
 */
export const nameWares = (
  state: PocketState,
  wares: readonly Ware[]
): Carried[] => {
  const known = new Map<string, string>(
    [...state.wares, ...state.holdings].map(({ mint, shell }) => [mint, shell])
  );

  const taken = new Set(state.holdings.map(({ shell }) => shell));
  const named: Carried[] = [];

  // What already has a name is given it first, so that nothing new takes it.
  for (const ware of wares) {
    const shell = known.get(ware.mint);

    if (shell !== undefined) {
      taken.add(shell);
    }
  }

  for (const ware of wares) {
    let shell = known.get(ware.mint);
    let turn = 0;

    while (shell === undefined) {
      const tried = shellNameOf(ware.mint, turn);

      if (taken.has(tried)) {
        turn += 1;
      } else {
        shell = tried;
        taken.add(tried);
      }
    }

    named.push({ ...ware, shell });
  }

  return named;
};

/** What a buy of a size comes to just now, in lamports. */
export const buyLamports = (state: PocketState, size: BuySize): number =>
  Math.floor(worthOf(state) * SIZE_SHARES[size]);

export interface BuyAsk {
  shell: string;
  size: BuySize;
}

/** What Kotako is told when the day's swaps are used up. */
const NO_MORE_TODAY =
  "The turtle has done all its swapping with you for today.";

/**
 * Why Kotako cannot buy a shell just now, or null if it can. It is told to
 * Kotako as how things are, in the turtle's terms.
 */
export const whyNotBuy = (
  state: PocketState,
  settings: PocketSettings,
  { shell, size }: BuyAsk,
  tradesToday: number
): string | null => {
  const ware = carriedAs(state, shell);

  if (ware === null) {
    return `The turtle has no shell called "${tidyShellName(shell)}" just now.`;
  }

  if (tradesToday >= TRADES_A_DAY) {
    return NO_MORE_TODAY;
  }

  const worth = worthOf(state);

  if (worth < settings.seed * STOP_SHARE) {
    return "Your pocket is too light to buy with any more. You can still sell what you hold.";
  }

  const held = state.holdings.find(({ mint }) => mint === ware.mint);

  if (held === undefined && state.holdings.length >= ARMS) {
    return "You have a shell in every arm. Let one go before you take another.";
  }

  const spend = buyLamports(state, size);

  // A first buy of a shell is never more than a full share. More of one
  // that is held may be.
  if (
    held !== undefined &&
    held.worth + spend > worth * SHELL_SHARE_MOST * SHARE_SLACK
  ) {
    return `You hold about as much ${ware.shell} as one shell should take of your pocket. Buy smaller, or leave it.`;
  }

  return spend > state.lamports
    ? "You have not that many sand dollars loose. Sell something first, or buy smaller."
    : null;
};

/** Why Kotako cannot sell a shell just now, or null if it can. */
export const whyNotSell = (
  state: PocketState,
  shell: string,
  tradesToday: number
): string | null => {
  if (heldAs(state, shell) === null) {
    return `You hold no shell called "${tidyShellName(shell)}".`;
  }

  return tradesToday >= TRADES_A_DAY ? NO_MORE_TODAY : null;
};

/** A buy that was made: what was given, and what came back for it. */
export interface Bought {
  ware: Pick<Carried, "decimals" | "mint" | "shell" | "symbol">;
  /** The sand dollars given, in lamports. */
  lamports: number;
  /** How much of the shell came back, in its smallest unit. */
  raw: string;
  floor: number;
  target: number;
  /** When, in real milliseconds. */
  at: number;
}

/**
 * The pocket after a buy. More of a shell Kotako already holds is put with
 * the rest, at what it all cost, and the floor and target are the new ones:
 * they are Kotako's latest word on it.
 */
export const afterBuy = (
  state: PocketState,
  { at, floor, lamports, raw, target, ware }: Bought
): PocketState => {
  const before = state.holdings.find(({ mint }) => mint === ware.mint);

  const holding: Holding = {
    boughtAt: before?.boughtAt ?? at,
    cost: (before?.cost ?? 0) + lamports,
    decimals: ware.decimals,
    floor,
    mint: ware.mint,
    raw: (BigInt(before?.raw ?? "0") + BigInt(raw)).toString(),
    shell: ware.shell,
    symbol: ware.symbol,
    target,
    // Until it is next priced, it is worth what was given for it.
    worth: (before?.worth ?? 0) + lamports,
  };

  return {
    ...state,
    holdings: [
      ...state.holdings.filter(({ mint }) => mint !== ware.mint),
      holding,
    ],
    lamports: state.lamports - lamports,
  };
};

/** The pocket after a shell is sold, all of it, for some sand dollars. */
export const afterSale = (
  state: PocketState,
  mint: string,
  lamports: number
): PocketState => ({
  ...state,
  holdings: state.holdings.filter((held) => held.mint !== mint),
  lamports: state.lamports + lamports,
});

const TEN = 10;

/**
 * The pocket with each shell priced afresh. A shell the market gave no
 * price for keeps the worth it had, and with no price for SOL nothing can
 * be priced at all.
 */
export const priced = (
  state: PocketState,
  prices: ReadonlyMap<string, Priced>,
  solUsd: number | null,
  at: number
): PocketState => {
  if (solUsd === null) {
    return state;
  }

  return {
    ...state,
    holdings: state.holdings.map((held) => {
      const price = prices.get(held.mint);

      return price === undefined
        ? held
        : {
            ...held,
            worth: Math.round(
              (Number(held.raw) / TEN ** price.decimals) *
                (price.usd / solUsd) *
                LAMPORTS_A_SOL
            ),
          };
    }),
    pricedAt: at,
    solUsd,
  };
};

const PERCENT = 100;

/** How a shell has done since it was bought, in percent of what it cost. */
export const gainOf = ({ cost, worth }: Pick<Holding, "cost" | "worth">) =>
  cost > 0 ? (worth / cost - 1) * PERCENT : 0;

/** Why the turtle takes a shell back without being asked. */
export type ExitCause = "floor" | "target";

export interface Exit {
  holding: Holding;
  cause: ExitCause;
}

/**
 * The shells that have reached the floor or the target Kotako set, as they
 * were last priced. The turtle takes each back, whether or not Kotako is
 * there or awake.
 */
export const exitsDue = (state: PocketState): Exit[] =>
  state.holdings.flatMap((holding): Exit[] => {
    // Counted in whole lamports, so that a shell exactly at its floor is at it.
    const { cost, floor, target, worth } = holding;

    if (worth * PERCENT <= cost * (PERCENT - floor)) {
      return [{ cause: "floor", holding }];
    }

    return worth * PERCENT >= cost * (PERCENT + target)
      ? [{ cause: "target", holding }]
      : [];
  });

const SAND_DOLLAR_PLACES = 3;

/** Some lamports as sand dollars, to a few places and no further. */
export const sandDollars = (lamports: number): number =>
  Number((lamports / LAMPORTS_A_SOL).toFixed(SAND_DOLLAR_PLACES));

/** Some dollars as sand dollars, in whole ones, at what SOL is worth. */
export const inSandDollars = (usd: number, solUsd: number): number =>
  solUsd > 0 ? Math.round(usd / solUsd) : 0;

/** Which way round a swap is. */
export type TradeSide = "buy" | "sell";

/** What a swap came of: Kotako asking for it, or a floor or target reached. */
export type TradeCause = "asked" | ExitCause;

/** Why a swap that was asked for was not made. */
export type TradeTrouble = "dear" | "unmade";

/** A swap as it is told once it is over, whichever way it went. */
export interface TradeTold {
  side: TradeSide;
  cause: TradeCause;
  shell: string;
  /** The sand dollars given or got, in lamports. Null if it was not made. */
  lamports: number | null;
  /** For a sale that was made, what the shell had cost, in lamports. */
  cost: number | null;
  floor: number | null;
  target: number | null;
  trouble: TradeTrouble | null;
}

/** What is told of a swap: what anyone saw, and what only Kotako is told. */
export interface TradeNews {
  text: string;
  aside?: string;
}

/** What Kotako is told of how a shell did, once it is sold. */
const outcomeOf = (lamports: number, cost: number): string => {
  const paid = `It cost you ${sandDollars(cost)}`;
  const gain = sandDollars(Math.abs(lamports - cost));

  if (gain === 0) {
    return `${paid}, so you came out even.`;
  }

  return lamports > cost
    ? `${paid}, so you came out ${gain} ahead.`
    : `${paid}, so you came out ${gain} behind.`;
};

/** What is told of a swap that was not made. */
const TROUBLES: Readonly<Record<TradeTrouble, (shell: string) => string>> = {
  dear: (shell) =>
    `The turtle wanted too much for the ${shell}, and nothing changed hands.`,
  unmade: (shell) =>
    `The turtle could not make the swap for the ${shell}, and nothing changed hands.`,
};

/**
 * What is told of a swap once it is over. It is the world's telling of what
 * happened, as anything else that happens is told. What Kotako makes of it
 * is Kotako's own.
 */
export const newsOfTrade = (trade: TradeTold): TradeNews => {
  const { cause, cost, floor, lamports, shell, side, target, trouble } = trade;

  if (trouble !== null || lamports === null) {
    return { text: TROUBLES[trouble ?? "unmade"](shell) };
  }

  const got = sandDollars(lamports);

  if (side === "buy") {
    return {
      aside: `The turtle will take it back if it falls ${floor ?? 0}% under that or climbs ${target ?? 0}% over it.`,
      text: `Kotako gave the turtle ${got} sand dollars for the ${shell}.`,
    };
  }

  const aside = outcomeOf(lamports, cost ?? lamports);

  if (cause === "asked") {
    return {
      aside,
      text: `Kotako gave the turtle back the ${shell} for ${got} sand dollars.`,
    };
  }

  return {
    aside,
    text:
      cause === "floor"
        ? `The ${shell} Kotako held fell to its floor, and the turtle took it back for ${got} sand dollars.`
        : `The ${shell} Kotako held reached its target, and the turtle took it back for ${got} sand dollars.`,
  };
};

/** One swap as it is kept. */
// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
export type TradeRow = {
  id: number;
  day: number;
  at: number;
  real_at: number;
  side: TradeSide;
  cause: TradeCause;
  mint: string;
  shell: string;
  symbol: string | null;
  decimals: number;
  why: string | null;
  size: BuySize | null;
  floor: number | null;
  target: number | null;
  status: "waiting" | "made" | "failed";
  lamports: number | null;
  raw: string | null;
  cost: number | null;
  trouble: TradeTrouble | null;
  /** 1 if it was made for practice, with nothing really swapped. */
  practice: number;
  signature: string | null;
  done_at: number | null;
};

/** What all the swaps that were made come to. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type TradeTotals = {
  /** How many swaps have been made in all, either way round. */
  made: number;
  /** What every shell sold came to over what it cost, in lamports. */
  realised: number;
  /** How many shells were sold for more than they cost, and for less. */
  wins: number;
  losses: number;
};

/** What the pocket came to at a moment, as it is kept. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type WorthRow = { real_at: number; lamports: number };

/** A swap as it is told once it is over, from how it is kept. */
export const tradeToldOf = (row: TradeRow): TradeTold => ({
  cause: row.cause,
  cost: row.cost,
  floor: row.floor,
  lamports: row.status === "made" ? row.lamports : null,
  shell: row.shell,
  side: row.side,
  target: row.target,
  trouble: row.trouble,
});

/** How many of the latest swaps the page lists. */
export const TRADES_SHOWN = 50;

/** How many points of the pocket's worth the page draws its line from. */
export const WORTH_SHOWN = 24 * 30;

const inSol = (lamports: number): number => lamports / LAMPORTS_A_SOL;

const tradeOf = (row: TradeRow): PocketTrade => {
  const made = row.status === "made";

  return {
    at: row.done_at ?? row.real_at,
    cause: row.cause,
    coins:
      made && row.raw !== null ? Number(row.raw) / TEN ** row.decimals : null,
    cost: made && row.cost !== null ? inSol(row.cost) : null,
    floor: row.floor,
    id: row.id,
    made,
    mint: row.mint,
    practice: row.practice === 1,
    shell: row.shell,
    side: row.side,
    signature: row.signature,
    sol: made && row.lamports !== null ? inSol(row.lamports) : null,
    symbol: row.symbol,
    target: row.target,
    why: row.why,
  };
};

export interface PocketKept {
  state: PocketState;
  trades: readonly TradeRow[];
  totals: TradeTotals;
  line: readonly WorthRow[];
}

/**
 * The pocket for anyone to read: what it holds, what it has come to, and
 * every swap with Kotako's own reason for it. Here a shell is shown as the
 * coin it is, which Kotako is never told.
 */
export const pageOf = (
  settings: PocketSettings,
  { line, state, totals, trades }: PocketKept
): PocketPage => ({
  carried: state.wares.map(({ mint, shell, symbol }) => ({
    mint,
    shell,
    symbol,
  })),
  held: state.holdings.map((held) => ({
    boughtAt: held.boughtAt,
    cost: inSol(held.cost),
    floor: held.floor,
    mint: held.mint,
    shell: held.shell,
    symbol: held.symbol,
    target: held.target,
    worth: inSol(held.worth),
  })),
  line: line.map((point) => ({
    at: point.real_at,
    worth: inSol(point.lamports),
  })),
  losses: totals.losses,
  made: totals.made,
  open: inSol(
    state.holdings.reduce((sum, { cost, worth }) => sum + worth - cost, 0)
  ),
  practice: settings.mode === "practice",
  realised: inSol(totals.realised),
  seed: inSol(settings.seed),
  sol: inSol(state.lamports),
  trades: trades.map(tradeOf),
  wins: totals.wins,
  worth: inSol(worthOf(state)),
});

export interface AtTurtle {
  /** How long until the turtle is back from its turn about, in seconds. */
  readyInSeconds: number;
  /** How many swaps Kotako has asked for today. */
  tradesToday: number;
}

/**
 * The pocket as Kotako is told of it, in sand dollars: what is loose, what
 * is held and, at the Pass, the turtle and what it carries. A shell is told
 * by the name Kotako knows it by and by its figures, and by nothing a
 * stranger wrote: no name of its own, and no ticker.
 */
export const pocketSeen = (
  state: PocketState,
  settings: PocketSettings,
  turtle: AtTurtle | null,
  looked: boolean
): PocketSeen => ({
  held: state.holdings.map(({ cost, floor, shell, target, worth }) => ({
    cost: sandDollars(cost),
    floor,
    shell,
    target,
    worth: sandDollars(worth),
  })),
  looked,
  loose: sandDollars(state.lamports),
  turtle:
    turtle === null
      ? null
      : {
          light: worthOf(state) < settings.seed * STOP_SHARE,
          readyInSeconds: turtle.readyInSeconds,
          sizes: {
            full: sandDollars(buyLamports(state, "full")),
            middle: sandDollars(buyLamports(state, "middle")),
            small: sandDollars(buyLamports(state, "small")),
          },
          tradesLeft: Math.max(0, TRADES_A_DAY - turtle.tradesToday),
          wares: state.wares.map((ware) => ({
            depth: inSandDollars(ware.liquidityUsd, state.solUsd),
            h1: ware.change.h1,
            h24: ware.change.h24,
            h6: ware.change.h6,
            holderChange: ware.holderChange,
            holders: ware.holders,
            netBuyers: ware.netBuyers,
            shell: ware.shell,
            traded: inSandDollars(ware.volumeUsd, state.solUsd),
          })),
        },
  worth: sandDollars(worthOf(state)),
});
