import { describe, expect, it } from "bun:test";

import {
  isRoom,
  nameLookedAt,
  namePlant,
  placeLookedAt,
  placeOfPlant,
} from "../../../src/client/live/looked-at.ts";
import type { PlantOnReef } from "../../../src/world/plants.ts";

/** The first thing ever planted on the reef, and where it is. */
const ARCH: PlantOnReef = { bed: 26, id: 1, kind: "arch" };

/** Something in a bed this page has not heard of. */
const NOWHERE: PlantOnReef = { bed: 9999, id: 2, kind: "coral" };

describe("what a visitor has gone to look at", () => {
  it("is a room, by its own name", () => {
    expect([isRoom("den"), isRoom(ARCH)]).toStrictEqual([true, false]);
    expect(nameLookedAt("wreck")).toBe("The Wreck");
    expect(placeLookedAt("wreck")).toBe("wreck");
  });

  it("is something planted, by what it is and the place it is near", () => {
    expect(namePlant(ARCH)).toBe("a rock arch, near the Drop-off");
    expect(nameLookedAt(ARCH)).toBe("A rock arch, near the Drop-off");
    expect(placeLookedAt(ARCH)).toBe("dropoff");
  });

  it("is only what it is where its bed is not known of", () => {
    expect(placeOfPlant(NOWHERE)).toBeNull();
    expect(nameLookedAt(NOWHERE)).toBe("A coral");
  });
});
