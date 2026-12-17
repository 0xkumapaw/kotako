import { BufferAttribute, BufferGeometry, Mesh } from "three";
import type { Material } from "three";

import type { Calf, CalfKind, WaterId } from "../../world/calf.ts";
import { advanceCalf, calfWhereAt } from "../../world/calf.ts";
import { face } from "./fish.ts";
import { toGround } from "./island.ts";
import { add, blob, createForm, facingOut, loft, triangle } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { CALF_AT, CALF_SPOT } from "./layout.ts";
import { TAU, clamp, mix, smoothstep } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  CATCHLIGHT,
  EYE,
  WHALE_BACK,
  WHALE_BACK_DEEP,
  WHALE_BELLY,
  WHALE_BLUSH,
  WHALE_GROOVE,
  shade,
} from "./palette.ts";

/**
 * The whale that goes by over the reef, and the calf that keeps at its side.
 * It is a round, soft thing: a blue back, a belly the cream of a shell with
 * a groove down each side of it, a small dark eye over the corner of a mouth
 * that turns up, and pink in its cheek. It swims a slow figure of eight high
 * over the whole reef, so that it comes by over the middle every few
 * minutes and over each end in turn, and the water it is seen through hides
 * it when it is far off, as it does everything. A round is a whole number
 * of them to the day, so that it is where it was at the same hour tomorrow.
 *
 * The calf has a life of its own (`src/world/calf.ts`), and is drawn where
 * that has it: at her side, down at the edge of the Drop-off turned to where
 * Kotako sits, up at the top of the water, or out over the deep, and on its
 * way between them.
 *
 * Both of them are one mesh, and every corner of it is moved each frame, as
 * the fish are: that is how the tail beats and the flippers row.
 */

/** How long the whale is, and its calf, nose to flukes, in metres. */
export const WHALE_LONG = 10;
export const CALF_LONG = 4.4;

/** How long one round of the reef takes it, in seconds. */
export const WHALE_ROUND = 300;

/** How far east and west of the reef's middle its round goes, and north and south. */
const ROUND_ACROSS = 74;
const ROUND_DOWN = 40;

/** How high its middle swims, and how far it rises and falls about that. */
const ROUND_HIGH = 9;
const ROUND_SWELL = 1.2;

/** How many times it rises and falls in a round. */
const SWELLS = 3;

/** One of the two of them, at a time. Lengths are in metres. */
export interface Whale {
  /** Where its middle is, in the scene. */
  at: Vec;
  /** The way it swims, as an angle on the map: 0 is east, and it turns south. */
  heading: number;
  /** How far its nose is up or down, and how far it leans into its turn. */
  pitch: number;
  roll: number;
  /** How long it is. */
  long: number;
  /** How far through its stroke it is, as an angle. */
  stroke: number;
}

/** Which of the two a whale is. */
export const WHALES = ["mother", "calf"] as const;

export type WhaleName = (typeof WHALES)[number];

/** How fast each of them beats its tail, as an angle a second. */
const BEAT: Readonly<Record<WhaleName, number>> = { calf: 1.9, mother: 1.05 };

/**
 * Where the calf keeps beside its mother: this far behind her on the round,
 * in seconds, this far out to her side and this far below her.
 */
const CALF_BEHIND = 1.5;
const CALF_ASIDE = 3.6;
const CALF_BELOW = 1.5;

/** How far the calf wanders from its place, and how slowly. */
const CALF_STRAYS = 0.7;
const CALF_WANDER = 0.23;

/** Where the round is at a time. It is a figure of eight, lying east to west. */
const roundAt = (seconds: number): Vec => {
  const turn = (seconds / WHALE_ROUND) * TAU;

  return [
    Math.sin(turn) * ROUND_ACROSS,
    ROUND_HIGH + Math.sin(turn * SWELLS) * ROUND_SWELL,
    Math.sin(turn * 2) * ROUND_DOWN,
  ];
};

/** How far ahead it is looked for, to tell which way it is going. */
const AHEAD = 0.5;

/** How far it leans for how fast it turns, and the most that it leans. */
const LEAN = 4;
const MOST_LEAN = 0.3;

const headingAt = (seconds: number): number => {
  const [x, , z] = roundAt(seconds);
  const [nextX, , nextZ] = roundAt(seconds + AHEAD);

  return Math.atan2(nextZ - z, nextX - x);
};

