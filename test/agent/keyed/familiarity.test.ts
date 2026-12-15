import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import type { CreatureAgent } from "../../../src/server/creature-agent.ts";
import {
  appendEvents,
  loadWorld,
  migrate,
  saveClock,
  saveLoop,
  saveWorld,
} from "../../../src/server/db/store.ts";
import { createLoop } from "../../../src/server/heartbeat.ts";
import { putToBed } from "../../../src/world/actions.ts";
import { MINUTE, SLEEP_MS, nextDayAt } from "../../../src/world/clock.ts";
import { PLACE_IDS, PLACES } from "../../../src/world/map.ts";
import { createWorld } from "../../../src/world/world.ts";
import { pretendClaude } from "./pretend.ts";

const WAKING = nextDayAt(1_800_000_000_000);
const BEDTIME = WAKING - SLEEP_MS;
const TOMORROW = nextDayAt(WAKING);

/** A world saved before visits were kept. Only the Mooring is new to Kotako. */
const before = (sql: SqlStorage): void => {
  migrate(sql);
  saveClock(sql, {
    realAt: Date.now(),
    scale: 1,
    worldAt: TOMORROW + 10 * MINUTE,
  });
  const asleep = putToBed(createWorld(1, BEDTIME), BEDTIME);
  saveWorld(sql, { ...asleep.world, found: ["coral"] });
  sql.exec("UPDATE world SET state = json_remove(state, '$.familiar')");

  for (const place of PLACE_IDS) {
    if (place !== "den" && place !== "wreck" && place !== "mooring") {
      appendEvents(sql, [
        {
          at: BEDTIME - MINUTE,
          kind: "arrived",
          text: `Kotako reached ${PLACES[place].name}.`,
        },
      ]);
    }
  }

  sql.exec(`INSERT INTO thoughts (heartbeat, day, at, place, text, mood, energy)
    VALUES (1, 1, 0, 'wreck', 'A thought.', 0.5, 0.5)`);
  const loop = createLoop(WAKING);
  // Even those exact words in an announcement are not a visit.
  loop.inbox = [
    {
      at: BEDTIME + 14 * MINUTE,
      kind: "happened",
      text: "Kotako reached the Mooring.",
    },
  ];
  appendEvents(sql, loop.inbox);
  saveLoop(sql, loop);
};

const visit = async (name: string) => {
  const choices = [
    { action: "think" },
    { action: "go_to", place: "mooring" },
    { action: "inspect" },
    { action: "think" },
  ];

  const pretend = pretendClaude(({ turn }) => ({
    text: JSON.stringify({ do: choices[turn], thought: "" }),
  }));

  const result = await runInDurableObject(
    env.CreatureAgent.getByName(name),
    async (agent: CreatureAgent, state) => {
      const { sql } = state.storage;
      before(sql);
      await agent.lifecycle.start();
      agent.useClient(pretend.client);
      const restored = loadWorld(sql)?.familiar;
      await agent.beatAt(WAKING);

      await agent.beatAt(TOMORROW);
      const walking = loadWorld(sql)?.familiar;
      await agent.beatAt(TOMORROW + 5 * MINUTE);
      await agent.beatAt(TOMORROW + 10 * MINUTE);

      return {
        restored,
        walking,
        visited: loadWorld(sql)?.familiar,
        viewer: agent.state,
        diary: agent.readDiary(3),
      };
    }
  );

  const [woke, later, reached, after] = pretend.asked;

  return {
    ...result,
    woke,
    later,
    reached,
    after,
    sessions: pretend.api.created.size,
  };
};

describe("a new place in an old world", () => {
  it("restores visits from arrivals, thoughts and discoveries only once", async () => {
    const { restored, walking, visited } = await visit("prior-visits");

    expect(restored?.coral).toBeDefined();
    expect(restored?.mooring).toBeUndefined();
    expect(walking).toStrictEqual(restored);
    expect(visited?.mooring).toBeDefined();
  });

  it("still mentions the place on a new day with the announcement gone", async () => {
    const { woke, later, sessions } = await visit("new-day");
    const hint = "You haven't been to the Mooring yet.";

    expect(woke?.text).toContain("Kotako woke up.");
    expect(woke?.text).toContain(hint);
    expect(later?.text).toContain(hint);
    expect(later?.text).not.toContain("Kotako reached the Mooring.");
    expect(sessions).toBe(2);
  });

  it("tells only Kotako of the first visit, at the end of the walk", async () => {
    const { reached, after, viewer, diary } = await visit("first-visit");

    expect(reached?.text).toContain(
      "Kotako reached the Mooring. This was your first visit to the Mooring."
    );
    expect([
      reached?.text?.includes("haven't been"),
      after?.text?.includes("first visit"),
    ]).toStrictEqual([false, false]);
    expect(viewer).not.toHaveProperty("familiar");
    expect(
      viewer?.events.find(({ kind }) => kind === "arrived")
    ).not.toHaveProperty("aside");
    expect(diary?.entries).toContainEqual(
      expect.objectContaining({
        kind: "arrived",
        text: "Kotako reached the Mooring.",
      })
    );
  });
});
