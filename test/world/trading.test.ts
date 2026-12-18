import { describe, expect, it } from "bun:test";

import type { Action } from "../../src/world/actions.ts";
import { TRADE_KEY, act, labelAction } from "../../src/world/actions.ts";
import {
  TRADE_COOLDOWN_SECONDS,
  TRADE_SECONDS,
} from "../../src/world/activities.ts";
import { DAY_MS, HOUR, MINUTE, SECOND } from "../../src/world/clock.ts";
import { advanceCreature } from "../../src/world/creature.ts";
import { describeDoing, describeDone } from "../../src/world/describe.ts";
import type { PlaceId } from "../../src/world/map.ts";
import { TRADE_PLACE, WHY_MAX_LENGTH } from "../../src/world/wares.ts";
import type { World } from "../../src/world/world.ts";
import { createWorld } from "../../src/world/world.ts";

/**
 * Kotako swapping shells with the turtle. The world says only where Kotako
 * has to be, what a swap has to say for itself and how long it takes:
 * whether the turtle has the shell, and what it is worth, is the server's to
 * say, and is tested with it.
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

type Buy = Extract<Action, { type: "buy_shell" }>;

const BUY: Buy = {
  floor: 20,
  shell: "spotted cowrie",
  size: "middle",
  target: 60,
  type: "buy_shell",
  why: "more and more are after it",
};

const buy = (world: World, change: Partial<Buy> = {}, at = START) =>
  act(world, { ...BUY, ...change }, at);

const sell = (world: World, shell: string, why: string) =>
  act(world, { shell, type: "sell_shell", why }, START);

describe("swapping shells with the turtle", () => {
  it("has Kotako stay by the turtle while it is done", () => {
    const { events, result, world } = buy(worldAt(TRADE_PLACE));

    expect(result).toEqual({
      ok: true,
      summary: "Looking over shells with the turtle at the Pass.",
    });
    expect(events).toEqual([]);
    expect(world.creature.activity).toMatchObject({
      endsAt: START + TRADE_SECONDS * SECOND,
      kind: "trading",
      placeId: TRADE_PLACE,
    });
    expect(world.cooldowns[TRADE_KEY]).toBe(
      START + (TRADE_SECONDS + TRADE_COOLDOWN_SECONDS) * SECOND
    );
    expect(describeDone(world.creature.activity)).toBe(
      "Kotako looked over shells with the turtle at the Pass."
    );
  });

  it("is a little company, the more so for a Kotako that wanted some", () => {
    const lonely = worldAt(TRADE_PLACE);
    lonely.creature.needs = { ...lonely.creature.needs, company: 0.2 };
    const { world } = sell(lonely, "pink whelk", "it has done enough");

    const after = advanceCreature(
      world.creature,
      START + TRADE_SECONDS * SECOND + MINUTE,
      world.seed
    );

    expect(world.creature.activity.rewarding).toBeTruthy();
    expect(describeDoing(world.creature.activity)).toBe(
      "Looking over shells with the turtle at the Pass"
    );
    expect(after.creature.needs.company).toBeGreaterThan(0.35);
    expect(after.finished.map((activity) => activity.kind)).toEqual([
      "trading",
    ]);
  });

  it("is only for the Pass, and not for out at a landmark there", () => {
    const elsewhere = buy(worldAt("den"));
    const out = worldAt(TRADE_PLACE);
    out.creature.activity = { ...out.creature.activity, landmark: "fan" };

    expect(elsewhere.result).toEqual({
      ok: false,
      reason:
        "The turtle only comes through the Pass. You would have to be there.",
    });
    expect(elsewhere.events[0]?.text).toBe(
      "Kotako wanted to swap a shell, but the turtle only comes through the Pass."
    );
    expect(buy(out).result.ok).toBeFalsy();
  });

  it("needs a shell and a reason, and not too much of one", () => {
    const pass = worldAt(TRADE_PLACE);

    expect(buy(pass, { shell: "  " }).result).toEqual({
      ok: false,
      reason: "You went to the turtle without a shell in mind.",
    });
    expect(buy(pass, { why: " " }).result).toEqual({
      ok: false,
      reason: "A swap needs a reason you could say out loud. Say why.",
    });
    expect(sell(pass, "pink whelk", "a".repeat(WHY_MAX_LENGTH + 1))).toEqual(
      expect.objectContaining({
        result: {
          ok: false,
          reason: `That is too much of a reason. Keep it to ${WHY_MAX_LENGTH} characters or fewer.`,
        },
      })
    );
    expect(buy(pass, { why: " " }).events[0]?.text).toBe(
      "Kotako went to swap with the turtle and got in a muddle."
    );
  });

  it("has to name a floor and a target when it buys", () => {
    const pass = worldAt(TRADE_PLACE);

    expect(buy(pass, { floor: 2 }).result).toEqual({
      ok: false,
      reason:
        "Set a floor from 5 to 60: how many percent under what you paid you would let it go at.",
    });
    expect(buy(pass, { target: 5000 }).result).toEqual({
      ok: false,
      reason:
        "Set a target from 10 to 1000: how many percent over what you paid would be enough.",
    });
    expect(sell(pass, "pink whelk", "done with it").result.ok).toBeTruthy();
  });

  it("waits for the turtle to come back round before the next", () => {
    const first = buy(worldAt(TRADE_PLACE));
    const soon = START + (TRADE_SECONDS + 5 * 60) * SECOND;
    const later = soon + TRADE_COOLDOWN_SECONDS * SECOND;
    const again = buy(first.world, {}, soon);

    expect(again.result).toEqual({
      ok: false,
      reason:
        "The turtle has swum off for a turn about. Give it another 15 minutes.",
    });
    expect(again.events.at(-1)?.text).toBe(
      "Kotako had another swap in mind, but the turtle had swum off for a turn about."
    );
    expect(buy(first.world, {}, later).result.ok).toBeTruthy();
  });

  it("is written down in a few words", () => {
    expect(labelAction(BUY)).toBe("buy_shell spotted cowrie middle");
    expect(
      labelAction({ shell: " pink whelk ", type: "sell_shell", why: "done" })
    ).toBe("sell_shell pink whelk");
  });
});