/** The shortest turn from one way to another. */
const turned = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** One of the two on the round: the whale, or the calf at her side. */
const besideAt = (who: WhaleName, round: number, seconds: number): Whale => {
  const calf = who === "calf";
  const when = calf ? round - CALF_BEHIND : round;
  const [x, y, z] = roundAt(when);
  const [aheadX, aheadY, aheadZ] = roundAt(when + AHEAD);
  const heading = headingAt(when);
  const turning = turned(heading, headingAt(when + AHEAD)) / AHEAD;

  const aside = calf
    ? CALF_ASIDE + Math.sin(seconds * CALF_WANDER) * CALF_STRAYS
    : 0;

  const below = calf
    ? CALF_BELOW + Math.sin(seconds * CALF_WANDER * 1.7) * CALF_STRAYS
    : 0;

  return {
    at: [
      x - Math.sin(heading) * aside,
      y - below,
      z + Math.cos(heading) * aside,
    ],
    heading,
    long: calf ? CALF_LONG : WHALE_LONG,
    pitch: Math.atan2(aheadY - y, Math.hypot(aheadX - x, aheadZ - z)),
    roll: clamp(turning * LEAN, -MOST_LEAN, MOST_LEAN),
    stroke: seconds * BEAT[who],
  };
};

/**
 * Where the calf hangs about when it is down at the Drop-off: over the
 * slope beside the top of the reef, a little above where Kotako writes to
 * it from, and near enough to read a line of ink.
 */
const HOVER = toGround(CALF_AT);
const HOVER_HIGH = 8.6;

/** Where Kotako writes to it from, which is what it is turned towards. */
const READER = toGround(CALF_SPOT.at);
const HOVER_HEADING = Math.atan2(READER.z - HOVER.z, READER.x - HOVER.x);

/** How far it drifts about that spot, and how far it turns its head about. */
const HOVER_DRIFTS = 0.7;
const HOVER_LOOKS = 0.3;

/** The calf as it is down at the Drop-off, at a time on the scene's clock. */
const hovering = (seconds: number): Whale => ({
  at: [
    HOVER.x + Math.sin(seconds * 0.21) * HOVER_DRIFTS,
    HOVER_HIGH + Math.sin(seconds * 0.33) * HOVER_DRIFTS * 0.5,
    HOVER.z + Math.cos(seconds * 0.17) * HOVER_DRIFTS,
  ],
  heading: HOVER_HEADING + Math.sin(seconds * 0.13) * HOVER_LOOKS,
  long: CALF_LONG,
  pitch: Math.sin(seconds * 0.33) * 0.07,
  roll: Math.sin(seconds * 0.19) * 0.05,
  stroke: seconds * BEAT.calf,
});

/** A water the calf goes round and round in: where, how wide and how fast. */
interface Round {
  /** The middle of it, in the scene. */
  middle: Vec;
  /** How far out from the middle it goes round, in metres. */
  wide: number;
  /** How fast it goes round, as an angle a second. */
  turns: number;
}

/**
 * The top of the water, which is high over the middle of the reef, and the
 * deep, which is out past the Drop-off to the north where the floor falls
 * away.
 */
const SURFACE: Round = { middle: [2, 15.5, -16], turns: 0.1, wide: 3.2 };
const DEEP: Round = { middle: [66, -1, -62], turns: 0.08, wide: 4 };

/** How far it rolls over as it plays, as an angle a second, and how it bobs. */
const PLAY_ROLLS = 1.3;
const PLAY_BOBS = 0.9;

/** How far down a dive takes it, and how far its nose goes down with it. */
const DIVE_DOWN = 2.4;
const DIVE_NOSE = 0.5;

/** The calf going round one of those waters, at a time on the scene's clock. */
const rounding = ({ middle, turns, wide }: Round, seconds: number): Whale => {
  const turn = seconds * turns;

  return {
    at: [
      middle[0] + Math.cos(turn) * wide,
      middle[1] + Math.sin(seconds * 0.27) * 0.4,
      middle[2] + Math.sin(turn) * wide,
    ],
    heading: turn + TAU / 4,
    long: CALF_LONG,
    pitch: Math.sin(seconds * 0.27 + 1.2) * 0.06,
    roll: MOST_LEAN * 0.6,
    stroke: seconds * BEAT.calf,
  };
};

