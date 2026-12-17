import { bedAt } from "../../world/plants.ts";
import type { PlantKind, PlantOnReef } from "../../world/plants.ts";
import { hashUnit } from "../../world/random.ts";
import { anemone } from "./anemones.ts";
import type { Ground } from "./ground.ts";
import { toGround } from "./island.ts";
import { add, blob, createForm, placedAt } from "./kit.ts";
import type { Form } from "./kit.ts";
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
      const turn = hashUnit(plant.id, 603) * TAU;
      add(form, plantForm(plant), placedAt(x, ground.heightAt(x, z), z, turn));
    }
  }

  return form;
};
