import { describe, expect, it } from "bun:test";

import {
  countMade,
  describeMade,
  describeSpot,
  describeStay,
} from "../../src/client/gallery/words.ts";
import type { MadeThing } from "../../src/world/pages.ts";

const KITE: MadeThing = {
  at: 0,
  day: 3,
  height: 600,
  id: 1,
  spot: "stored",
  shows: "A kite of green leaves on a string.",
  title: "Leaf Kite",
  what: "a kite out of leaves",
  width: 800,
};

describe("the words beside something Kotako made", () => {
  it("say what Kotako set out to make, and not which day it was", () => {
    expect(describeMade(KITE)).toBe(
      "Kotako set out to make “a kite out of leaves”."
    );
  });

  it("names the place and how it is set up, and tells the chest from letting go", () => {
    expect(describeSpot({ ...KITE, spot: "bedside" })).toBe(
      "Set out beside the bed of weed in the Den, on a stand of flat stones."
    );
    expect(describeSpot({ ...KITE, mount: "weed", spot: "stern" })).toBe(
      "Set out up by the stern of the Wreck, hanging from a strand of weed."
    );
    expect(describeSpot(KITE)).toBe("Put away in the chest for now.");
    expect(describeSpot({ ...KITE, spot: "discarded" })).toBe(
      "Kotako let this one go."
    );
  });

  it("says when it was made, and how long it has been out", () => {
    expect(describeStay(KITE)).toBe("Made on day 3");
    expect(describeStay({ ...KITE, daysHere: 0, since: 4 })).toBe(
      "Made on day 3 · Out since today"
    );
    expect(describeStay({ ...KITE, daysHere: 1, since: 4 })).toBe(
      "Made on day 3 · Out since day 4 (1 day)"
    );
    expect(describeStay({ ...KITE, daysHere: 5, since: 4 })).toContain(
      "(5 days)"
    );
  });

  it("count the things in plain words", () => {
    expect(countMade(1)).toBe("One thing so far.");
    expect(countMade(12)).toBe("12 things so far.");
    expect(countMade(61, 60)).toBe("61 things so far. 60 are shown here.");
  });
});
