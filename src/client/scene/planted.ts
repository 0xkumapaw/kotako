import { bedAt } from "../../world/plants.ts";
import type { PlantKind, PlantOnReef } from "../../world/plants.ts";
import { hashUnit } from "../../world/random.ts";
import { anemone } from "./anemones.ts";
import type { Ground } from "./ground.ts";
import { toGround } from "./island.ts";
import { add, blob, createForm, placedAt } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { TAU } from "./maths.ts";
import {
  CORAL_ORANGE,
  CORAL_PINK,
  CORAL_VIOLET,
  CORAL_YELLOW,
  STONE_FACE,
  STONE_PALE,
  blend,
  vary,
} from "./palette.ts";
import type { Rgb } from "./palette.ts";
import {
  branchCoral,
  brainCoral,
  clam,
  seaFan,
  tableCoral,
  tubeSponge,
} from "./reef.ts";

/**
 * What holders have planted on the reef. Each stands in its own bed and is
 * there for good, and what it looks like comes from its number alone, so
 * everyone sees the same one.
 */

const COLOURS: readonly Rgb[] = [
  CORAL_PINK,
  CORAL_ORANGE,
  CORAL_VIOLET,
  CORAL_YELLOW,
];

const CORALS = [branchCoral, seaFan, tubeSponge, brainCoral, tableCoral];

/** One of a list, by a number from 0 up to 1. */
const oneOf = <Thing>(things: readonly Thing[], chance: number): Thing[] =>
  things.slice(Math.floor(chance * things.length)).slice(0, 1);

const coral = (seed: number): Form => {
  const form = createForm();

  for (const make of oneOf(CORALS, hashUnit(seed, 601))) {
    for (const colour of oneOf(COLOURS, hashUnit(seed, 602))) {
      add(form, make(seed, colour), placedAt(0, 0, 0));
    }
  }

  return form;
};

/** How big a planted anemone is across its arms, in metres. */
const ANEMONE = 1.15;

const bigAnemone = (seed: number): Form => {
  const form = createForm();
  const { moving, still } = anemone(ANEMONE, "open", seed);
  add(form, still);
  add(form, moving);

  return form;
};

/** How many stones an arch is made of, and how far it reaches, in metres. */
const ARCH_STONES = 11;
const ARCH_HALF = 2.2;
const ARCH_HIGH = 3.1;

/** How many corals have taken to the top of an arch. */
const ON_ARCH = 4;

/** A point so far along the middle of an arch: how far across, and how high. */
const along = (share: number): readonly [number, number] => [
  -Math.cos(share * Math.PI) * ARCH_HALF,
  Math.sin(share * Math.PI) * ARCH_HIGH,
];

/** A rock arch: stones leant together over a way wide enough to swim through. */
const arch = (seed: number): Form => {
  const form = createForm();

  for (let stone = 0; stone < ARCH_STONES; stone += 1) {
    const share = stone / (ARCH_STONES - 1);
    const [x, y] = along(share);
    // Its feet are the stoutest of it.
    const stout = 0.62 + Math.abs(share - 0.5) * 0.5;

    blob(form, [x, y, (hashUnit(seed, stone) - 0.5) * 0.3], {
      colour: (roll) =>
        vary(blend(STONE_FACE, STONE_PALE, y / ARCH_HIGH), roll, 0.07),
      radius: [stout, stout * 0.95, stout * 1.1],
      roughness: 0.2,
      seed: seed * 31 + stone,
    });
  }

  for (let each = 0; each < ON_ARCH; each += 1) {
    const [x, y] = along(0.26 + (each / (ON_ARCH - 1)) * 0.48);
    const turn = hashUnit(seed, each + 40) * TAU;

    for (const colour of oneOf(COLOURS, hashUnit(seed, each + 50))) {
      add(
        form,
        branchCoral(seed * 7 + each, colour),
        placedAt(x, y + 0.45, 0, turn, 0.7)
      );
    }
  }

  return form;
};

/** How much bigger than the reef's own clams a giant one is. */
const GIANT = 1.9;

const giantClam = (seed: number): Form => {
  const form = createForm();
  add(form, clam(seed), placedAt(0, 0, 0, 0, GIANT));

  return form;
};

