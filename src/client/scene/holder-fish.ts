import type { HolderKind, HolderLook } from "../../world/holder.ts";
import { fishForm, girthAt } from "./fish.ts";
import type { Look, Party, Rings } from "./fish.ts";
import { add, createForm, facingOut, triangle } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { CATCHLIGHT, EYE, HOLDER_GOLD, shade } from "./palette.ts";
import type { Rgb } from "./palette.ts";

/**
 * The fish that holders of the reef's coin swim as: a fish like any
 * visitor's, a parrotfish, a manta and a whale shark. Each wears its
 * holder's own colour, and shows its age: it grows a little at each, its
 * fins turn gold at the first, it is marked at the second, and at the last
 * its markings are gold as well.
 */

/** The colours a holder's fish is made of, all from its own. */
export interface Coat {
  back: Rgb;
  dark: Rgb;
  belly: Rgb;
  pale: Rgb;
  /** Across the colour wheel from its back. */
  other: Rgb;
}

/** The ages at which a fish's fins turn gold, it is marked, and its marks do. */
const GOLD_FINS = 1;
const MARKED = 2;
const GOLD_MARKS = 3;

/** How much bigger a fish is for each age it has reached. */
const GROWS = 0.08;

export const grownBy = (age: number): number => 1 + GROWS * age;

/** How far over the sand each kind swims beyond the usual, in metres. */
export const SWIMS_HIGHER: Readonly<Record<HolderKind, number>> = {
  manta: 0.5,
  parrotfish: 0.1,
  reef_fish: 0,
  whale_shark: 0.6,
};

/** How far back the camera rides behind each kind, in metres. */
export const RIDES_BACK: Readonly<Record<HolderKind, number>> = {
  manta: 5.6,
  parrotfish: 4.6,
  reef_fish: 3.8,
  whale_shark: 7.2,
};

/** How far ahead of its middle each kind's eyes are, in metres. */
export const NOSES: Readonly<Record<HolderKind, number>> = {
  manta: 1,
  parrotfish: 0.8,
  reef_fish: 0.55,
  whale_shark: 1.7,
};

/** How fast each kind's tail or wings go beside a small fish's: big ones are slow. */
export const STROKES: Readonly<Record<HolderKind, number>> = {
  manta: 0.3,
  parrotfish: 0.8,
  reef_fish: 1,
  whale_shark: 0.35,
};

/** How far out from its middle the gold about each kind goes, in metres. */
export const REACHES: Readonly<Record<HolderKind, number>> = {
  manta: 1.1,
  parrotfish: 0.75,
  reef_fish: 0.6,
  whale_shark: 1.25,
};

const markOf = (age: number, plain: Rgb): Rgb =>
  age >= GOLD_MARKS ? HOLDER_GOLD : plain;

const finsOf = (age: number, plain: Rgb): Rgb =>
  age >= GOLD_FINS ? HOLDER_GOLD : plain;

/** A fish with bands round it, once it is old enough to be marked. */
const marked = (look: Look, age: number, coat: Coat): Look =>
  age >= MARKED ? { ...look, band: markOf(age, coat.dark) } : look;

/** A visitor's own fish, with a holder's age put on it. */
const agedFish = (look: Look, age: number, coat: Coat): Look =>
  marked(
    { ...look, fins: finsOf(age, look.fins ?? shade(look.back, 0.8)) },
    age,
    coat
  );

/** Blunt at the head and deep all along, with a sail of a tail. */
const PARROTFISH: Rings = [
  [-0.32, 0.3, 0.3],
  [-0.14, 0.78, 0.8],
  [0.08, 1, 1],
  [0.28, 0.94, 0.95],
  [0.42, 0.62, 0.7],
  [0.5, 0.26, 0.34],
];

const parrotfish = (age: number, coat: Coat): Look =>
  marked(
    {
      back: coat.back,
      belly: coat.other,
      crest: 1.4,
      deep: 0.44,
      eye: 0.7,
      eyed: true,
      fins: finsOf(age, coat.pale),
      long: 0.9,
      rings: PARROTFISH,
      tail: 1.25,
      wide: 0.24,
    },
    age,
    coat
  );

/** Broad and flat at the head, and drawn out long behind. */
const WHALE_SHARK: Rings = [
  [-0.36, 0.2, 0.18],
  [-0.18, 0.62, 0.55],
  [0.06, 1, 0.92],
  [0.3, 0.9, 1.05],
  [0.46, 0.6, 1],
  [0.5, 0.4, 0.8],
];

const whaleShark = (age: number, coat: Coat): Look => ({
  back: coat.dark,
  belly: coat.belly,
  crest: 1.1,
  deep: 0.24,
  eye: 0.36,
  eyed: true,
  fins: finsOf(age, shade(coat.dark, 0.85)),
  long: 2,
  rings: WHALE_SHARK,
  tail: 1.7,
  wide: 0.3,
});

/** Where its spots are along it, and how far down its back, from 0 to 1. */
const SPOTS_ALONG = [-0.22, -0.12, -0.02, 0.08, 0.18, 0.28, 0.38] as const;
const SPOTS_DOWN = [0.28, 0.66] as const;
const SPOT_LONG = 0.028;
const SPOT_TALL = 0.11;
const SPOT_PROUD = 1.04;

/**
 * The spots of a whale shark, in rows down each side of its back, each a
 * small diamond set just off the skin. Older ones have another row.
 */
