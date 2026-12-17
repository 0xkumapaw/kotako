import { describe, expect, it } from "bun:test";

import type { Framing } from "../../../src/client/scene/camera.ts";
import type { Vec } from "../../../src/client/scene/kit.ts";
import { clearOf, keptClear } from "../../../src/client/scene/whale-room.ts";
import type { Whale } from "../../../src/client/scene/whale.ts";

const ROOM = 0.6;

const WHALE: Whale = {
  at: [10, 9, -4],
  heading: 0.7,
  long: 10,
  pitch: 0.1,
  roll: 0,
  stroke: 0,
};

const between = (one: Vec, other: Vec): number =>
  Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]);

/** A line of points through the middle of her, from one side to the other. */
const across = (high: number): Vec[] =>
  Array.from({ length: 401 }, (_, index): Vec => {
    const off = (index - 200) / 40;

    return [
      WHALE.at[0] - Math.sin(WHALE.heading) * off,
      WHALE.at[1] + high,
      WHALE.at[2] + Math.cos(WHALE.heading) * off,
    ];
  });

describe("keeping out of the whale", () => {
  it("leaves alone what is not in her", () => {
    const far: Vec = [30, 2, 8];
    const ahead: Vec = [WHALE.at[0] + 8, WHALE.at[1], WHALE.at[2]];
    const under: Vec = [WHALE.at[0], WHALE.at[1] - 3, WHALE.at[2]];

    expect(
      [far, ahead, under].map((at) => clearOf(at, [WHALE], ROOM))
    ).toStrictEqual([far, ahead, under]);
  });

  it("takes what is in the middle of her down under her belly", () => {
    const [x, y, z] = clearOf(WHALE.at, [WHALE], ROOM);

    expect(y).toBeCloseTo(WHALE.at[1] - 2.6, 1);
    expect([x, z]).toStrictEqual([WHALE.at[0], WHALE.at[2]]);
  });

  it("takes what swims across her round her with no jump", () => {
    for (const high of [-1.4, -0.5, 0]) {
      const way = across(high).map((at) => clearOf(at, [WHALE], ROOM));

      const steps = way
        .slice(1)
        .map((at, index) => between(at, way[index] ?? at));

      const middle = way.map((at) => between(at, WHALE.at));

      expect(Math.max(...steps)).toBeLessThan(0.2);
      expect(Math.min(...middle)).toBeGreaterThan(2.4);
    }
  });

  it("has the camera look the same way from a fish's eyes, and at the fish from behind it", () => {
    const framing: Framing = {
      distance: 4,
      looks: 0,
      position: WHALE.at,
      target: [20, 9, -4],
      wider: 0,
    };

    const eyes = keptClear(framing, [WHALE], true);
    const behind = keptClear(framing, [WHALE], false);

    expect(eyes.position).toStrictEqual(behind.position);
    expect(eyes.position[1]).toBeLessThan(6.4);
    expect(eyes.target[1]).toBeCloseTo(eyes.position[1]);
    expect(behind.target).toStrictEqual(framing.target);
  });
});
