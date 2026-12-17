import { describe, expect, it } from "bun:test";

import { REAL_DAY_MS } from "../../src/server/budget.ts";
import {
  PEARLS_MOST,
  hidePearls,
  reached,
  readPearlSettings,
  standingOf,
  tellHunt,
  tellStanding,
} from "../../src/server/pearls.ts";
import type { VisitorFish } from "../../src/world/fish.ts";
import { FISH_SPEED } from "../../src/world/fish.ts";
import type { WornHolder } from "../../src/world/holder.ts";
import { MAP_HEIGHT, MAP_WIDTH, PLACES } from "../../src/world/map.ts";
import { hashUnit } from "../../src/world/random.ts";

const KOTAKO = { x: 900, y: 600 };
const NOW = 5_000_000;
const DAY = 20 * REAL_DAY_MS;

const HOLDER: WornHolder = {
  age: 1,
  coins: 1000,
  days: 7,
  kind: "reef_fish",
};

/** A fish that has been swimming east from 100, 100 for so many seconds. */
const swimming = (seconds: number): VisitorFish => ({
  follows: false,
  from: { x: 100, y: 100 },
  gesture: null,
  holder: null,
  hue: 0,
  id: "one",
  pattern: 0,
  rise: { at: 0, from: 0, to: 0 },
  setOff: NOW - seconds * 1000,
  to: { x: 800, y: 100 },
});

/** Chance that is the same each time, for a test. */
const chanceFrom = (seed: number) => {
  let drawn = 0;

  return () => {
    drawn += 1;

    return hashUnit(seed, drawn);
  };
};

describe("the settings for pearls", () => {
  it("are how much each is and how many there are in a day", () => {
    expect(readPearlSettings("0.02", "5")).toStrictEqual({
      aDay: 5,
      sol: 0.02,
    });
  });

  it("are none where there is no hunt, or where they make no sense", () => {
    const wrong = [
      [undefined, undefined],
      ["", "5"],
      ["0.02", ""],
      ["0.0001", "5"],
      ["Infinity", "5"],
      ["lots", "5"],
      ["0.02", "0"],
      ["0.02", "1.5"],
      ["0.02", String(PEARLS_MOST + 1)],
    ] as const;

    expect(
      wrong.map(([sol, aDay]) => readPearlSettings(sol, aDay))
    ).toStrictEqual(wrong.map(() => null));
  });
});

describe("where a day's pearls are hidden", () => {
  it("is each about a place of its own, on the map, and let go in its own share of the day", () => {
    const days = Array.from({ length: 60 }, (_, seed) =>
      hidePearls(5, DAY, chanceFrom(seed))
    );

    const share = REAL_DAY_MS / 5;

    for (const pearls of days) {
      const about = pearls.map(
        (pearl) =>
          Object.values(PLACES).toSorted(
            (one, other) =>
              Math.hypot(one.x - pearl.x, one.y - pearl.y) -
              Math.hypot(other.x - pearl.x, other.y - pearl.y)
          )[0]
      );

      expect(about).toHaveLength(5);
      expect(
        pearls.every(
          ({ opensAt, x, y }, index) =>
            x >= 0 &&
            x <= MAP_WIDTH &&
            y >= 0 &&
            y <= MAP_HEIGHT &&
            opensAt >= DAY + index * share &&
            opensAt < DAY + (index + 1) * share
        )
      ).toBeTruthy();
    }

    expect(new Set(days.map((pearls) => pearls[0]?.x)).size).toBe(60);
  });

  it("goes round every place before one is come back to, as often as there may be pearls", () => {
    const places = Object.keys(PLACES).length;

    // With chance standing still, each pearl lies the same way off its place.
    const spots = hidePearls(PEARLS_MOST, DAY, () => 0.5).map(
      ({ x, y }) => `${x},${y}`
    );

    const rounds = [0, 1, 2].map(
      (round) => new Set(spots.slice(round * places, (round + 1) * places)).size
    );

    expect(spots).toHaveLength(PEARLS_MOST);
    expect(rounds).toStrictEqual([places, places, places]);
    expect(new Set(spots).size).toBe(places);
    expect(hidePearls(10, DAY, chanceFrom(3))).toHaveLength(10);
    expect(readPearlSettings("0.05", "10")).toStrictEqual({
      aDay: 10,
      sol: 0.05,
    });
  });
});

describe("coming up to a pearl", () => {
  const pearls = [
    { id: 1, x: 700, y: 400 },
    { id: 2, x: 120, y: 103 },
  ];

  it("is had on the way past, though the fish has gone on since", () => {
    const span = { at: NOW, kotako: KOTAKO, since: NOW - 4000 };

    expect(reached(pearls, swimming(4), span)?.id).toBe(2);
  });

  it("is not had from up over it: a fish has to come down to it", () => {
    const span = { at: NOW, kotako: KOTAKO, since: NOW - 4000 };
    const over = { at: 0, from: 5, to: 5 };
    const down = { at: NOW - 3000, from: 5, to: 0 };

    expect(reached(pearls, { ...swimming(4), rise: over }, span)).toBeNull();
    expect(reached(pearls, { ...swimming(4), rise: down }, span)?.id).toBe(2);
  });

  it("is not had again for a way that was gone over before", () => {
    const span = { at: NOW, kotako: KOTAKO, since: NOW - 1000 };

    expect(reached(pearls, swimming(4), span)).toBeNull();
    expect(reached([], swimming(4), { ...span, since: 0 })).toBeNull();
  });
});

describe("how a holder stands with the hunt", () => {
  const none = { place: false, wallet: false };

  it("is looking while there is a pearl out, and not without one", () => {
    expect(standingOf(HOLDER, none, 2)).toBe("hunting");
    expect(standingOf(HOLDER, none, 0)).toBe("none");
  });

  it("is why not for one who may not look", () => {
    expect(standingOf({ ...HOLDER, coins: 5 }, none, 2)).toBe("few");
    expect(standingOf({ ...HOLDER, days: 0 }, none, 2)).toBe("young");
    expect(standingOf(HOLDER, { place: true, wallet: true }, 2)).toBe("had");
    expect(standingOf(HOLDER, { place: true, wallet: false }, 2)).toBe(
      "shared"
    );
  });
});

describe("what a holder is told of the hunt", () => {
  it("is how near the nearest is and whether they are getting nearer, and not where", () => {
    const pearls = [
      { x: 100 + FISH_SPEED * 4 + 90, y: 100 },
      { x: 900, y: 600 },
    ];

    const told = tellHunt(pearls, swimming(4), NOW, KOTAKO);

    expect(told).toStrictEqual({
      at: null,
      found: null,
      going: "warmer",
      heat: "hot",
      standing: "hunting",
      type: "kotako:pearl",
    });
  });

  it("is where it is, once the fish is near enough to see it", () => {
    const pearl = { id: 4, x: 100, y: 120 };

    expect(tellHunt([pearl], swimming(0), NOW, KOTAKO)).toMatchObject({
      at: { x: 100, y: 120 },
      going: null,
      heat: "seen",
    });
  });

  it("is that there is none with none out, and what one came to once it is had", () => {
    expect(tellHunt([], swimming(0), NOW, KOTAKO).standing).toBe("none");
    expect(tellStanding("had", 0.02)).toMatchObject({
      found: 0.02,
      standing: "had",
    });
  });
});