/** The calf at the top of the water: going round, and rolling when it plays. */
const atSurface = (seconds: number, kind: CalfKind): Whale => {
  const there = rounding(SURFACE, seconds);

  if (kind !== "play") {
    return there;
  }

  const bob = Math.sin(seconds * PLAY_BOBS);

  return {
    ...there,
    at: [there.at[0], there.at[1] + bob * 0.8, there.at[2]],
    pitch: Math.cos(seconds * PLAY_BOBS) * 0.35,
    roll: seconds * PLAY_ROLLS,
  };
};

/** The calf out in the deep: going round, and down and up again on a dive. */
const inDeep = (seconds: number, kind: CalfKind): Whale => {
  const there = rounding(DEEP, seconds);

  if (kind !== "dive") {
    return there;
  }

  const down = (1 - Math.cos(seconds * 0.35)) / 2;

  return {
    ...there,
    at: [there.at[0], there.at[1] - down * DIVE_DOWN, there.at[2]],
    pitch: -Math.sin(seconds * 0.35) * DIVE_NOSE,
  };
};

/** Where the calf is among its waters, and what it is at. */
export interface CalfPose {
  from: WaterId;
  to: WaterId;
  /** How far along from the one to the other, from 0 to 1. */
  along: number;
  kind: CalfKind;
}

/** The calf at its mother's side with nothing on, as it is where none is told. */
export const AT_MOTHER: CalfPose = {
  along: 1,
  from: "mother",
  kind: "idle",
  to: "mother",
};

/**
 * How the calf is to be drawn at a moment, from the calf as the reef last
 * sent it. A reef that sent none has it at its mother's side.
 */
export const calfPoseAt = (
  sent: { calf: Calf } | undefined,
  now: number
): CalfPose => {
  if (sent === undefined) {
    return AT_MOTHER;
  }

  const current = advanceCalf(sent.calf, now).calf;

  return { ...calfWhereAt(current, now), kind: current.doing.kind };
};

/**
 * How far down at the edge of the Drop-off the calf is, from 0 anywhere
 * else to 1 there, which is how well it is heard from the reef.
 */
export const calfDown = ({ along, from, to }: CalfPose): number => {
  const share = smoothstep(along);

  return (to === "edge" ? share : 0) + (from === "edge" ? 1 - share : 0);
};

/**
 * How well the calf is heard, from 0 to 1: as well as it is down at the
 * edge, and wherever it is while it is the one followed.
 */
export const calfHeard = (pose: CalfPose, followed: boolean): number =>
  followed ? 1 : calfDown(pose);

/** The calf as it is in one of its waters. */
const inWater = (
  water: WaterId,
  round: number,
  seconds: number,
  kind: CalfKind
): Whale => {
  if (water === "edge") {
    return hovering(seconds);
  }

  if (water === "surface") {
    return atSurface(seconds, kind);
  }

  return water === "deep"
    ? inDeep(seconds, kind)
    : besideAt("calf", round, seconds);
};

/** The steepest it noses up or down on its way from one water to another. */
const STEEPEST = 0.6;

/**
 * Where one of the two is, and how it is turned. `round` is how far into its
 * round the whale is, in seconds, and `seconds` the time its tail beats to
 * and its calf wanders by, which is the same unless it is given. `pose` is
 * where the calf is among its waters, which its mother never leaves hers
 * for. On its way between two of them it swims nose first along the line
 * from the one to the other.
 */
export const whaleAt = (
  who: WhaleName,
  round: number,
  seconds = round,
  pose: CalfPose = AT_MOTHER
): Whale => {
  if (who !== "calf") {
    return besideAt(who, round, seconds);
  }

  const there = inWater(pose.to, round, seconds, pose.kind);

  if (pose.from === pose.to || pose.along >= 1) {
    return there;
  }

  const here = inWater(pose.from, round, seconds, "swimming");
  const share = smoothstep(pose.along);
  // How much of it is the swim itself: none at either end, all in the middle.
  const under = Math.sin(share * Math.PI);
  const east = there.at[0] - here.at[0];
  const up = there.at[1] - here.at[1];
  const south = there.at[2] - here.at[2];
  const settled = here.heading + turned(here.heading, there.heading) * share;
  const climb = Math.atan2(up, Math.hypot(east, south));

  return {
    at: [
      mix(here.at[0], there.at[0], share),
      mix(here.at[1], there.at[1], share),
      mix(here.at[2], there.at[2], share),
    ],
    heading: settled + turned(settled, Math.atan2(south, east)) * under,
    long: CALF_LONG,
    pitch:
      mix(here.pitch, there.pitch, share) * (1 - under) +
      clamp(climb, -STEEPEST, STEEPEST) * under,
    roll: mix(here.roll, there.roll, share) * (1 - under),
    // Its tail beats as it always does, so that it never skips on the way.
    stroke: seconds * BEAT.calf,
  };
};