const MAKES: Readonly<Record<PlantKind, (seed: number) => Form>> = {
  anemone: bigAnemone,
  arch,
  clam: giantClam,
  coral,
};

/** One planted thing, about the middle of its foot, as its number has it. */
export const plantForm = ({ id, kind }: PlantOnReef): Form =>
  MAKES[kind](9000 + id);

/** How far something planted is turned about the upright, by its number. */
const turnOf = (id: number): number => hashUnit(id, 603) * TAU;

/** Everything planted, each set down in its bed, as one form. */
export const buildPlanted = (
  ground: Pick<Ground, "heightAt">,
  plants: readonly PlantOnReef[]
): Form => {
  const form = createForm();

  for (const plant of plants) {
    const bed = bedAt(plant.kind, plant.bed);

    // A page left open may be sent a bed that was added after it was built.
    if (bed !== null) {
      const { x, z } = toGround(bed);
      const height = ground.heightAt(x, z);
      add(form, plantForm(plant), placedAt(x, height, z, turnOf(plant.id)));
    }
  }

  return form;
};

/** How far back the camera stands to look at each kind, in metres. */
const BACK: Readonly<Record<PlantKind, number>> = {
  anemone: 6,
  arch: 14,
  clam: 6,
  coral: 6.5,
};

/** How far over its foot the camera looks at each kind, in metres. */
const MIDDLE: Readonly<Record<PlantKind, number>> = {
  anemone: 0.7,
  arch: 1.6,
  clam: 0.5,
  coral: 0.8,
};

/** How far round from a plant itself is never in its own way, in metres. */
const ROUND_IT: Readonly<Record<PlantKind, number>> = {
  anemone: 1.4,
  arch: 3.3,
  clam: 1.4,
  coral: 1.4,
};

/** How far down the camera looks on something planted, over what is round it. */
export const PLANT_TILT = Math.PI / 10;

/** How far over the ground the camera has to have room to stand, in metres. */
const OVER_GROUND = 0.5;

/**
 * The ways round to stand, from the best: a little to one side of its front
 * or its back, then further round. An arch is seen through from each of the
 * first, and end on from none.
 */
const ROUND: readonly number[] = [
  0.3,
  -0.3,
  Math.PI + 0.3,
  Math.PI - 0.3,
  0.9,
  -0.9,
  Math.PI + 0.9,
  Math.PI - 0.9,
];

/** Where the camera stands to look at something planted. */
export interface PlantView {
  /** What it looks at, in metres. */
  at: Vec;
  /** Which side of it the camera stands on, as an angle on the map. */
  side: number;
  /** How far back it stands, in metres. */
  back: number;
}

/**
 * How to look at something planted: from the first way round that nothing
 * stands in the way of, and from the best of them if something stands in the
 * way of all. `isClear` says whether one point can be seen from another.
 * Null where there is no such bed.
 */
export const viewOfPlant = (
  ground: Pick<Ground, "heightAt">,
  { bed, id, kind }: PlantOnReef,
  isClear: (from: Vec, to: Vec) => boolean
): PlantView | null => {
  const spot = bedAt(kind, bed);

  if (spot === null) {
    return null;
  }

  const { x, z } = toGround(spot);
  const at: Vec = [x, ground.heightAt(x, z) + MIDDLE[kind], z];
  const back = BACK[kind];
  // Its front is the way it was turned as it was set down in its bed.
  const front = Math.PI / 2 - turnOf(id);

  /** A point so far from it, towards where the camera would stand. */
  const towards = (side: number, far: number): Vec => [
    at[0] + Math.cos(PLANT_TILT) * Math.cos(side) * far,
    at[1] + Math.sin(PLANT_TILT) * far,
    at[2] + Math.cos(PLANT_TILT) * Math.sin(side) * far,
  ];

  const sides = ROUND.map((round) => front + round);

  const clear = sides.find((side) => {
    const from = towards(side, back);

    // In the side of a hill there is nothing to be seen from.
    return (
      from[1] > ground.heightAt(from[0], from[2]) + OVER_GROUND &&
      isClear(from, towards(side, ROUND_IT[kind]))
    );
  });

  return { at, back, side: clear ?? front };
};
