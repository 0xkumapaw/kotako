import type { Point } from "../world/map.ts";
import type { PlantsPage } from "../world/pages.ts";
import type { PlantAsk, PlantKind, PlantOnReef } from "../world/plants.ts";
import {
  PLANT_KINDS,
  PLANT_MESSAGE,
  PLANT_NAMES,
  bedsFor,
  isPlantKind,
  nearestBed,
} from "../world/plants.ts";
import { spendingDayStart } from "./budget.ts";
import { isText, readRecord } from "./json.ts";

/**
 * What the server makes of planting: what a page asked, how much room there
 * is, and how long an order for a burn is held and looked for.
 *
 * Coins that are burned are gone, so a burn that went through is always
 * planted, however late it is found and whatever has filled up since. All
 * of the limits are on what is asked for before anything is burned.
 */

/** Whether a reef lets holders plant, by its setting. */
export const isPlanting = (setting: string | undefined): boolean =>
  setting === "on";

/**
 * How long a burn is looked for often, in real time. What the wallet is given
 * to sign is good for about a minute and a half, and Solana takes a little
 * while after that to settle it.
 */
export const SOON_FOR_MS = 3 * 60 * 1000;

/** How often a burn is looked for in that time, and after it. */
export const LOOK_SOON_MS = 5000;
export const LOOK_LATER_MS = 10 * 60 * 1000;

/**
 * How long a burn is looked for before its order is let go. A wallet can be
 * left open on the question and answered much later.
 */
export const LOOKED_FOR_MS = 24 * 60 * 60 * 1000;

/** How many orders one wallet may have at a time whose burn has not been found. */
export const ORDERS_AT_ONCE = 10;

/** How many burns the reef's record lists: the latest of them. */
export const BURNS_SHOWN = 50;

/** What a page asked about planting, or null for anything else. */
export const readPlantAsk = (text: string): PlantAsk | null => {
  const asked = readRecord(text);

  if (asked === null || asked.type !== PLANT_MESSAGE) {
    return null;
  }

  const { do: what, plant } = asked;

  return what === "plant" && isText(plant) && isPlantKind(plant)
    ? { do: "plant", plant }
    : null;
};

/** How many there are of each kind of something. */
export type Tally = Readonly<Partial<Record<PlantKind, number>>>;

/** How much there is of everything that says what may be planted. */
export interface Room {
  /** Everything there is on the reef already. */
  planted: Tally;
  /** Every order whose burn is still being looked for. */
  looking: Tally;
}

/**
 * How many more of a kind there is room for. There is always a bed kept for
 * every order that may yet come to something, so that no burn is left with
 * nowhere to go.
 */
export const leftOf = (kind: PlantKind, { looking, planted }: Room): number =>
  Math.max(0, bedsFor(kind) - (planted[kind] ?? 0) - (looking[kind] ?? 0));

/** How many more of every kind there is room for. */
export const leftIn = (room: Room): PlantsPage["left"] => ({
  anemone: leftOf("anemone", room),
  arch: leftOf("arch", room),
  clam: leftOf("clam", room),
  coral: leftOf("coral", room),
});

/** How many there are of each kind in a list of kinds. */
export const tally = (kinds: readonly PlantKind[]): Tally =>
  Object.fromEntries(
    PLANT_KINDS.map((kind) => [
      kind,
      kinds.filter((each) => each === kind).length,
    ])
  );

/** The bed something goes in: the free one nearest to where its holder's fish was. */
export const bedFor = (
  kind: PlantKind,
  plants: readonly PlantOnReef[],
  near: Point
): number | null =>
  nearestBed(
    kind,
    new Set(plants.flatMap((each) => (each.kind === kind ? [each.bed] : []))),
    near
  );

/** Why something cannot be planted, as its holder is told. */
export const PLANT_REFUSALS = {
  few: "Your wallet has too little of the coin for that.",
  often:
    "You have asked for a good many and not burned for them. Try again tomorrow.",
  soon: "Give it a few seconds, and try again.",
  unread: "The reef could not reach Solana just now. Nothing was burned.",
} as const;

/** What a holder is told when every bed for a kind is taken. */
export const tellFull = (kind: PlantKind): string =>
  `There is no room for more ${PLANT_NAMES[kind][1]} on the reef.`;

/** One burn as it is kept. */
// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
export type BurnRow = {
  id: number;
  kind: PlantKind;
  bed: number;
  signature: string;
  coins: number;
  real_at: number;
};

/** A burn as anyone may read of it: by its day, and not the hour. */
export const burnSeen = ({
  bed,
  coins,
  id,
  kind,
  real_at: at,
  signature,
}: BurnRow): PlantsPage["burns"][number] => ({
  bed,
  coins,
  day: spendingDayStart(at),
  id,
  kind,
  signature,
});
