import { describe, expect, it } from "bun:test";

import { createHelm } from "../../../src/client/scene/helm.ts";
import type { Helm, Steering } from "../../../src/client/scene/helm.ts";
import { turnBetween } from "../../../src/client/scene/maths.ts";
import {
  FISH_SPEED,
  HIGHEST,
  RISE_SPEED,
  fishAt,
  highAt,
  onMap,
  risingTo,
} from "../../../src/world/fish.ts";
import type { FishAsk, VisitorFish } from "../../../src/world/fish.ts";
import type { Point } from "../../../src/world/map.ts";

const KOTAKO = { x: 800, y: 600 };
const START = 10_000_000;
const MIDDLE = { x: 400, y: 300 };
const FRAME = 1 / 60;
const EAST = 0;
const SOUTH = Math.PI / 2;

const restingAt = (at: Point): VisitorFish => ({
  follows: false,
  from: at,
  gesture: null,
  holder: null,
  hue: 0.3,
  id: "mine",
  pattern: 0,
  rise: { at: 0, from: 0, to: 0 },
  setOff: 0,
  to: at,
});

/** A fish as the reef has it once it has been turned. */
const sentTo = (
  fish: VisitorFish,
  { high, to }: { high: number | null; to: Point },
  now: number
): VisitorFish => ({
  ...fish,
  follows: false,
  from: fishAt(fish, now, KOTAKO),
  rise: risingTo(fish, now, KOTAKO, high),
  setOff: now,
  to: onMap(to),
});

/**
 * A fish at a helm, and the reef it is on: what is asked for is done there
 * a moment later, as it is over a wire.
 */
const atSea = (at: Point = MIDDLE, lateMs = 80) => {
  const asked: { ask: FishAsk; seconds: number }[] = [];
  let seconds = 0;
  let fish = restingAt(at);
  let heading = EAST;
  let drawn = fish;

  const helm: Helm = createHelm((ask) => {
    asked.push({ ask, seconds });
  });

  let heard = 0;

  const now = (): number => START + seconds * 1000;

  /** Runs so many seconds of frames, with the camera looking one way. */
  const run = (
    lasts: number,
    { looks = EAST, within = false }: Partial<Steering> = {}
  ): VisitorFish => {
    for (let frame = 0; frame < Math.round(lasts / FRAME); frame += 1) {
      seconds += FRAME;
      const next = asked[heard];

      if (next && seconds - next.seconds >= lateMs / 1000) {
        heard += 1;

        if (next.ask.do === "steer") {
          fish = sentTo(fish, next.ask, now());
        }
      }

      drawn = helm.frame({
        elapsed: FRAME,
        fish,
        heading,
        kotako: KOTAKO,
        looks,
        now: now(),
        seconds,
        within,
      });

      if (
        Math.hypot(drawn.to.x - drawn.from.x, drawn.to.y - drawn.from.y) > 0
      ) {
        heading = Math.atan2(
          drawn.to.y - drawn.from.y,
          drawn.to.x - drawn.from.x
        );
      }
    }

    return drawn;
  };

  return {
    asked,
    helm,
    heading: () => heading,
    here: () => fishAt(drawn, now(), KOTAKO),
    high: () => highAt(drawn, now(), KOTAKO),
    theirHigh: () => highAt(fish, now(), KOTAKO),
    run,
    setFish: (next: VisitorFish) => {
      fish = next;
    },
    theirs: () => fishAt(fish, now(), KOTAKO),
  };
};

