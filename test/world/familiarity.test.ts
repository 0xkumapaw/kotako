import { describe, expect, it } from "bun:test";

import { describeObservation } from "../../src/server/mind/brief.ts";
import { observe } from "../../src/server/mind/observation.ts";
import type { Action } from "../../src/world/actions.ts";
import { act } from "../../src/world/actions.ts";
import { DAY_MS, MINUTE, dayIndex, dayStartAt } from "../../src/world/clock.ts";
import { familiarWith } from "../../src/world/familiarity.ts";
import { LANDMARK_IDS } from "../../src/world/landmarks.ts";
import { PLACE_IDS, PLACES } from "../../src/world/map.ts";
import { standingAt, takenIn } from "../../src/world/surroundings.ts";
import type { World } from "../../src/world/world.ts";
import { advanceWorld, createWorld } from "../../src/world/world.ts";

const START = dayStartAt(200 * DAY_MS);
const SEED = 11;

const message = (world: World): string =>
  describeObservation(observe(world, world.creature.at, 1, []));

const finish = (world: World, action: Action) => {
  const started = act(world, action, world.creature.at);
  const end = started.world.creature.activity.endsAt;

  if (!started.result.ok || end === null) {
    throw new Error("The activity did not start.");
  }

  return advanceWorld(started.world, end);
};

describe("what is new to Kotako", () => {
  it("knows home and distinguishes every unvisited destination from the map", () => {
    const world = createWorld(SEED, START);

    expect(observe(world, START, 1, []).unfamiliar).toStrictEqual({
      changed: [],
      offTrack: [],
      unvisited: PLACE_IDS.filter((id) => id !== "den"),
    });

    for (const place of PLACE_IDS) {
      world.familiar = familiarWith(PLACE_IDS.filter((id) => id !== place));

      expect(message(world)).toContain(
        `You haven't been to ${PLACES[place].name} yet.`
      );
    }
  });

  it("counts the destination once, never an intermediate stop or an unfinished walk", () => {
    const start = createWorld(SEED, START);
    const walk = act(start, { type: "go_to", place: "seep" }, START).world;
    const midway = advanceWorld(walk, START + MINUTE);
    const reached = advanceWorld(midway.world, START + 3 * MINUTE);

    expect(walk.creature.activity.route).toStrictEqual([
      "den",
      "clams",
      "seep",
    ]);
    expect(midway.world.familiar).toBe(start.familiar);
    expect(reached.world.familiar.clams).toBeUndefined();
    expect(reached.world.familiar.seep).toBeDefined();
    expect(reached.events[0]).toMatchObject({
      text: "Kotako reached the Warm Seep.",
      aside: "This was your first visit to the Warm Seep.",
    });

    const home = finish(reached.world, { type: "go_to", place: "den" });
    const again = finish(home.world, { type: "go_to", place: "seep" });

    expect(again.events[0]?.aside).toBeUndefined();
  });

  it("gives a hint from afar, but names a new sight only once Kotako sees it", () => {
    const world = createWorld(SEED, START);
    world.familiar = familiarWith(PLACE_IDS);
    world.familiar.mooring = world.familiar.mooring?.filter(
      (key) => key !== "panel"
    );

    const hint =
      "There's something new you haven't seen up close at the Mooring.";

    expect(message(world)).toContain(hint);
    expect(message(world)).not.toContain("instrument panel");

    const mooring = finish(world, { type: "go_to", place: "mooring" });
    const reading = finish(mooring.world, { type: "think" });
    expect(message(reading.world)).toContain(hint);

    const look = finish(reading.world, { type: "inspect" });
    expect(look.events[0]?.aside).toContain(
      "New at the Mooring: a small instrument panel bolted to the side of the block, with a light that blinks."
    );
    expect(look.events[0]?.text).toBe(
      "Kotako had a good look around the Mooring."
    );
    expect(message(look.world)).not.toContain(hint);
    expect(look.world.familiar.mooring).toContain("panel");

    const later = advanceWorld(look.world, START + DAY_MS);
    expect(
      finish(later.world, { type: "inspect" }).events[0]?.aside
    ).not.toContain("New at");
  });

  it("keeps the rest unfamiliar after a wander sees only three things", () => {
    const world = createWorld(SEED, START);
    world.creature.activity.placeId = "mooring";
    const things = Object.keys(standingAt("mooring"));
    world.familiar = familiarWith(PLACE_IDS);
    world.familiar.mooring = world.familiar.mooring?.filter(
      (key) => !things.includes(key)
    );
    const wander = finish(world, { type: "wander" });
    const seen = takenIn("mooring", START, SEED);

    expect(seen).toHaveLength(3);

    for (const [key, words] of seen) {
      expect(wander.world.familiar.mooring).toContain(key);
      expect(wander.events[0]?.aside).toContain(words);
    }

    expect(
      wander.world.familiar.mooring?.filter((key) => things.includes(key))
    ).toHaveLength(3);
    expect(message(wander.world)).toContain("up close at the Mooring");

    const look = finish(wander.world, { type: "inspect" });
    expect(message(look.world)).not.toContain("up close");
  });

  it("hints at a new landmark only when it can be found, keeping its name back", () => {
    const world = createWorld(SEED, START);
    const hint = "Something has changed off the track from the Den.";
    expect(message(world)).not.toContain(hint);
    world.familiar.den = world.familiar.den?.filter(
      (key) => key !== "off:coral"
    );
    expect(message(world)).toContain(hint);
    expect(message(world)).not.toContain("brain coral");
    expect(message({ ...world, foundOn: dayIndex(START) })).not.toContain(hint);

    const walk = finish(world, { type: "wander" });
    const tomorrow = advanceWorld(walk.world, START + DAY_MS);
    expect(message(tomorrow.world)).not.toContain(hint);
    expect(walk.events[0]?.text).toContain("the brain coral");
  });

  it("keeps landmarks hidden until found and treats changes there separately", () => {
    const world = createWorld(SEED, START);
    world.familiar = familiarWith([...PLACE_IDS, ...LANDMARK_IDS]);
    world.familiar.coral = ["track", "whips"];
    expect(message(world)).not.toContain("brain coral");

    world.found = ["coral"];
    expect(message(world)).toContain("up close at the brain coral");

    const walk = finish(world, { type: "wander" });
    const think = finish(walk.world, { type: "think" });
    expect(message(think.world)).toContain("up close at the brain coral");

    const look = finish(think.world, { type: "inspect" });
    expect(look.events[0]?.aside).toContain(
      "New at the brain coral: a round boulder of brain coral"
    );
    expect(message(look.world)).not.toContain("up close");
  });

  it("can meet new neighbours or try a new use without looking around", () => {
    const world = createWorld(SEED, START);
    world.familiar.den = world.familiar.den?.filter(
      (key) =>
        !key.startsWith("animals:") &&
        !key.startsWith("use:") &&
        !key.startsWith("spot:")
    );

    const watch = finish(world, { type: "watch" });
    expect(watch.events[0]?.aside).toContain("New at the Den: crabs.");
    expect(message(watch.world)).toContain("up close at the Den");

    const nap = finish(watch.world, { type: "use_place" });
    expect(nap.events[0]?.aside).toContain("a use for this place (nap)");

    const look = finish(nap.world, { type: "inspect" });
    expect(look.events[0]?.aside).toContain(
      "a spot for your things beside the bed of weed in the Den"
    );
    expect(message(look.world)).not.toContain("up close");
  });
});