/**
 * The whale's body from its tail to its nose, for a whale one metre long:
 * how far along it each ring is, how far the ring reaches up and to the
 * side, and how far its middle is above the line through the whale.
 */
const RINGS: readonly (readonly [
  along: number,
  high: number,
  wide: number,
  lifted: number,
])[] = [
  [-0.47, 0.028, 0.024, 0.03],
  [-0.37, 0.056, 0.048, 0.024],
  [-0.24, 0.105, 0.098, 0.012],
  [-0.09, 0.155, 0.16, 0.002],
  [0.08, 0.185, 0.195, -0.004],
  [0.24, 0.188, 0.198, -0.006],
  [0.37, 0.165, 0.176, -0.004],
  [0.455, 0.118, 0.13, 0],
  [0.5, 0.045, 0.055, 0.004],
];

/** How many sides the body has, going round it. */
const SIDES = 10;

/** The rings in front of this one have the grooves of its throat. */
const THROAT_FROM = 2;

/** Where on the body's skin a spot is, by how far along and how far round. */
const skin = (along: number, round: number, proud = 1): Vec => {
  let ring: readonly [number, number, number] = [0, 0, 0];

  for (const [index, [from, high, wide, lifted]] of RINGS.entries()) {
    const [to, highTo, wideTo, liftedTo] = RINGS[index + 1] ?? [
      from,
      high,
      wide,
      lifted,
    ];

    if (along >= from && along <= to) {
      const share = to === from ? 0 : (along - from) / (to - from);
      ring = [
        mix(high, highTo, share),
        mix(wide, wideTo, share),
        mix(lifted, liftedTo, share),
      ];
    }
  }

  return [
    along,
    ring[2] + Math.cos(round) * ring[0] * proud,
    Math.sin(round) * ring[1] * proud,
  ];
};

/** An angle round the body, given in degrees down from the top of its back. */
const down = (degrees: number): number => (degrees / 360) * TAU;

/**
 * How much lighter than its colours its belly is drawn. It is lit only by
 * what comes up off the sand, which is little, and it is the pale of it
 * that is seen from underneath.
 */
const BELLY_LIT = 1.4;
const BELLY = shade(WHALE_BELLY, BELLY_LIT);
const GROOVE = shade(WHALE_GROOVE, BELLY_LIT);

/**
 * The colour of a facet of the body, by its ring and its side. The top of
 * the back is the deepest blue, the flanks down to the middle are blue, and
 * what is under that is the belly, with a groove down each side of it from
 * the chin back.
 */
const skinColour = (ring: number, side: number): Rgb => {
  // Side 9 is the facet along the top, and side 4 the one along the bottom.
  const fromTop = Math.min(side + 1, SIDES - 1 - side);

  if (fromTop === 0) {
    return WHALE_BACK_DEEP;
  }

  if (fromTop <= 2) {
    return WHALE_BACK;
  }

  return fromTop === 4 && ring >= THROAT_FROM ? GROOVE : BELLY;
};

/**
 * A flat piece that is one colour from above and another from below, such
 * as a flipper: blue as the back is, and pale underneath.
 */
const blade = (into: Form, a: Vec, b: Vec, c: Vec): void => {
  // Which way round its corners go seen from above settles which is which.
  const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  const [over, under] = up > 0 ? [WHALE_BACK, BELLY] : [BELLY, WHALE_BACK];

  triangle(into, a, b, c, over);
  triangle(into, a, c, b, under);
};

/** A flat piece that is the same colour from both sides. */
const patch = (into: Form, a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
  triangle(into, a, b, c, colour);
  triangle(into, a, c, b, colour);
};

/** How far off the skin what is drawn on it stands, as a share of its girth. */
const PROUD = 1.035;

/** Where the eye is: how far along the whale, and how far round from its back. */
const EYE_ALONG = 0.335;
const EYE_ROUND = 74;