describe("steering a fish", () => {
  it("leaves the fish as the reef has it until a hand pushes", () => {
    const sea = atSea();
    const drawn = sea.run(0.1);
    sea.helm.push({ x: 0.05, y: 0.05 });
    sea.run(0.1);

    expect(drawn).toStrictEqual(restingAt({ x: 400, y: 300 }));
    expect(sea.helm.steering()).toBeFalsy();
    expect(sea.asked).toStrictEqual([]);
  });

  it("swims the way the camera looks at once, as fast as any fish", () => {
    const sea = atSea();
    sea.helm.push({ x: 0, y: 1 });
    sea.run(2);
    const { x, y } = sea.here();

    expect(sea.helm.steering()).toBeTruthy();
    expect(x - 400).toBeCloseTo(2 * FISH_SPEED, 0);
    expect(y).toBeCloseTo(300);
    // One way all the while, the reef had only to be told the once.
    expect(sea.asked).toHaveLength(1);
  });

  it("goes to the right of the way the camera looks, or back towards it", () => {
    const right = atSea();
    right.helm.push({ x: 1, y: 0 });
    right.run(1.5);
    const back = atSea();
    back.helm.push({ x: 0, y: -1 });
    back.run(2);

    expect(right.heading()).toBeCloseTo(SOUTH, 1);
    expect(Math.abs(turnBetween(back.heading(), Math.PI))).toBeLessThan(0.05);
  });

  it("comes round a little at a time, and tells the reef only now and then", () => {
    const sea = atSea();
    sea.helm.push({ x: 1, y: 0 });
    sea.run(0.1);
    const soon = sea.heading();
    sea.run(0.9);

    expect(soon).toBeGreaterThan(0.1);
    expect(soon).toBeLessThan(0.5);
    expect(sea.asked.length).toBeLessThanOrEqual(5);
  });

  it("goes on being told of on a long way, so that the reef's fish never stops short", () => {
    const sea = atSea({ x: 100, y: 300 });
    sea.helm.push({ x: 0, y: 1 });
    sea.run(12);
    const apart = sea.here().x - sea.theirs().x;

    expect(sea.asked.length).toBeGreaterThan(3);
    expect(Math.abs(apart)).toBeLessThan(FISH_SPEED * 0.2);
  });

  it("comes to rest where it was let go, and the reef's fish with it", () => {
    const sea = atSea();
    sea.helm.push({ x: 0.7, y: 0.7 });
    sea.run(1.5);
    const before = sea.here();
    sea.helm.push({ x: 0, y: 0 });
    sea.run(0.05);
    const letGo = sea.here();
    sea.run(1.5);

    expect(Math.hypot(letGo.x - before.x, letGo.y - before.y)).toBeLessThan(1);
    expect(sea.asked.at(-1)?.ask).toMatchObject({ do: "steer" });
    expect(sea.here()).toStrictEqual(sea.theirs());
    expect(sea.here().x).toBeCloseTo(letGo.x, 0);
    expect(sea.here().y).toBeCloseTo(letGo.y, 0);
  });

  it("can be taken up again before it has come to rest", () => {
    const sea = atSea();
    sea.helm.push({ x: 0, y: 1 });
    sea.run(1);
    sea.helm.push({ x: 0, y: 0 });
    sea.run(0.05);
    const { x } = sea.here();
    sea.helm.push({ x: 0, y: 1 });
    sea.run(1);

    expect(sea.here().x).toBeGreaterThan(x + FISH_SPEED * 0.8);
  });

  it("is given up on where the reef never brings its fish there", () => {
    const sea = atSea({ x: 400, y: 300 }, 60_000);
    sea.helm.push({ x: 0, y: 1 });
    sea.run(2);
    sea.helm.push({ x: 0, y: 0 });
    sea.run(4);

    expect(sea.here()).toStrictEqual({ x: 400, y: 300 });
  });

  it("is let go of when asked, and when the fish is another one", () => {
    const sea = atSea({ x: 400, y: 300 }, 60_000);
    sea.helm.push({ x: 0, y: 1 });
    sea.run(1);
    sea.helm.push({ x: 0, y: 0 });
    sea.helm.release();
    sea.run(0.05);
    const released = sea.here();
    sea.helm.push({ x: 0, y: 1 });
    sea.run(1);
    sea.setFish({ ...restingAt({ x: 50, y: 50 }), id: "another" });
    sea.helm.push({ x: 0, y: 0 });
    sea.run(0.05);

    expect(released).toStrictEqual({ x: 400, y: 300 });
    expect(sea.here()).toStrictEqual({ x: 50, y: 50 });
  });

  it("stops at a corner of the map", () => {
    const sea = atSea({ x: 1000, y: 680 });
    sea.helm.push({ x: 0.5, y: 1 });
    sea.run(0.5);

    expect(sea.here()).toStrictEqual({ x: 1000, y: 680 });
  });
});

describe("rising and sinking", () => {
  it("goes up where it is for as long as it is held, and stays there after", () => {
    const sea = atSea();
    sea.helm.climb(1);
    const held = sea.helm.steering();
    sea.run(2);
    const high = sea.high();
    sea.helm.climb(0);
    sea.run(2);

    expect(held).toBeTruthy();
    expect(high).toBeCloseTo(2 * RISE_SPEED, 0);
    expect(sea.here()).toStrictEqual({ x: 400, y: 300 });
    expect(sea.high()).toBeCloseTo(high, 0);
    expect(sea.high()).toBe(sea.theirHigh());
    // Up, and where it stopped: there is nothing else to tell.
    expect(sea.asked).toHaveLength(2);
  });

  it("goes no higher than a fish may, and down to the sand again", () => {
    const sea = atSea();
    sea.helm.climb(1);
    sea.run(8);
    const top = sea.high();
    sea.helm.climb(-1);
    sea.run(8);

    expect(top).toBe(HIGHEST);
    expect(sea.high()).toBe(0);
  });

  it("goes on as it swims and turns, and keeps its height when it only swims", () => {
    const sea = atSea();
    sea.helm.climb(1);
    sea.helm.push({ x: 0.5, y: 1 });
    sea.run(1.5);
    const high = sea.high();
    const { x } = sea.here();
    sea.helm.climb(0);
    sea.run(1);

    expect(high).toBeCloseTo(1.5 * RISE_SPEED, 0);
    expect(x).toBeGreaterThan(410);
    expect(sea.here().x).toBeGreaterThan(x);
    expect(sea.high()).toBeCloseTo(high, 0);
  });
});

describe("steering from a fish's own eyes", () => {
  it("turns as far as the stick is over, and swims ahead", () => {
    const little = atSea();
    little.helm.push({ x: 0.2, y: 0.9 });
    little.run(1, { within: true });
    const lot = atSea();
    lot.helm.push({ x: 1, y: 0 });
    lot.run(1, { within: true });

    expect(little.heading()).toBeCloseTo(0.34, 1);
    expect(lot.heading()).toBeCloseTo(1.7, 1);
  });

  it("does not swim backwards", () => {
    const sea = atSea();
    sea.helm.push({ x: 0, y: -1 });
    sea.run(1, { within: true });

    expect(sea.here()).toStrictEqual({ x: 400, y: 300 });
  });
});
