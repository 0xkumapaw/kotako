import { describe, expect, it } from "bun:test";

import { MeshLambertMaterial } from "three";

import { createShoal, place } from "../../../src/client/scene/fish.ts";
import { grownBy, holderParty } from "../../../src/client/scene/holder-fish.ts";
import type { Coat } from "../../../src/client/scene/holder-fish.ts";
import { HOLDER_GOLD } from "../../../src/client/scene/palette.ts";
import { partyFor } from "../../../src/client/scene/visitors.ts";
import type { VisitorFish } from "../../../src/world/fish.ts";
import { HOLDER_KINDS } from "../../../src/world/holder.ts";
import type { HolderKind } from "../../../src/world/holder.ts";

const COAT: Coat = {
  back: [0.1, 0.2, 0.3],
  belly: [0.8, 0.8, 0.8],
  dark: [0.05, 0.1, 0.15],
  other: [0.6, 0.2, 0.2],
  pale: [0.9, 0.9, 1],
};

const PLAIN = {
  back: COAT.back,
  belly: COAT.belly,
  deep: 0.4,
  long: 0.5,
  wide: 0.16,
};

/** The numbers of every corner of a holder's fish, and how many are gold. */
const drawn = (kind: HolderKind, age: number) => {
  const shoal = createShoal(new MeshLambertMaterial(), [
    holderParty({ age, kind }, COAT, PLAIN),
  ]);

  const colours = shoal.mesh.geometry.getAttribute("color");
  let gold = 0;

  for (let corner = 0; corner < colours.count; corner += 1) {
    const off = Math.hypot(
      colours.getX(corner) - HOLDER_GOLD[0],
      colours.getY(corner) - HOLDER_GOLD[1],
      colours.getZ(corner) - HOLDER_GOLD[2]
    );

    gold += off < 0.001 ? 1 : 0;
  }

  return { gold, shoal };
};

describe("a holder's fish", () => {
  it("is a build of its own for each kind", () => {
    const corners = HOLDER_KINDS.map(
      (kind) => drawn(kind, 0).shoal.positions.length
    );

    expect(corners.every((count) => count > 0)).toBeTruthy();
    expect(new Set(corners).size).toBeGreaterThan(2);
  });

  it("has no gold to begin with, and more of it as it gets older", () => {
    for (const kind of HOLDER_KINDS) {
      const [young = 0, week = 0, , old = 0] = [0, 1, 2, 3].map(
        (age) => drawn(kind, age).gold
      );

      expect(young).toBe(0);
      expect(week).toBeGreaterThan(0);
      expect(old).toBeGreaterThan(week);
    }

    expect(grownBy(3)).toBeGreaterThan(grownBy(0));
  });

  it("beats its wings, where it has them", () => {
    const { shoal } = drawn("manta", 0);
    const [manta] = shoal.drawn;

    if (!manta) {
      throw new Error("There is no manta.");
    }

    const tipAt = (stroke: number): number => {
      place(
        manta,
        {
          at: { x: 400, y: 300 },
          heading: 0,
          lift: 0,
          pitch: 0,
          size: 1,
          stroke,
        },
        shoal.positions
      );

      const heights = shoal.positions.filter((_, index) => index % 3 === 1);

      return Math.max(...heights);
    };

    expect(tipAt(Math.PI / 2 + 1)).toBeGreaterThan(tipAt(Math.PI + 1));
  });

  it("is the plain fish for a visitor who holds nothing", () => {
    const fish: VisitorFish = {
      follows: false,
      from: { x: 0, y: 0 },
      gesture: null,
      holder: null,
      hue: 0.4,
      id: "one",
      pattern: 1,
      rise: { at: 0, from: 0, to: 0 },
      setOff: 0,
      to: { x: 0, y: 0 },
    };

    expect(partyFor(fish).look.band).toBeDefined();
    expect(
      partyFor({ ...fish, holder: { age: 0, kind: "whale_shark" } }).look.long
    ).toBe(2);
  });
});
