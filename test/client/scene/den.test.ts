import { describe, expect, it } from "bun:test";

import {
  BED_AT,
  BED_MIDDLE,
  bedLiftAt,
  dent,
} from "../../../src/client/scene/bed.ts";
import {
  BARE,
  RUG,
  chestForm,
  denForm,
  isBare,
  nearBed,
} from "../../../src/client/scene/den.ts";
import { dyed, woven } from "../../../src/client/scene/furnishings.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import {
  CANVAS,
  WEED_GOLD,
  WEED_GREEN,
} from "../../../src/client/scene/palette.ts";
import { PAVING } from "../../../src/client/scene/paving.ts";
import { FIRST_HOME, WORN_AFTER } from "../../../src/world/home.ts";

const ground = createGround();

/** The colours a form is drawn in, each once. */
const colours = (form: { colours: number[] }): Set<string> => {
  const seen = new Set<string>();

  for (let index = 0; index < form.colours.length; index += 3) {
    seen.add(form.colours.slice(index, index + 3).join(","));
  }

  return seen;
};

describe("the soft things in the Den", () => {
  it("weaves each pattern of weed, with cream between the bands", () => {
    const plain = { colour: "green", pattern: "plain" } as const;
    const banded = { colour: "gold", pattern: "banded" } as const;
    const checked = { colour: "gold", pattern: "woven" } as const;

    expect([0, 1, 2].map((column) => woven(plain, column, 1))).toStrictEqual([
      WEED_GREEN,
      WEED_GREEN,
      WEED_GREEN,
    ]);
    expect([0, 1].map((column) => woven(banded, column, 1))).toStrictEqual([
      WEED_GOLD,
      CANVAS,
    ]);
    expect([0, 1].map((row) => woven(checked, 0, row))).toStrictEqual([
      WEED_GOLD,
      CANVAS,
    ]);
    expect(dyed(banded)).toBe(WEED_GOLD);
  });

  it("draws the Den again for a change of weed, and wears a track in the sand only once it is slept in", () => {
    const fresh = denForm(ground, FIRST_HOME);
    const worn = denForm(ground, { ...FIRST_HOME, rests: WORN_AFTER });

    const gold = denForm(ground, {
      ...FIRST_HOME,
      bed: { colour: "gold", pattern: "plain" },
    });

    expect(worn.positions.length).toBeGreaterThan(fresh.positions.length);
    const before = colours(fresh);
    const goldOnly = [...colours(gold)].filter((colour) => !before.has(colour));

    expect(gold.positions).toHaveLength(fresh.positions.length);
    expect(goldOnly.length).toBeGreaterThan(0);
  });

  it("presses the bed down in the middle with wear, and never at the rim", () => {
    expect(dent(0, 0)).toBe(0);
    expect(dent(0, 1)).toBeCloseTo(0.09);
    expect(dent(1, 1)).toBe(0);
    expect(bedLiftAt(0, 1)).toBeLessThan(bedLiftAt(0));
    expect(bedLiftAt(0)).toBeLessThan(BED_MIDDLE);
  });

  it("builds a chest with its lid up", () => {
    const chest = chestForm();
    const heights = chest.positions.filter((_, index) => index % 3 === 1);

    expect(Math.max(...heights)).toBeGreaterThan(0.7);
  });

  it("keeps the paving off the rug and the track up to it", () => {
    const middle = nearBed(RUG.east, RUG.south);

    expect(isBare(middle)).toBeTrue();
    expect(isBare(BED_AT)).toBeFalse();
    expect(isBare(nearBed(BARE.half + 0.1, RUG.south))).toBeFalse();
    expect(PAVING.some(({ at }) => isBare(at))).toBeFalse();
  });
});
