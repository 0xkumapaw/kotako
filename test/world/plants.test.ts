import { describe, expect, it } from "bun:test";

import { MAP_HEIGHT, MAP_WIDTH, PLACES } from "../../src/world/map.ts";
import {
  BURNS,
  PLANT_KINDS,
  bedAt,
  bedsFor,
  isPlantKind,
  nearestBed,
  placeNear,
} from "../../src/world/plants.ts";

describe("what can be planted", () => {
  it("is dearer the fewer beds there are for it", () => {
    const prices = PLANT_KINDS.map((kind) => BURNS[kind]);
    const room = PLANT_KINDS.map(bedsFor);

    expect(prices).toStrictEqual([10_000, 50_000, 250_000, 1_000_000]);
    expect(room).toStrictEqual([320, 160, 80, 40]);
    expect([isPlantKind("arch"), isPlantKind("palm")]).toStrictEqual([
      true,
      false,
    ]);
  });
});

describe("the beds", () => {
  it("are all on the map, and each its own", () => {
    for (const kind of PLANT_KINDS) {
      const beds = Array.from({ length: bedsFor(kind) }, (_, bed) =>
        bedAt(kind, bed)
      );

      expect(new Set(beds.map((at) => `${at?.x},${at?.y}`)).size).toBe(
        beds.length
      );
      expect(
        beds.every(
          (at) =>
            at !== null &&
            at.x > 0 &&
            at.x < MAP_WIDTH &&
            at.y > 0 &&
            at.y < MAP_HEIGHT
        )
      ).toBeTruthy();
    }

    expect(bedAt("arch", bedsFor("arch"))).toBeNull();
  });

  it("are given out nearest first, and never twice", () => {
    const at = bedAt("coral", 5) ?? { x: 0, y: 0 };
    const first = nearestBed("coral", new Set(), at);
    const second = nearestBed("coral", new Set([5]), at);

    const all = new Set(
      Array.from({ length: bedsFor("coral") }, (_, bed) => bed)
    );

    expect(first).toBe(5);
    expect(second).not.toBe(5);
    expect(nearestBed("coral", all, at)).toBeNull();
  });

  it("are each near some place of the reef", () => {
    const { wreck } = PLACES;

    expect(placeNear({ x: wreck.x + 5, y: wreck.y })).toBe("wreck");
    expect(placeNear(PLACES.den)).toBe("den");
  });
});
