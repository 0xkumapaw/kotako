import { wear } from "../../world/home.ts";
import type { Cloth, Home } from "../../world/home.ts";
import type { Point } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { BED_AT } from "./bed.ts";
import { bedForm, dyed, woven } from "./furnishings.ts";
import type { Ground } from "./ground.ts";
import { METRES_PER_UNIT, toGround } from "./island.ts";
import { beam, box, createForm, quad, triangle } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import {
  CANVAS,
  HULL,
  HULL_DARK,
  RUST,
  SEAWEED_DARK,
  TIMBER,
  TRACK,
  blend,
  shade,
  vary,
} from "./palette.ts";

/**
 * How Kotako keeps the Den: the bed, the rug in front of it and the
 * curtain across its mouth, each woven of the weed Kotako chose for it, and
 * the old sea chest beside the bed that the things it made are kept in.
 * What is soft wears with every night slept on it. Everything here is
 * measured from the middle of the bed, in metres east and south.
 */

/** A spot so far east and south of the middle of the bed, on the map. */
export const nearBed = (east: number, south: number): Point => ({
  x: BED_AT.x + east / METRES_PER_UNIT,
  y: BED_AT.y + south / METRES_PER_UNIT,
});

/** A spot near the bed, on the ground. */
const onFloor = (
  ground: Ground,
  east: number,
  south: number,
  lift = 0
): Vec => {
  const { x, z } = toGround(nearBed(east, south));

  return [x, ground.heightAt(x, z) + lift, z];
};

/** Where the rug lies, in front of the bed, and how big it is. */
export const RUG = { depth: 0.95, east: 0, south: 1.7, wide: 1.75 } as const;
const RUG_STRIPES = 7;
const RUG_ROWS = 5;

/** How far the rug's weed fades towards cream when it is worn right out. */
const RUG_FADES = 0.52;

/** The rug's weave changes within its two darker edges. */
const rug = (form: Form, ground: Ground, home: Home): void => {
  const stripe = RUG.wide / RUG_STRIPES;
  const row = RUG.depth / RUG_ROWS;
  const middle = (RUG_STRIPES - 1) / 2;

  for (let across = 0; across < RUG_STRIPES; across += 1) {
    const edge = across === 0 || across === RUG_STRIPES - 1;
    // It fades most down the middle, where Kotako crawls over it.
    const traffic = 1 - Math.abs(across - middle) / (middle + 1);

    for (let along = 0; along < RUG_ROWS; along += 1) {
      const colour = edge
        ? shade(dyed(home.rug), 0.78)
        : woven(home.rug, across, along);

      box(
        form,
        onFloor(
          ground,
          RUG.east + (across - middle) * stripe,
          RUG.south + (along - (RUG_ROWS - 1) / 2) * row
        ),
        [stripe, 0.025, row],
        blend(colour, CANVAS, RUG_FADES * wear(home) * traffic)
      );
    }
  }
};

/** Where the curtain hangs across the mouth, and how high its line is. */
const MOUTH_SOUTH = 2.5;
const MOUTH_HALF = 1.75;
const LINE_HIGH = 1.6;

/** How many strands across each half of the curtain, and how far down. */
const PLEATS = 6;
const DROPS = 8;

/**
 * One half of the curtain, drawn back to its post and tied there, so that
 * the middle of the mouth is open.
 */
const curtain = (
  form: Form,
  ground: Ground,
  side: number,
  cloth: Cloth
): void => {
  const [, floor] = onFloor(ground, side * MOUTH_HALF, MOUTH_SOUTH);

  const pleat = (column: number, row: number): Vec => {
    const down = row / DROPS;
    // It is gathered in tightest at the tie, below the middle.
    const gather = Math.abs(down - 0.625);
    const width = 0.14 + 0.59 * gather;
    const east = side * (MOUTH_HALF - 0.06 - (column * width) / PLEATS);
    const { x, z } = toGround(nearBed(east, MOUTH_SOUTH));

    return [
      x,
      floor + LINE_HIGH - 0.08 - down * 1.4 - 0.035 * (column % 2),
      z - 0.04 + (column % 2) * 0.075 + gather * 0.06,
    ];
  };

  for (let column = 0; column < PLEATS; column += 1) {
    for (let row = 0; row < DROPS; row += 1) {
      const corners: [Vec, Vec, Vec, Vec] = [
        pleat(column, row),
        pleat(column + 1, row),
        pleat(column + 1, row + 1),
        pleat(column, row + 1),
      ];

      const colour = woven(cloth, Math.floor(column / 2), row);
      // Seen from either side, as a curtain is.
      quad(form, corners, colour);
      quad(form, [corners[3], corners[2], corners[1], corners[0]], colour);
    }
  }

  // The post it hangs from, and the knot of weed that ties it back.
  const foot = onFloor(ground, side * MOUTH_HALF, MOUTH_SOUTH);
  beam(form, foot, [foot[0], foot[1] + LINE_HIGH + 0.1, foot[2]], 0.09, TIMBER);
  box(
    form,
    [foot[0] - side * 0.07, foot[1] + 0.86, foot[2]],
    [0.21, 0.066, 0.14],
    SEAWEED_DARK
  );
};

