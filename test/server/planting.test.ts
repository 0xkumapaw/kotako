import { describe, expect, it } from "bun:test";

import {
  bedFor,
  burnSeen,
  isPlanting,
  leftIn,
  leftOf,
  readPlantAsk,
  tally,
  tellFull,
} from "../../src/server/planting.ts";
import type { Room } from "../../src/server/planting.ts";
import { PLANT_MESSAGE, bedAt, bedsFor } from "../../src/world/plants.ts";

const EMPTY: Room = { looking: {}, planted: {} };

const asking = (fields: Record<string, string>): string =>
  JSON.stringify({ type: PLANT_MESSAGE, ...fields });

describe("what a page asks about planting", () => {
  it("is to plant one of the things there are", () => {
    expect(readPlantAsk(asking({ do: "plant", plant: "clam" }))).toStrictEqual({
      do: "plant",
      plant: "clam",
    });
  });

  it("is nothing for anything else", () => {
    expect(
      [
        asking({ do: "plant", plant: "palm" }),
        asking({ do: "plant" }),
        asking({ do: "dig" }),
        JSON.stringify({ do: "plant", plant: "clam", type: "kotako:wallet" }),
        "not json",
      ].map(readPlantAsk)
    ).toStrictEqual([null, null, null, null, null]);
  });
});

describe("how much room there is", () => {
  it("is let in only where it is turned on", () => {
    expect([
      isPlanting("on"),
      isPlanting(""),
      isPlanting(undefined),
    ]).toStrictEqual([true, false, false]);
  });

  it("is every bed there is, less what is planted", () => {
    expect(leftIn(EMPTY)).toStrictEqual({
      anemone: 160,
      arch: 40,
      clam: 80,
      coral: 320,
    });
    expect(leftOf("coral", { ...EMPTY, planted: { coral: 3 } })).toBe(317);
  });

  it("keeps a bed for every burn that may still turn up", () => {
    const beds = bedsFor("arch");
    const full = { ...EMPTY, planted: { arch: beds - 1 } };

    expect(leftOf("arch", full)).toBe(1);
    expect(leftOf("arch", { ...full, looking: { arch: 1 } })).toBe(0);
  });

  it("is told by the name of what there is no room for", () => {
    expect(tellFull("arch")).toBe(
      "There is no room for more rock arches on the reef."
    );
    expect(tally(["coral", "coral", "arch"])).toStrictEqual({
      anemone: 0,
      arch: 1,
      clam: 0,
      coral: 2,
    });
  });
});

describe("what a burn plants", () => {
  it("goes in the free bed nearest to the fish, whatever else is planted there", () => {
    const near = bedAt("clam", 3) ?? { x: 0, y: 0 };

    const plants = [
      { bed: 3, id: 1, kind: "coral" as const },
      { bed: 4, id: 2, kind: "clam" as const },
    ];

    expect(bedFor("clam", plants, near)).toBe(3);
    expect(
      bedFor("clam", [...plants, { bed: 3, id: 3, kind: "clam" }], near)
    ).not.toBe(3);
  });

  it("is in the record by its day, and not the hour", () => {
    const day = Date.UTC(2026, 11, 17);

    expect(
      burnSeen({
        bed: 3,
        coins: 10_000,
        id: 1,
        kind: "coral",
        real_at: day + 5000,
        signature: "a-burn",
      })
    ).toStrictEqual({
      bed: 3,
      coins: 10_000,
      day,
      id: 1,
      kind: "coral",
      signature: "a-burn",
    });
  });
});
