import { describe, expect, it } from "bun:test";

import {
  CALF_KEY,
  SAY_MAX_LENGTH,
  act,
  labelAction,
} from "../../src/world/actions.ts";
import {
  CALF_COOLDOWN_SECONDS,
  CALF_SECONDS,
} from "../../src/world/activities.ts";
import { CALF_PLACE } from "../../src/world/calf.ts";
import { DAY_MS, HOUR, MINUTE, SECOND } from "../../src/world/clock.ts";
import { advanceCreature } from "../../src/world/creature.ts";
import { describeDoing } from "../../src/world/describe.ts";
import type { PlaceId } from "../../src/world/map.ts";
import type { World } from "../../src/world/world.ts";
import { createWorld } from "../../src/world/world.ts";

/**
 * Kotako writing a line in ink for the whale's calf. The world says only
 * where Kotako has to be and how long it stays: whether the calf is down
 * there to be written to is the server's to say, and is tested with it.
 */

/** Ten in the morning on some day, when Kotako is up. */
const START = DAY_MS * 20_000 + 10 * HOUR;

/** A world with Kotako at a place with nothing on. */
const worldAt = (placeId: PlaceId): World => {
  const world = createWorld(7, START);

  return {
    ...world,
    creature: {
      ...world.creature,
      activity: { endsAt: null, kind: "idle", placeId, startedAt: START },
    },
  };
};

const write = (world: World, text: string, at = START) =>
  act(world, { text, type: "write_to_calf" }, at);

describe("writing to the whale's calf", () => {
  it("has Kotako stay by it a few minutes, with the line in the water", () => {
    const { events, result, world } = write(
      worldAt(CALF_PLACE),
      " hello up there "
    );

    expect(result.ok).toBeTruthy();
    expect(world.creature.activity).toMatchObject({
      endsAt: START + CALF_SECONDS * SECOND,
      kind: "with_calf",
      placeId: CALF_PLACE,
    });
    expect(world.said).toEqual({ at: START, text: "hello up there" });
    expect(events).toEqual([
      {
        at: START,
        kind: "said",
        text: "Kotako wrote in ink for Umi: “hello up there”",
      },
    ]);
    expect(world.cooldowns[CALF_KEY]).toBe(
      START + (CALF_SECONDS + CALF_COOLDOWN_SECONDS) * SECOND
    );
  });

  it("is good for company, the more so for a Kotako that wanted some", () => {
    const lonely = worldAt(CALF_PLACE);
    lonely.creature.needs = { ...lonely.creature.needs, company: 0.2 };
    const { world } = write(lonely, "you again");

    const after = advanceCreature(
      world.creature,
      START + CALF_SECONDS * SECOND + MINUTE,
      world.seed
    );

    expect(world.creature.activity.rewarding).toBeTruthy();
    expect(describeDoing(world.creature.activity)).toBe(
      "Writing in ink for Umi the calf at the Drop-off"
    );
    expect(after.creature.needs.company).toBeGreaterThan(0.45);
    expect(after.finished.map((activity) => activity.kind)).toEqual([
      "with_calf",
    ]);
  });

  it("is only for the Drop-off, and not for out at a landmark there", () => {
    const elsewhere = write(worldAt("den"), "hello");
    const out = worldAt(CALF_PLACE);
    out.creature.activity = { ...out.creature.activity, landmark: "fan" };

    expect(elsewhere.result).toEqual({
      ok: false,
      reason:
        "Umi only comes down off the Drop-off. You would have to be there.",
    });
    expect(elsewhere.events[0]?.text).toBe(
      "Kotako went to write something for Umi, but the calf only comes down off the Drop-off."
    );
    expect(write(out, "hello").result.ok).toBeFalsy();
  });

  it("needs something to write, and not too much of it", () => {
    const nothing = write(worldAt(CALF_PLACE), "   ");
    const long = write(worldAt(CALF_PLACE), "a".repeat(SAY_MAX_LENGTH + 1));

    expect(nothing.result).toEqual({
      ok: false,
      reason: "You drew up some ink for Umi but had nothing to write.",
    });
    expect(long.result).toEqual({
      ok: false,
      reason: `That is too much to write at once. Keep it to ${SAY_MAX_LENGTH} characters or fewer.`,
    });
    expect(long.events[0]?.text).toBe(
      "Kotako went to write something for Umi and got in a muddle."
    );
  });

  it("has to wait between lines, and is not done over and over", () => {
    const first = write(worldAt(CALF_PLACE), "one");
    const soon = write(first.world, "two", START + CALF_SECONDS * SECOND + 1);

    const dull: World = {
      ...worldAt(CALF_PLACE),
      recentActions: [CALF_KEY, CALF_KEY, CALF_KEY],
    };

    expect(soon.result).toEqual({
      ok: false,
      reason: "Umi has swum off for a turn about. Give it another 4 minutes.",
    });
    expect(soon.events.at(-1)?.text).toBe(
      "Kotako had more to write for Umi, but the calf had swum off for a turn about."
    );
    expect(write(dull, "three").result).toEqual({
      ok: false,
      reason:
        "You have written to Umi a lot just now. Do something else for a bit.",
    });
  });

  it("is written down with its words for the log", () => {
    expect(labelAction({ text: "hello", type: "write_to_calf" })).toBe(
      'write_to_calf "hello"'
    );
  });
});