/** The line across the mouth that the curtain hangs from, sagging a little. */
const line = (form: Form, ground: Ground): void => {
  const [west, east] = [-1, 1].map((side) => {
    const [x, y, z] = onFloor(ground, side * MOUTH_HALF, MOUTH_SOUTH);

    return [x, y + LINE_HIGH, z] satisfies Vec;
  });

  if (west && east) {
    const sag: Vec = [
      (west[0] + east[0]) / 2,
      (west[1] + east[1]) / 2 - 0.12,
      (west[2] + east[2]) / 2,
    ];

    beam(form, west, sag, 0.03, SEAWEED_DARK);
    beam(form, sag, east, 0.03, SEAWEED_DARK);
  }
};

/** How long the track worn up to the rug is, in steps, and how long each is. */
const TRACK_STEPS = 8;
const TRACK_STEP = 0.29;

/**
 * A track worn in the sand up to the rug, as wide as the Den is worn, which
 * follows the lie of the sea floor.
 */
const track = (form: Form, ground: Ground, worn: number): void => {
  const verge = (step: number, side: number): Vec =>
    onFloor(
      ground,
      0.1 + side * worn * (0.33 + 0.11 * hashUnit(step, side)) - 0.08 * step,
      RUG.south + RUG.depth / 2 + step * TRACK_STEP,
      0.018
    );

  for (let step = 0; step < TRACK_STEPS; step += 1) {
    const sand = vary(shade(TRACK, 0.69), hashUnit(12, step), 0.045);
    const a = verge(step, -1);
    const b = verge(step + 1, -1);
    const c = verge(step + 1, 1);
    const d = verge(step, 1);
    triangle(form, a, b, c, sand);
    triangle(form, a, c, d, sand);
  }
};

/** The soft things in the Den, as they are kept and as worn as they are. */
export const denForm = (ground: Ground, home: Home): Form => {
  const worn = wear(home);
  const form = bedForm(ground, home.bed, worn);
  rug(form, ground, home);
  line(form, ground);

  for (const side of [-1, 1]) {
    curtain(form, ground, side, home.curtain);
  }

  if (worn > 0) {
    track(form, ground, worn);
  }

  return form;
};

/** Where the chest stands beside the bed, and which way it is turned. */
export const CHEST = { east: 1.75, south: 0.55, turn: -0.45 } as const;

/** How high the inside of the chest is, where what is on top lies. */
export const CHEST_DEPTH = 0.3;

/**
 * The old sea chest, built about the middle of its foot with its front to
 * the south: planks from the Wreck bound with iron, and its lid raised
 * against the back of it.
 */
export const chestForm = (): Form => {
  const form = createForm();
  box(form, [0, 0, 0], [1.05, CHEST_DEPTH, 0.52], HULL);
  box(form, [0, CHEST_DEPTH, 0], [1.04, 0.025, 0.51], HULL_DARK);
  // The lid, standing up at the back.
  box(form, [0, CHEST_DEPTH + 0.01, -0.24], [1.06, 0.46, 0.065], HULL);

  for (const side of [-1, 1]) {
    box(form, [side * 0.36, 0, 0.26], [0.065, 0.37, 0.018], RUST);
    box(
      form,
      [side * 0.36, CHEST_DEPTH + 0.01, -0.2],
      [0.065, 0.46, 0.018],
      RUST
    );
  }

  box(form, [0, CHEST_DEPTH - 0.01, 0.23], [1.04, 0.08, 0.07], HULL_DARK);
  box(form, [0, CHEST_DEPTH - 0.07, 0.28], [0.12, 0.12, 0.03], RUST);

  return form;
};

/** Where the chest stands, on the ground, and which way it is turned. */
export interface ChestPlace {
  at: Vec;
  turn: number;
}

/** Puts the chest where it stands, with its front to the room. */
export const placeChest = (ground: Ground): ChestPlace => ({
  at: onFloor(ground, CHEST.east, CHEST.south),
  turn: CHEST.turn,
});

/** The rug and the track, as ground the paving keeps clear of. */
export const BARE = {
  east: RUG.east,
  half: RUG.wide / 2 + 0.3,
  north: RUG.south - RUG.depth / 2 - 0.1,
  south: RUG.south + RUG.depth / 2 + TRACK_STEPS * TRACK_STEP + 0.3,
} as const;

/** Whether a spot on the map is on the bare ground of the rug or the track. */
export const isBare = (point: Point): boolean => {
  const east = (point.x - BED_AT.x) * METRES_PER_UNIT - BARE.east;
  const south = (point.y - BED_AT.y) * METRES_PER_UNIT;

  return Math.abs(east) < BARE.half && south > BARE.north && south < BARE.south;
};