/** The mouth, from the chin back to its corner, which turns up under the eye. */
const MOUTH: readonly (readonly [along: number, round: number])[] = [
  [0.492, 97],
  [0.46, 102],
  [0.425, 104],
  [0.39, 102],
  [0.365, 96],
  [0.35, 88],
];

/** How wide the line of the mouth is, as an angle round the body. */
const LIP = 3.2;

/** The eye, the mouth, and the pink in its cheek, on one side of its head. */
const cheek = (form: Form, side: 1 | -1): void => {
  const dark = shade(WHALE_BACK_DEEP, 0.42);

  for (const [index, [along, round]] of MOUTH.entries()) {
    const next = MOUTH[index + 1];

    if (next) {
      const a = skin(along, side * down(round - LIP), PROUD);
      const b = skin(along, side * down(round + LIP), PROUD);
      const c = skin(next[0], side * down(next[1] + LIP), PROUD);
      const d = skin(next[0], side * down(next[1] - LIP), PROUD);

      patch(form, a, b, c, dark);
      patch(form, a, c, d, dark);
    }
  }

  const eye = createForm();
  const [x, y, z] = skin(EYE_ALONG, side * down(EYE_ROUND));

  blob(eye, [x, y, z], {
    colour: () => EYE,
    radius: [0.025, 0.028, 0.014],
    roughness: 0,
    seed: 5,
  });

  add(form, facingOut(eye));

  // The light in its eye, up and forward of the middle of it.
  patch(
    form,
    [x + 0.02, y + 0.012, z + side * 0.016],
    [x + 0.004, y + 0.022, z + side * 0.017],
    [x + 0.006, y + 0.003, z + side * 0.017],
    CATCHLIGHT
  );

  // The pink of its cheek, under the eye and behind the corner of its mouth.
  const blush = (along: number, round: number): Vec =>
    skin(along, side * down(round), PROUD);

  patch(form, blush(0.32, 90), blush(0.29, 98), blush(0.262, 90), WHALE_BLUSH);
  patch(form, blush(0.32, 90), blush(0.262, 90), blush(0.291, 83), WHALE_BLUSH);
};

/** How far out from the whale's middle a flipper's tip is, and its flukes'. */
const FLIPPER_TIP = 0.36;
const FLUKE_TIP = 0.21;

/** One whale a metre long, its nose towards +x and its middle at the origin. */
export const whaleForm = (): Form => {
  const body = createForm();

  loft(
    body,
    RINGS.map(([along]) =>
      Array.from({ length: SIDES }, (_, side): Vec =>
        skin(along, ((side + 0.5) / SIDES) * TAU)
      )
    ),
    { end: WHALE_BACK, side: skinColour, start: WHALE_BACK }
  );

  const form = facingOut(body);

  // The little fin on its back.
  const [, ridge] = skin(-0.2, 0);

  patch(
    form,
    [-0.13, ridge + 0.012, 0],
    [-0.27, ridge - 0.012, 0],
    [-0.25, ridge + 0.05, 0],
    WHALE_BACK_DEEP
  );

  for (const side of [1, -1] as const) {
    cheek(form, side);

    // A flipper: a paddle out from low on its side, swept back.
    const front = skin(0.25, side * down(120), 0.9);
    const back = skin(0.12, side * down(120), 0.9);
    const elbow: Vec = [0.15, -0.16, side * 0.3];
    const tip: Vec = [0, -0.21, side * FLIPPER_TIP];

    blade(form, front, elbow, back);
    blade(form, elbow, tip, back);

    // Half of its flukes: out from the end of its tail, and swept back too.
    const root: Vec = [-0.44, 0.03, 0];
    const notch: Vec = [-0.515, 0.03, 0];
    const lead: Vec = [-0.47, 0.03, side * 0.11];
    const end: Vec = [-0.575, 0.03, side * FLUKE_TIP];

    blade(form, root, lead, notch);
    blade(form, lead, end, notch);
  }

  return form;
};

/** How far the flukes beat up and down, as a share of the whale's length. */
const BEATS = 0.075;

/** How far down the body the beat has got by the flukes, as an angle. */
const WAVE = 1.7;

/** How far the tips of its flippers row, as a share of its length. */
const ROWS = 0.05;

/** How far its whole body rises and falls with each beat. */
const HEAVES = 0.012;

