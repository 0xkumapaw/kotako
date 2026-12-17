import { BEDS } from "./beds.ts";
import type { PlaceId, Point } from "./map.ts";
import { PLACES, PLACE_IDS } from "./map.ts";

/**
 * What a holder of the reef's coin can plant on the reef by burning some of
 * it. A burn is for good, and so is what it plants: everyone who watches
 * sees it from then on.
 *
 * Kotako is told none of it, as it is told nothing of the coin.
 */

/** What may be planted, from the least burned for it to the most. */
export const PLANT_KINDS = ["coral", "anemone", "clam", "arch"] as const;

export type PlantKind = (typeof PLANT_KINDS)[number];

/** Whether a word from outside names something that can be planted. */
export const isPlantKind = (value: string): value is PlantKind =>
  PLANT_KINDS.some((kind) => kind === value);

/** How many coins are burned for each kind. */
export const BURNS: Readonly<Record<PlantKind, number>> = {
  anemone: 50_000,
  arch: 1_000_000,
  clam: 250_000,
  coral: 10_000,
};

/** What each kind is called, for one of it and for more. */
export const PLANT_NAMES: Readonly<
  Record<PlantKind, readonly [one: string, more: string]>
> = {
  anemone: ["sea anemone", "sea anemones"],
  arch: ["rock arch", "rock arches"],
  clam: ["giant clam", "giant clams"],
  coral: ["coral", "corals"],
};

/** Something planted, as everyone watching is sent it. */
export interface PlantOnReef {
  /** How many had been planted when it was, itself among them. It sets its looks. */
  id: number;
  kind: PlantKind;
  /** Which of the beds for its kind it is in. */
  bed: number;
}

/** Where a bed is on the map, or null if there is no such bed. */
export const bedAt = (kind: PlantKind, bed: number): Point | null =>
  BEDS[kind][bed] ?? null;

/** How many beds there are for a kind, taken or not. */
export const bedsFor = (kind: PlantKind): number => BEDS[kind].length;

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** The bed nearest to a point that nothing is planted in, or null if there is none. */
export const nearestBed = (
  kind: PlantKind,
  taken: ReadonlySet<number>,
  point: Point
): number | null => {
  let nearest: number | null = null;
  let least = Number.POSITIVE_INFINITY;

  for (const [bed, at] of BEDS[kind].entries()) {
    const off = apart(at, point);

    if (!taken.has(bed) && off < least) {
      nearest = bed;
      least = off;
    }
  }

  return nearest;
};

/** The place a point on the map is nearest to. */
export const placeNear = (point: Point): PlaceId => {
  let nearest: PlaceId = "den";

  for (const id of PLACE_IDS) {
    if (apart(PLACES[id], point) < apart(PLACES[nearest], point)) {
      nearest = id;
    }
  }

  return nearest;
};

/** What goes between a page and the reef about planting, both ways. */
export const PLANT_MESSAGE = "kotako:plant";

/** What a page may ask: to plant something. */
export interface PlantAsk {
  do: "plant";
  plant: PlantKind;
}

/** Sent to one viewer: how their planting stands. */
export interface PlantMessage {
  type: typeof PLANT_MESSAGE;
  /**
   * A burn for their wallet to sign and send, or null. `wallet` is the
   * account it is for, and `wire` is the whole of it in base 64, not signed.
   */
  sign: { wallet: string; wire: string } | null;
  /** What has come up, and the place it is nearest to, or null. */
  planted: { kind: PlantKind; place: PlaceId } | null;
  /** Why what was asked could not be done, if it could not. */
  why: string | null;
}
