import type { PlaceId } from "./map.ts";

/**
 * Where Kotako keeps the things it made at the workbench: set out in the
 * Den and the Wreck, or put away in the sea chest. The spots go by names,
 * which outlast any change to how the places look. Only the viewer knows
 * where each one is drawn.
 */
export const SPOTS = ["bedside", "mouth", "bench", "stern"] as const;

/** The two places things can be set out in. */
export type Room = "den" | "wreck";

export type Spot = (typeof SPOTS)[number];

export const AT_SPOT = {
  bedside: { place: "den", words: "beside the bed of weed in the Den" },
  mouth: { place: "den", words: "just inside the mouth of the Den" },
  bench: { place: "wreck", words: "beside the workbench in the Wreck" },
  stern: { place: "wreck", words: "up by the stern of the Wreck" },
} as const satisfies Record<Spot, { place: Room; words: string }>;

/** Where a thing can be sent: a spot, the chest, or away for good. */
export const DESTINATIONS = [...SPOTS, "store", "discard"] as const;

export type Destination = (typeof DESTINATIONS)[number];

export const isDestination = (name: string): name is Destination =>
  DESTINATIONS.some((to) => name === to);

/** The spots at a place, and none at a place with no room for things. */
export const spotsAt = (place: PlaceId): Spot[] =>
  SPOTS.filter((spot) => AT_SPOT[spot].place === place);

/** Only a finished thing Kotako has heard about can be put out. */
export interface Piece {
  id: number;
  title: string;
  shows: string;
  width: number;
  height: number;
}

/** How a thing that is out is set up. */
export const MOUNTS = ["stand", "weed", "wedge", "prop"] as const;

export type Mount = (typeof MOUNTS)[number];

export const MOUNTED: Record<Mount, string> = {
  prop: "propped against a big shell",
  stand: "on a stand of flat stones",
  wedge: "wedged into a crack in the rock",
  weed: "hanging from a strand of weed",
};

export const isMount = (name: string): name is Mount =>
  MOUNTS.some((mount) => name === mount);

/** The three soft things in the Den that Kotako can change. */
export const FABRICS = ["bed", "rug", "curtain"] as const;

/** The weed they can be made of. */
export const DYES = ["green", "red", "brown", "gold"] as const;

/** How it is laid. */
export const WEAVES = ["plain", "banded", "woven"] as const;

export type Dye = (typeof DYES)[number];

export type Weave = (typeof WEAVES)[number];

export interface Cloth {
  colour: Dye;
  pattern: Weave;
}

export type Fabric = (typeof FABRICS)[number];

export const isFabric = (name: string): name is Fabric =>
  FABRICS.some((part) => name === part);

export const isDye = (name: string): name is Dye =>
  DYES.some((dye) => name === dye);

export const isWeave = (name: string): name is Weave =>
  WEAVES.some((weave) => name === weave);

/** How the Den is kept: what each soft thing is, and how lived in it is. */
export interface Home extends Record<Fabric, Cloth> {
  /** How many sleeps and naps have been had in it. */
  rests: number;
}

export const FIRST_HOME: Home = {
  bed: { colour: "green", pattern: "plain" },
  curtain: { colour: "brown", pattern: "plain" },
  rests: 0,
  rug: { colour: "red", pattern: "banded" },
};

/** How many rests it takes for the Den to look well lived in. */
export const WORN_AFTER = 120;

/** How lived in the Den looks, from 0 to 1. */
export const wear = (home: Home): number =>
  Math.min(1, home.rests / WORN_AFTER);

/** A soft thing's weed, in words. */
export const clothName = ({ colour, pattern }: Cloth): string =>
  pattern === "plain" ? `plain ${colour}` : `${pattern} ${colour} and cream`;

export const describeHomeCloth = (home: Home): string =>
  FABRICS.map((part) => `${part}: ${clothName(home[part])}`).join(", ");

/** Changing the weed of one of the soft things in the Den. */
export interface Decoration extends Cloth {
  type: "decorate";
  part: Fabric;
}

/** Looking through the chest for something in particular. */
export interface Rummage {
  type: "rummage";
  query: string;
}

export interface Displayed extends Piece {
  /** The day of Kotako's life it was set out. Old ones have none. */
  since?: number;
  mount?: Mount;
  spot: Spot;
}

export interface Arrangement {
  type: "arrange";
  mount?: Mount;
  id: number;
  to: Destination;
}

type Change =
  | { ok: true; display: Displayed[]; text: string }
  | { ok: false; reason: string };

const currentMount = (piece?: Displayed): Mount => piece?.mount ?? "stand";

/** Only the things here and what is put away are within reach. */
export const arrange = (
  display: readonly Displayed[],
  stored: readonly Piece[],
  place: PlaceId,
  { id, to, mount }: Arrangement,
  day?: number
): Change => {
  const here = spotsAt(place);

  if (here.length === 0) {
    return {
      ok: false,
      reason: "You can put things out in the Den or the Wreck.",
    };
  }

  const before = display.find((piece) => piece.id === id);
  const piece = before ?? stored.find((item) => item.id === id);

  if (!piece || (before && !here.includes(before.spot))) {
    return {
      ok: false,
      reason: "Choose something here or among the things in your chest.",
    };
  }

  const name = `“${piece.title}”`;
  const rest = display.filter((item) => item.id !== id);

  if (to === "discard") {
    return {
      display: rest,
      ok: true,
      text: `Kotako let go of ${name} for good.`,
    };
  }

  if (to === "store") {
    return before
      ? {
          display: rest,
          ok: true,
          text: `Kotako put ${name} away in the chest.`,
        }
      : { ok: false, reason: "That is already in the chest." };
  }

  if (!here.includes(to)) {
    return {
      ok: false,
      reason: "Put it in the chest first and go over there to set it out.",
    };
  }

  const style = mount ?? currentMount(before);
  const sameSpot = before?.spot === to;

  if (sameSpot && currentMount(before) === style) {
    return { ok: false, reason: "That is already there." };
  }

  const other = rest.find((item) => item.spot === to);
  const moved = before && !sameSpot ? "moved" : "set";
  const how = style === "stand" ? "" : ` ${MOUNTED[style]}`;
  const away = other ? ` and put “${other.title}” in the chest` : "";

  return {
    display: [
      ...rest.filter((item) => item.spot !== to),
      {
        ...piece,
        mount: style,
        since: sameSpot ? before.since : day,
        spot: to,
      },
    ],
    ok: true,
    text: `Kotako ${moved} ${name}${how} ${AT_SPOT[to].words}${away}.`,
  };
};