const spots = (form: Form, look: Look, age: number, colour: Rgb): void => {
  const rows = age >= MARKED ? [...SPOTS_DOWN, 0.9] : SPOTS_DOWN;

  for (const [row, down] of rows.entries()) {
    for (const along of SPOTS_ALONG) {
      // Every other row is set between the spots of the one before it.
      const middle = along - (row % 2) * 0.05;

      for (const side of [-1, 1]) {
        const at = (forward: number, lower: number): Vec => {
          const [tall, across] = girthAt(WHALE_SHARK, middle + forward);
          const high = ((look.deep * look.long) / 2) * tall;
          const broad = ((look.wide * look.long) / 2) * across;

          return [
            (middle + forward) * look.long,
            high * (1 - down - lower) * SPOT_PROUD + 0.004,
            side * broad * (down + lower) * SPOT_PROUD,
          ];
        };

        const ahead = at(SPOT_LONG, 0);
        const behind = at(-SPOT_LONG, 0);
        const over = at(0, -SPOT_TALL);
        const under = at(0, SPOT_TALL);
        // Which way round its corners go settles which side it is seen from.
        const [first, last] = side > 0 ? [under, over] : [over, under];
        triangle(form, behind, first, ahead, colour);
        triangle(form, behind, ahead, last, colour);
      }
    }
  }
};

/** How long a manta is, nose to the root of its tail, and how far its wings go. */
const MANTA_LONG = 1.2;
const MANTA_WING = 1.05;

/** How far a manta's wings beat. */
const MANTA_FLAPS = 0.26;

/** How big a manta's eyes are, in metres. */
const MANTA_EYE = 0.045;

/** A flat piece that is seen from both of its sides. */
const blade = (form: Form, a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
  triangle(form, a, b, c, colour);
  triangle(form, a, c, b, colour);
};

/** A round dark eye with a speck of light in it, lying on the skin. */
const mantaEye = (form: Form, [x, y, z]: Vec): void => {
  const rim = Array.from({ length: 6 }, (_, corner): Vec => {
    const round = (corner / 6) * Math.PI * 2;

    return [
      x + Math.cos(round) * MANTA_EYE,
      y,
      z + Math.sin(round) * MANTA_EYE,
    ];
  });

  for (const [corner, from] of rim.entries()) {
    blade(form, [x, y, z], from, rim[(corner + 1) % rim.length] ?? from, EYE);
  }

  blade(
    form,
    [x + 0.03, y + 0.008, z],
    [x + 0.01, y + 0.008, z + 0.02],
    [x + 0.005, y + 0.008, z - 0.01],
    CATCHLIGHT
  );
};

/**
 * A manta, its nose towards +x: a flat body with a wing drawn out from each
 * side of it, the two horns by its mouth, and a thin tail behind.
 */
const mantaForm = (age: number, coat: Coat): Form => {
  const body = createForm();
  const nose: Vec = [0.44, 0, 0];
  const root: Vec = [-0.46, 0.01, 0];
  const top: Vec = [0.02, 0.13, 0];
  const under: Vec = [0.04, -0.09, 0];

  for (const side of [-1, 1]) {
    const cheek: Vec = [0.4, 0, side * 0.2];
    const fore: Vec = [0.2, 0.01, side * 0.58];
    const tip: Vec = [-0.16, 0, side * MANTA_WING];
    const aft: Vec = [-0.2, 0.01, side * 0.46];

    for (const [ridge, colour] of [
      [top, coat.back],
      [under, coat.belly],
    ] as const) {
      triangle(body, ridge, nose, cheek, colour);
      triangle(body, ridge, cheek, fore, colour);
      triangle(body, ridge, fore, aft, shade(colour, 0.95));
      triangle(body, ridge, aft, root, colour);
    }

    // Its wings are thin past the body, and are seen from over and under.
    triangle(
      body,
      [fore[0], 0.012, fore[2]],
      [tip[0], 0.004, tip[2]],
      [aft[0], 0.012, aft[2]],
      finsOf(age, coat.dark)
    );
    triangle(
      body,
      [fore[0], -0.012, fore[2]],
      [tip[0], -0.004, tip[2]],
      [aft[0], -0.012, aft[2]],
      coat.belly
    );
  }

  const form = facingOut(body);

  for (const side of [-1, 1]) {
    blade(
      form,
      [0.4, 0, side * 0.2],
      [0.42, 0, side * 0.1],
      [0.6, -0.03, side * 0.15],
      finsOf(age, coat.dark)
    );
    mantaEye(form, [0.33, 0.06, side * 0.22]);

    if (age >= MARKED) {
      // A pale patch on each shoulder, lying just over the skin.
      blade(
        form,
        [0.2, 0.115, side * 0.08],
        [0.22, 0.05, side * 0.4],
        [0.02, 0.085, side * 0.28],
        markOf(age, coat.pale)
      );
    }
  }

  blade(form, root, [-0.4, 0, 0.03], [-1.05, 0.02, 0], coat.dark);

  return form;
};

/** How a holder's fish is built, from its colours and the plain fish it would be. */
export const holderParty = (
  { age, kind }: HolderLook,
  coat: Coat,
  plain: Look
): Party => {
  if (kind === "reef_fish") {
    return { count: 1, look: agedFish(plain, age, coat) };
  }

  if (kind === "parrotfish") {
    return { count: 1, look: parrotfish(age, coat) };
  }

  if (kind === "manta") {
    return {
      count: 1,
      flaps: MANTA_FLAPS,
      form: mantaForm(age, coat),
      look: { ...plain, long: MANTA_LONG },
    };
  }

  const look = whaleShark(age, coat);
  const form = createForm();
  add(form, fishForm(look));
  spots(form, look, age, markOf(age, coat.pale));

  return { count: 1, form, look };
};
