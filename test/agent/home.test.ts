import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";

import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import { inBox, madeThings } from "../../src/server/db/makes.ts";
import {
  loadWorld,
  migrate,
  saveClock,
  saveLoop,
  saveWorld,
} from "../../src/server/db/store.ts";
import { createLoop } from "../../src/server/heartbeat.ts";
import type { Mind } from "../../src/server/mind/mind.ts";
import { trustWords } from "../../src/server/mind/moderation.ts";
import { MINUTE, nextDayAt } from "../../src/world/clock.ts";
import { FIRST_HOME } from "../../src/world/home.ts";
import type { Destination, Displayed } from "../../src/world/home.ts";
import { createWorld } from "../../src/world/world.ts";

const AT = nextDayAt(1_800_000_000_000);
const STEP = 3 * MINUTE;

/** A gallery as it was before there were spots for things. */
const gallery = (sql: SqlStorage, count: number): void => {
  for (let id = 1; id <= count; id += 1) {
    sql.exec(
      `INSERT INTO makes (call_id, day, at, real_at, what, status, title, shows, picture, width, height, told_at)
       VALUES (?, ?, ?, ?, 'a kite', 'done', ?, 'A kite.', ?, 400, 300, ?)`,
      `make-${id}`,
      id,
      AT,
      AT,
      `Kite ${id}`,
      `made/${id}.png`,
      AT - count + id
    );
  }
};

const placing = (id: number, to: Destination): Mind => ({
  moderate: trustWords,
  takeTurn: async (seen, act) => {
    await act({
      id: `move-${seen.heartbeat}`,
      action: { type: "arrange", id, to },
    });

    return { thought: null };
  },
});

