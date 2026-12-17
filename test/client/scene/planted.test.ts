import { describe, expect, it } from "bun:test";

import {
  coveShare,
  createGround,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import {
  ANEMONE_FIELD,
  BED,
  METRES_PER_UNIT,
  PATCH,
  POOL,
  isOnSpur,
  reachIn,
  toGround,
} from "../../../src/client/scene/island.ts";
import type { Vec } from "../../../src/client/scene/kit.ts";
import {
  CAFE,
  SHED,
  clearOf,
  outsideHaunts,
} from "../../../src/client/scene/layout.ts";
import {
  buildPlanted,
  plantForm,
  viewOfPlant,
} from "../../../src/client/scene/planted.ts";
import { buildScenery } from "../../../src/client/scene/scenery.ts";
import { offSight, offWays } from "../../../src/client/scene/sight.ts";
import { clearOfThings } from "../../../src/client/scene/things.ts";
import type { Point } from "../../../src/world/map.ts";
import { PLANT_KINDS, bedAt, bedsFor } from "../../../src/world/plants.ts";
import type { PlantKind } from "../../../src/world/plants.ts";
import { yearOf } from "../../../src/world/year.ts";

/** How much of the map each kind is given about its middle, in map units. */
const CLEAR: Readonly<Record<PlantKind, number>> = {
  anemone: 4,
  arch: 15,
  clam: 6,
  coral: 4,
};

const CORNER = 3;

/** How far over the ground something has to be to stand on it, in metres. */
const STANDS = 0.25;

/** A bed as it lies on the ground, in metres. */
interface Standing {
  name: string;
  x: number;
  z: number;
  reach: number;
}

/** The squares, a metre each way, that something reaches into along one way. */
const squaresAcross = (middle: number, reach: number): number[] => {
  const first = Math.floor(middle - reach);

  return Array.from(
    { length: Math.floor(middle + reach) - first + 1 },
    (_, step) => first + step
  );
};

const ground = createGround();

const beds = PLANT_KINDS.flatMap((kind) =>
  Array.from({ length: bedsFor(kind) }, (_, bed) => ({
    at: bedAt(kind, bed) ?? { x: 0, y: 0 },
    clear: CLEAR[kind],
    name: `${kind} ${bed}`,
  }))
);

/** The beds a rule is broken by. */
const breaking = (rule: (at: Point, clear: number) => boolean): string[] =>
  beds.filter(({ at, clear }) => !rule(at, clear)).map(({ name }) => name);

describe("the beds on the reef", () => {
  it("are on its top, and out of its pools and gardens", () => {
    expect(
      breaking(
        (at, clear) =>
          inlandOf(at) > clear &&
          coveShare(at) < 0.15 &&
          !isOnSpur(at) &&
          [POOL, PATCH, BED, ANEMONE_FIELD].every(
            (oval) => reachIn(oval, at) > 1
          )
      )
    ).toStrictEqual([]);
  });

  it("are off the tracks, and out of the way of the camera and of Kotako", () => {
    expect(
      breaking(
        (at, clear) =>
          nearestOnTracks(at).distance > clear + 5 &&
          offSight(at) > clear &&
          offWays(at) > clear &&
          outsideHaunts(at) > clear &&
          clearOf(SHED, at) > clear &&
          clearOf(CAFE, at) > clear &&
          clearOfThings(at) > clear
      )
    ).toStrictEqual([]);
  });

  it("are clear of one another, whatever is planted in each", () => {
    const close = beds.flatMap((one, index) =>
      beds
        .slice(index + 1)
        .filter(
          ({ at, clear }) =>
            Math.hypot(at.x - one.at.x, at.y - one.at.y) < clear + one.clear
        )
        .map(({ name }) => `${one.name} and ${name}`)
    );

    expect(close).toStrictEqual([]);
  });

  it("have nothing standing in them already", () => {
    const { growing, rooted, solid } = buildScenery(ground, yearOf(6));
    const taken = new Set<string>();

    // Each bed is put down in every square it reaches into, so that a corner
    // is held against the few beds near it and not against all of them.
    const squares = new Map<string, Standing[]>();

    for (const { at, clear, name } of beds) {
      const spot = { ...toGround(at), name, reach: clear * METRES_PER_UNIT };

      for (const x of squaresAcross(spot.x, spot.reach)) {
        for (const z of squaresAcross(spot.z, spot.reach)) {
          const square = squares.get(`${x},${z}`) ?? [];
          square.push(spot);
          squares.set(`${x},${z}`, square);
        }
      }
    }

    for (const [geometry, most] of [
      [solid, Number.POSITIVE_INFINITY],
      [growing, rooted],
    ] as const) {
      const { array, count } = geometry.getAttribute("position");

      for (let index = 0; index < Math.min(count, most); index += 1) {
        const x = array[index * CORNER] ?? 0;
        const y = array[index * CORNER + 1] ?? 0;
        const z = array[index * CORNER + 2] ?? 0;
        const near = squares.get(`${Math.floor(x)},${Math.floor(z)}`);

        const under = near?.find(
          (spot) => Math.hypot(spot.x - x, spot.z - z) < spot.reach
        );

        if (under && y > ground.heightAt(x, z) + STANDS) {
          taken.add(under.name);
        }
      }
    }

    expect([...taken]).toStrictEqual([]);
  });
});

describe("what is planted", () => {
  it("stays about the bed it is given, and stands on the ground", () => {
    for (const kind of PLANT_KINDS) {
      for (let id = 1; id <= 24; id += 1) {
        const { positions } = plantForm({ bed: 0, id, kind });
        let wide = 0;
        let high = 0;
        let low = 0;

        for (let index = 0; index < positions.length; index += CORNER) {
          const [x = 0, y = 0, z = 0] = positions.slice(index, index + CORNER);
          wide = Math.max(wide, Math.hypot(x, z));
          high = Math.max(high, y);
          low = Math.min(low, y);
        }

        expect(wide).toBeLessThan(CLEAR[kind] * METRES_PER_UNIT * 1.6);
        expect(high).toBeGreaterThan(0.3);
        expect(low).toBeGreaterThan(-1);
      }
    }
  });

  it("leaves a way through the middle of an arch", () => {
    const { positions } = plantForm({ bed: 0, id: 1, kind: "arch" });
    let inTheWay = 0;

    for (let index = 0; index < positions.length; index += CORNER) {
      const [x = 0, y = 0] = positions.slice(index, index + CORNER);

      if (Math.abs(x) < 1 && y < 1.5) {
        inTheWay += 1;
      }
    }

    expect(inTheWay).toBe(0);
  });

  it("is the same for everyone, and is left out where there is no such bed", () => {
    const plants = [
      { bed: 0, id: 1, kind: "arch" as const },
      { bed: 2, id: 2, kind: "coral" as const },
    ];

    const form = buildPlanted(ground, plants);

    expect(buildPlanted(ground, plants)).toStrictEqual(form);
    expect(form.positions.length).toBeGreaterThan(0);
    expect(
      buildPlanted(ground, [...plants, { bed: 9999, id: 3, kind: "clam" }])
        .positions
    ).toHaveLength(form.positions.length);
  });
});

describe("going to look at something planted", () => {
  const ARCH = { bed: 26, id: 1, kind: "arch" } as const;

  it("is from where nothing is in the way, the best side first", () => {
    const tried: Vec[] = [];

    const open = viewOfPlant(ground, ARCH, () => true);

    const third = viewOfPlant(ground, ARCH, (from) => {
      tried.push(from);

      return tried.length === 3;
    });

    const { x, z } = toGround(bedAt("arch", 26) ?? { x: 0, y: 0 });

    expect(open?.at[0]).toBe(x);
    expect(open?.at[2]).toBe(z);
    expect(open?.at[1]).toBeGreaterThan(ground.heightAt(x, z));
    // The first two are its front, and the third is round at its back.
    expect((third?.side ?? 0) - (open?.side ?? 0)).toBeCloseTo(Math.PI);
  });

  it("is from its front where something is in the way of every side", () => {
    const open = viewOfPlant(ground, ARCH, () => true);
    const shut = viewOfPlant(ground, ARCH, () => false);

    expect((open?.side ?? 0) - (shut?.side ?? 0)).toBeCloseTo(0.3);
  });

  it("is never from inside a hill", () => {
    const hill = { heightAt: (x: number) => (x > 0 ? 40 : 0) };
    const asked: Vec[] = [];

    viewOfPlant(hill, ARCH, (from) => {
      asked.push(from);

      return false;
    });

    expect(asked.every(([x, y]) => y > hill.heightAt(x))).toBeTruthy();
  });

  it("is nothing where there is no such bed", () => {
    expect(viewOfPlant(ground, { ...ARCH, bed: 9999 }, () => true)).toBeNull();
  });
});
