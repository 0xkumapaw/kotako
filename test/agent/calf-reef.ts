import { createCalfState } from "../../src/server/calf-loop.ts";
import type { CalfState } from "../../src/server/calf-loop.ts";
import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import { migrate, saveClock } from "../../src/server/db/store.ts";
import type { WaterId } from "../../src/world/calf.ts";
import { DAY_MS, HOUR, MINUTE, dayStartAt } from "../../src/world/clock.ts";

/**
 * A reef for the tests of the whale's calf, at an hour when the calf is up,
 * whatever the hour is where the tests are run.
 */

/**
 * Starts a new reef a minute before ten in the morning, when the calf and
 * Kotako are both up, and gives ten: the first moment a test has anything
 * happen at, by when the reef's first heartbeat is due.
 */
export const begin = async (
  agent: CreatureAgent,
  sql: SqlStorage
): Promise<number> => {
  migrate(sql);
  const real = Date.now();
  const ten = dayStartAt(real) + DAY_MS + 4 * HOUR;
  saveClock(sql, { realAt: real, scale: 1, worldAt: ten - MINUTE });
  await agent.onStart();

  return ten;
};

/**
 * The calf settled in a water at a moment, with nothing to do and no turn
 * of its own due for an hour.
 */
export const settledIn = (water: WaterId, at: number): CalfState => {
  const state = createCalfState(at);

  return {
    ...state,
    calf: { ...state.calf, doing: { ...state.calf.doing, water } },
    nextTurnAt: at + HOUR,
  };
};