/** Behind this far along it, nothing out at the side is a flipper. */
const FLIPPERS_FROM = -0.1;

/** How far out the body itself reaches, past which is flipper. */
const BODY_WIDE = 0.2;

/** A whale in the mesh: which of them it is, and where its numbers begin. */
interface Drawn {
  who: WhaleName;
  from: number;
}

/**
 * Writes one whale into the mesh: its tail bent to its beat, its flippers
 * rowed, and the whole of it turned and set where it is.
 */
export const place = (
  still: Float32Array,
  from: number,
  { at, heading, long, pitch, roll, stroke }: Whale,
  positions: Float32Array
): void => {
  const nose = Math.sin(pitch);
  const level = Math.cos(pitch);
  const south = Math.sin(heading);
  const east = Math.cos(heading);
  const tipped = Math.sin(roll);
  const upright = Math.cos(roll);
  const heave = Math.sin(stroke - 0.6) * HEAVES;

  for (let corner = 0; corner < still.length; corner += 3) {
    const along = still[corner] ?? 0;
    const side = still[corner + 2] ?? 0;
    // The beat grows from nothing at its middle to its whole reach at the flukes.
    const back = clamp(-along / 0.575, 0, 1);

    const rowed =
      along > FLIPPERS_FROM
        ? clamp((Math.abs(side) - BODY_WIDE) / (FLIPPER_TIP - BODY_WIDE), 0, 1)
        : 0;

    const high =
      (still[corner + 1] ?? 0) +
      heave +
      BEATS * back * back * Math.sin(stroke - back * WAVE) +
      ROWS * rowed * Math.sin(stroke - 1.1);

    // Leant into its turn, about the line through it from nose to tail.
    const up = high * upright - side * tipped;
    const out = (high * tipped + side * upright) * long;
    const forward = (along * level - up * nose) * long;
    const index = from + corner;

    positions[index] = at[0] + forward * east - out * south;
    positions[index + 1] = at[1] + (along * nose + up * level) * long;
    positions[index + 2] = at[2] + forward * south + out * east;
  }
};

/** How many seconds there are in an hour. */
const SECONDS_AN_HOUR = 3600;

/** Where the two of them are, at an hour of the reef's clock: the mother first. */
export const whalesAt = (
  seconds: number,
  hour: number,
  pose: CalfPose = AT_MOTHER
): Whale[] =>
  WHALES.map((who) => whaleAt(who, hour * SECONDS_AN_HOUR, seconds, pose));

export interface Whales {
  mesh: Mesh;
  /**
   * Moves the two of them on. Where it is on its round comes from the hour
   * on the reef's clock, so that everyone watching a reef sees its whale in
   * the same water, as they see Kotako in the same place. Its tail beats to
   * the scene's own clock. `pose` is where the calf is among its waters.
   * What it gives back is the calf as it was drawn, for a camera to follow.
   */
  update: (seconds: number, hour: number, pose?: CalfPose) => Whale;
}

/** Builds the whale and its calf. */
export const createWhales = (material: Material): Whales => {
  const form = whaleForm();
  const still = new Float32Array(form.positions);

  const drawn: Drawn[] = WHALES.map((who, index) => ({
    from: index * still.length,
    who,
  }));

  const positions = new Float32Array(still.length * drawn.length);
  const normals = new Float32Array(positions.length);
  const geometry = new BufferGeometry();
  const placed = new BufferAttribute(positions, 3);
  const facing = new BufferAttribute(normals, 3);
  geometry.setAttribute("position", placed);
  geometry.setAttribute("normal", facing);
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(drawn.flatMap(() => form.colours)), 3)
  );

  const mesh = new Mesh(geometry, material);
  // It is always somewhere over the reef, so it is never left out.
  mesh.frustumCulled = false;
  mesh.castShadow = true;

  const update = (seconds: number, hour: number, pose = AT_MOTHER): Whale => {
    const round = hour * SECONDS_AN_HOUR;
    let calf = whaleAt("calf", round, seconds, pose);

    for (const { from, who } of drawn) {
      const whale = whaleAt(who, round, seconds, pose);
      place(still, from, whale, positions);
      calf = who === "calf" ? whale : calf;
    }

    face(positions, normals);
    placed.needsUpdate = true;
    facing.needsUpdate = true;

    return calf;
  };

  return { mesh, update };
};