describe("a home of Kotako's own", () => {
  it("brings the old gallery along, leaving unfinished, untold and failed work out", async () => {
    const boxes = await runInDurableObject(
      env.CreatureAgent.getByName("old-home"),
      (_agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        migrate(sql, 28);
        saveWorld(sql, createWorld(1, AT));
        sql.exec(
          "UPDATE world SET state = json_remove(state, '$.display', '$.home', '$.search')"
        );
        gallery(sql, 8);
        sql.exec("UPDATE makes SET told_at = NULL WHERE id = 6");
        sql.exec("UPDATE makes SET status = 'failed' WHERE id = 7");
        sql.exec("UPDATE makes SET status = 'making' WHERE id = 8");
        migrate(sql);
        const today = inBox(sql, [], 1);
        const tomorrow = inBox(sql, [], 2);

        const out: Displayed[] = today
          .filter(({ id }) => id === 2)
          .map((piece) => ({ ...piece, spot: "mouth" }));

        return {
          empty: loadWorld(sql)?.display,
          home: loadWorld(sql)?.home,
          search: loadWorld(sql)?.search,
          today: today.map(({ id }) => id),
          tomorrow: tomorrow.map(({ id }) => id),
          gallery: madeThings(sql, 2, out).map(({ id }) => id),
          after: inBox(sql, out, 1).map(({ id }) => id),
        };
      }
    );

    expect(boxes).toStrictEqual({
      empty: [],
      home: FIRST_HOME,
      search: null,
      today: [5, 4, 3, 2],
      tomorrow: [5, 4, 3, 1],
      gallery: [5, 4, 2],
      after: [5, 4, 3, 1],
    });
  });

  it("finds stored work by title, description or number and shows only the top two when the lid is up", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("deep-box"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        migrate(sql);
        saveClock(sql, { realAt: Date.now(), scale: 1, worldAt: AT });
        saveWorld(sql, createWorld(1, AT));
        saveLoop(sql, createLoop(AT));
        await agent.lifecycle.start();
        gallery(sql, 10);
        sql.exec("UPDATE makes SET shows = 'A bright weed' WHERE id < 4");
        sql.exec("UPDATE makes SET discarded_at = ? WHERE id = 3", AT);
        agent.useMind({
          moderate: trustWords,
          takeTurn: async (_seen, act) => {
            await act({
              id: "rummage",
              action: { type: "rummage", query: "WEED" },
            });

            return { thought: null };
          },
        });
        await agent.beatAt(AT);
        const chest = agent.state?.chest;

        const matches = inBox(sql, [], 1, loadWorld(sql)?.search).map(
          (p) => p.id
        );

        agent.useMind(placing(1, "mouth"));
        await agent.beatAt(AT + STEP);
        const shown = agent.state?.display ?? [];

        return {
          matches,
          chest,
          shown,
          page: agent.readGallery()?.things.at(-1),
          stored: inBox(sql, shown, 1, "weed").map((p) => p.id),
          exact: inBox(sql, shown, 1, "Kite 2").map((p) => p.id),
          number: inBox(sql, shown, 1, "2").map((p) => p.id),
          literal: inBox(sql, shown, 1, "%"),
          search: loadWorld(sql)?.search,
        };
      }
    );

    expect(result).toMatchObject({
      matches: [2, 1],
      chest: [{ id: 10 }, { id: 9 }],
      shown: [{ id: 1, spot: "mouth" }],
      page: { mount: "stand", since: 1, daysHere: 0 },
      stored: [2],
      exact: [2],
      number: [2],
      literal: [],
      search: null,
    });
  });

  it("carries the same thing from the bed to the workbench in the chest", async () => {
    const trail = await runInDurableObject(
      env.CreatureAgent.getByName("travelling-kite"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        migrate(sql);
        saveClock(sql, { realAt: Date.now(), scale: 1, worldAt: AT });
        saveWorld(sql, createWorld(1, AT));
        saveLoop(sql, createLoop(AT));
        await agent.lifecycle.start();
        gallery(sql, 3);
        agent.useMind(placing(1, "bedside"));
        await agent.beatAt(AT);
        const home = agent.state?.display;
        agent.useMind(placing(1, "store"));
        await agent.beatAt(AT + STEP);
        const stored = agent.state?.display;
        const box = inBox(sql, stored ?? [], 1).map(({ id }) => id);
        agent.useMind({
          moderate: trustWords,
          takeTurn: async (_seen, act) => {
            await act({
              action: { type: "go_to", place: "wreck" },
              id: "walk",
            });

            return { thought: null };
          },
        });
        await agent.beatAt(AT + 2 * STEP);
        agent.useMind(placing(1, "bench"));
        await agent.beatAt(AT + 4 * STEP);
        const wreck = agent.state?.display;

        return {
          home,
          stored,
          box,
          wreck,
          left: inBox(sql, wreck ?? [], 1).map(({ id }) => id),
          page: agent.readGallery()?.things.at(-1),
          diary: agent
            .readDiary(null)
            ?.entries.filter(({ kind }) => kind === "arranged")
            .map(({ text }) => text),
        };
      }
    );

    expect(trail).toMatchObject({
      home: [{ id: 1, spot: "bedside" }],
      stored: [],
      box: [1, 3, 2],
      wreck: [{ id: 1, spot: "bench" }],
      left: [3, 2],
      page: { id: 1, spot: "bench" },
    });
    expect(trail.diary).toHaveLength(3);
    expect(trail.diary).toContain("Kotako put “Kite 1” away in the chest.");
  });

  it("keeps each choice through a restart, replacement and a final goodbye", async () => {
    const stub = env.CreatureAgent.getByName("kite-home");

    // Eviction waits for timers. Leave the turn's 25-second timeout out of this restart.
    const limit = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(new AbortController().signal);

    const before = await runInDurableObject(
      stub,
      async (agent: CreatureAgent, state) => {
        await agent.lifecycle.start();
        const { sql } = state.storage;
        saveWorld(sql, createWorld(1, AT));
        saveLoop(sql, createLoop(AT));
        gallery(sql, 3);
        agent.useMind(placing(1, "bedside"));
        await agent.beatAt(AT);

        return { display: agent.state?.display, page: agent.readGallery() };
      }
    );

    expect(before.display).toMatchObject([
      { id: 1, spot: "bedside", title: "Kite 1" },
    ]);
    expect(before.page?.things.at(-1)?.spot).toBe("bedside");
    limit.mockRestore();
    await evictDurableObject(stub);

    const after = await runInDurableObject(
      stub,
      async (agent: CreatureAgent, state) => {
        await agent.lifecycle.start();
        const saved = agent.state?.display;
        agent.useMind(placing(2, "bedside"));
        await agent.beatAt(AT + STEP);
        const replaced = agent.state?.display;
        const [first] = inBox(state.storage.sql, replaced ?? [], 1);
        agent.useMind(placing(2, "discard"));
        await agent.beatAt(AT + 2 * STEP);
        agent.useMind(placing(2, "mouth"));
        await agent.beatAt(AT + 3 * STEP);

        return {
          saved,
          replaced,
          first,
          display: agent.state?.display,
          page: agent.readGallery(),
          events: agent.state?.events.map(({ kind }) => kind),
          picture: agent.madePicture(2),
          kept: inBox(state.storage.sql, [], 1).map(({ id }) => id),
        };
      }
    );

    expect(after).toMatchObject({
      saved: before.display,
      replaced: [{ id: 2, spot: "bedside" }],
      first: { id: 1 },
      display: [],
      events: ["refused", "arranged", "arranged", "arranged"],
      kept: [1, 3],
      picture: "made/2.png",
      page: {
        things: [{ spot: "stored" }, { spot: "discarded" }, { spot: "stored" }],
      },
    });
  });
});
