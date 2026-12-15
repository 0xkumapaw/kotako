import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { CALF_IDLE_MS } from "../../src/server/calf-loop.ts";
import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import {
  CALF_LINES_A_DAY,
  CALF_TURNS_A_DAY,
} from "../../src/server/creature-agent.ts";
import {
  loadCalf,
  loadWorld,
  migrate,
  saveCalf,
} from "../../src/server/db/store.ts";
import type {
  CalfMind,
  CalfSeen,
  CalfTurn,
} from "../../src/server/jobs/calf.ts";
import type { Mind } from "../../src/server/mind/mind.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import type { Observation } from "../../src/server/mind/observation.ts";
import type { ActionResult } from "../../src/world/actions.ts";
import { CALF_NAME, CALF_PLACE } from "../../src/world/calf.ts";
import { HOUR, MINUTE } from "../../src/world/clock.ts";
import { dayNumber } from "../../src/world/creature.ts";
import { begin, settledIn } from "./calf-reef.ts";

/**
 * The whale's calf, in a world with no key of any kind: it goes by the
 * stand-in unless a test gives it a mind of the tests' own.
 */

const ORIGIN = "http://kotako.test";

/** Longer than the crawl from anywhere to the Drop-off. */
const WALK_MS = 5 * MINUTE;

/** What a mind of the tests' own saw, and how what it tried went. */
interface Seen {
  observations: Observation[];
  results: ActionResult[];
}

const nothingSeen = (): Seen => ({ observations: [], results: [] });

/**
 * A mind for Kotako that crawls to the Drop-off and writes to the calf
 * there, whatever it is told of the calf, unless it is told to wait. Words
 * are checked by it: anything foul fails.
 */
const chatty = (seen: Seen, line = "oi. up there"): Mind => ({
  moderate: (text) => Promise.resolve(!text.includes("foul")),
  takeTurn: async (observation, act) => {
    seen.observations.push(observation);
    const waiting = (observation.calf?.readyInSeconds ?? 0) > 0;

    if (observation.place !== CALF_PLACE) {
      await act({
        action: { place: CALF_PLACE, type: "go_to" },
        id: `chatty-${observation.heartbeat}`,
      });
    } else if (waiting) {
      await act({
        action: { minutes: 1, type: "wait" },
        id: `chatty-${observation.heartbeat}`,
      });
    } else {
      seen.results.push(
        await act({
          action: { text: line, type: "write_to_calf" },
          id: `chatty-${observation.heartbeat}`,
        })
      );
    }

    return { thought: null };
  },
});

/** What a turn of the calf's might cost. */
const SPEND = {
  dollars: 0.0004,
  model: "a-model-to-sing",
  usage: { cached: 40, input: 100, output: 20, reasoning: 0 },
};

/** A turn of the calf's, as its mind might make it. */
const turn = (
  action: CalfTurn["action"],
  thought: string | null = null
): CalfTurn => ({ action, problem: null, spend: SPEND, thought });

const WAITS = turn({ minutes: 5, type: "wait" });

/**
 * A mind for the calf that makes the turns it is given, in order, and waits
 * once they are used up. It keeps what it was shown each time.
 */
const scripted =
  (seen: CalfSeen[], turns: CalfTurn[]): CalfMind =>
  (shown) => {
    seen.push(shown);

    return Promise.resolve(turns.shift() ?? WAITS);
  };

describe("the whale's calf, with a mind of its own", () => {
  it("is given a turn when one is due, and what it thought and did is shown and written down", async () => {
    const seen: CalfSeen[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("own-mind"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        agent.useMind(chatty(nothingSeen()));
        agent.useCalf(
          scripted(seen, [
            turn({ type: "swim_to", water: "edge" }, "what is down there"),
          ])
        );
        const began = agent.tendCalf(ten, Date.now());
        const busy = agent.readAdmin()?.loop.busy;
        const again = agent.tendCalf(ten + 1000, Date.now());
        await agent.whenSung();
        const doing = agent.state?.calf?.calf.doing;
        const thought = agent.state?.calf?.thought;
        // Its next turn, once it has got there.
        agent.tendCalf(ten + 5 * MINUTE, Date.now());
        await agent.whenSung();
        const page = agent.readAdmin();

        return {
          again,
          began,
          busy,
          doing,
          model: page?.models.calf,
          spent: page?.money.days[0]?.calf,
          spentToday: page?.money.spentToday,
          thought,
          turns: sql
            .exec(
              "SELECT ok, action, accepted, thought, model, dollars FROM calf_turns"
            )
            .toArray(),
        };
      }
    );

    expect(result).toMatchObject({
      // Nothing is begun, and nothing has happened, while a turn is under way.
      again: false,
      began: true,
      busy: ["calf"],
      doing: { kind: "swimming", to: "edge", water: "mother" },
      model: "deepseek-flash",
      thought: "what is down there",
      turns: [
        {
          accepted: 1,
          action: "swim_to edge",
          dollars: 0.0004,
          model: "a-model-to-sing",
          ok: 1,
          thought: "what is down there",
        },
        { accepted: 1, action: "wait 5", ok: 1, thought: null },
      ],
    });
    // It is shown how things are, and nothing of Kotako from up by its
    // mother. The next time, it is shown what it thought and how that went.
    expect(seen).toMatchObject([
      {
        clock: "10:00 am",
        kotako: null,
        last: null,
        news: [],
        talk: [],
        thoughts: [],
      },
      { thoughts: ["what is down there"] },
    ]);
    expect(seen[1]?.last).toContain("swim_to edge: ");
    // What the calf costs is counted with the rest of the day's spending.
    expect([result.spent, result.spentToday]).toStrictEqual([
      expect.closeTo(0.0008, 9),
      expect.closeTo(0.0008, 9),
    ]);
  });

  it("is told to Kotako, and shown, when it sings down at the edge", async () => {
    const seen: CalfSeen[] = [];
    const kotako = nothingSeen();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("sung-at-the-edge"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("edge", ten), nextTurnAt: ten });
        agent.useMind(chatty(kotako));
        agent.useCalf(
          scripted(seen, [turn({ text: "you are SO small", type: "sing" })])
        );
        agent.tendCalf(ten, Date.now());
        await agent.whenSung();
        const shown = agent.state?.calf?.said?.text;
        const told = agent.tellCalf(ten + 1000);
        const again = agent.tellCalf(ten + 2000);
        await agent.beatAt(ten + 3000);

        return {
          again,
          events: sql
            .exec("SELECT kind, text FROM events WHERE kind = 'calf'")
            .toArray(),
          shown,
          sung: sql
            .exec(
              "SELECT line, tell, told_at FROM calf_events WHERE kind = 'said'"
            )
            .toArray(),
          ten,
          told,
        };
      }
    );

    const sang = `${CALF_NAME} sang: “you are SO small”`;

    expect(result).toStrictEqual({
      again: false,
      events: [{ kind: "calf", text: sang }],
      shown: "you are SO small",
      sung: [{ line: "you are SO small", tell: 1, told_at: result.ten + 1000 }],
      ten: result.ten,
      told: true,
    });
    // What it sang is news to Kotako at its next turn.
    expect(kotako.observations[0]?.news.map((event) => event.text)).toContain(
      sang
    );
    // From down at the edge it can see what Kotako is up to.
    expect(seen[0]?.kotako).not.toBeNull();
  });

  it("is heard by nobody when it sings anywhere else", async () => {
    const seen: CalfSeen[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("sung-in-the-deep"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("deep", ten), nextTurnAt: ten });
        agent.useMind(chatty(nothingSeen()));
        agent.useCalf(
          scripted(seen, [turn({ text: "nobody hears this", type: "sing" })])
        );
        agent.tendCalf(ten, Date.now());
        await agent.whenSung();

        return {
          shown: agent.state?.calf?.said?.text,
          sung: sql
            .exec(
              "SELECT line, tell, told_at FROM calf_events WHERE kind = 'said'"
            )
            .toArray(),
          told: agent.tellCalf(ten + 1000),
        };
      }
    );

    // Whoever is following the calf is shown it all the same.
    expect(result).toStrictEqual({
      shown: "nobody hears this",
      sung: [{ line: "nobody hears this", tell: 0, told_at: null }],
      told: false,
    });
    expect(seen[0]?.kotako).toBeNull();
  });

  it("reads what Kotako writes for it down at the edge, and is given a turn at once", async () => {
    const seen: CalfSeen[] = [];
    const kotako = nothingSeen();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("pen-friend"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, settledIn("edge", ten));
        agent.useMind(chatty(kotako));
        agent.useCalf(
          scripted(seen, [turn({ text: "hello down there", type: "sing" })])
        );
        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
        const waiting = sql.exec("SELECT status FROM calf_lines").toArray();
        const heard = agent.tendCalf(ten + WALK_MS + 2000, Date.now());
        await agent.whenSung();

        return {
          events: sql
            .exec("SELECT kind, text, line FROM calf_events ORDER BY id")
            .toArray(),
          heard,
          lines: sql.exec("SELECT said, status FROM calf_lines").toArray(),
          urgent: loadCalf(sql)?.urgent,
          waiting,
        };
      }
    );

    const wrote = `Kotako wrote in ink for ${CALF_NAME}: “oi. up there”`;

    expect(result).toStrictEqual({
      events: [
        { kind: "heard", line: "oi. up there", text: wrote },
        {
          kind: "said",
          line: "hello down there",
          text: `${CALF_NAME} sang: “hello down there”`,
        },
      ],
      heard: true,
      lines: [{ said: "oi. up there", status: "done" }],
      urgent: false,
      waiting: [{ status: "pending" }],
    });
    // Kotako is told of the calf from wherever it is, once the calf is down.
    expect(
      kotako.observations.map((observation) => observation.calf?.here)
    ).toStrictEqual([false, true]);
    expect(kotako.results).toMatchObject([{ ok: true }]);
    // The calf is told what was written, and can see who wrote it.
    expect(seen).toMatchObject([
      {
        news: ["Tako wrote in ink for you: “oi. up there”"],
        talk: ["Tako wrote: “oi. up there”"],
      },
    ]);
    expect(seen[0]?.kotako).not.toBeNull();
  });

  it("has what it thought dropped, and what it went to sing come to nothing, where either is not fit to show", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("foul-mouthed"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("edge", ten), nextTurnAt: ten });
        agent.useMind(chatty(nothingSeen()));
        agent.useCalf(
          scripted(
            [],
            [turn({ text: "a foul song", type: "sing" }, "a foul thought")]
          )
        );
        agent.tendCalf(ten, Date.now());
        await agent.whenSung();

        return {
          last: loadCalf(sql)?.last,
          shown: [agent.state?.calf?.thought, agent.state?.calf?.said],
          sung: sql
            .exec("SELECT line FROM calf_events WHERE kind = 'said'")
            .toArray(),
          told: agent.tellCalf(ten + 1000),
          turns: sql
            .exec(
              "SELECT ok, action, accepted, thought, dollars FROM calf_turns"
            )
            .toArray(),
        };
      }
    );

    expect(result).toStrictEqual({
      last: "What you went to sing came out as nothing. Nothing was sung.",
      shown: [null, null],
      sung: [],
      told: false,
      turns: [
        { accepted: null, action: null, dollars: 0.0004, ok: 1, thought: null },
      ],
    });
  });

  it("writes down a turn that failed with what it cost, and is not asked again for a while", async () => {
    const answers: (() => Promise<CalfTurn>)[] = [
      () => Promise.reject(new TurnError("The answer was cut short.", SPEND)),
      // oxlint-disable-next-line prefer-promise-reject-errors -- anything at all may be thrown at it.
      () => Promise.reject("the line went dead"),
    ];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("cut-short"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("mother", ten), nextTurnAt: ten });
        agent.useMind(chatty(nothingSeen()));
        agent.useCalf(() =>
          (answers.shift() ?? (() => Promise.resolve(WAITS)))()
        );
        agent.tendCalf(ten, Date.now());
        await agent.whenSung();
        const soon = agent.tendCalf(ten + MINUTE, Date.now());
        const later = agent.tendCalf(ten + CALF_IDLE_MS, Date.now());
        await agent.whenSung();

        return {
          later,
          soon,
          turns: sql
            .exec("SELECT ok, error, model, dollars, thought FROM calf_turns")
            .toArray(),
        };
      }
    );

    expect(result).toStrictEqual({
      later: true,
      soon: false,
      turns: [
        {
          dollars: 0.0004,
          error: "The answer was cut short.",
          model: "a-model-to-sing",
          ok: 0,
          thought: null,
        },
        {
          dollars: 0,
          error: "the line went dead",
          model: null,
          ok: 0,
          thought: null,
        },
      ],
    });
  });

  it("goes by the stand-in while Kotako is paused, and once the day's turns are used up", async () => {
    const seen: CalfSeen[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("held-back"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("mother", ten), nextTurnAt: ten });
        agent.useMind(chatty(nothingSeen()));
        agent.useCalf(scripted(seen, []));
        agent.pause();
        agent.tendCalf(ten, Date.now());
        await agent.whenSung();
        const paused = [seen.length, loadCalf(sql)?.turns];
        agent.resume();
        const world = loadWorld(sql);
        const day = world === null ? 0 : dayNumber(world.creature, ten);

        for (let made = 0; made < CALF_TURNS_A_DAY; made += 1) {
          sql.exec(
            `INSERT INTO calf_turns (day, at, real_at, ok, mood, energy, water)
             VALUES (?, ?, 0, 1, 0.5, 0.5, 'mother')`,
            day,
            ten
          );
        }

        agent.tendCalf(ten + HOUR, Date.now());
        await agent.whenSung();

        return { paused, spent: [seen.length, loadCalf(sql)?.turns] };
      }
    );

    expect(result).toStrictEqual({ paused: [0, 1], spent: [0, 2] });
  });

  it("keeps a diary of its own, which is asked for by name", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("diarist"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("edge", ten), nextTurnAt: ten });
        agent.useMind(chatty(nothingSeen()));
        agent.useCalf(
          scripted(
            [],
            [turn({ text: "la la la", type: "sing" }, "the reef looks tiny")]
          )
        );
        agent.tendCalf(ten, Date.now());
        await agent.whenSung();

        const texts = (who: "calf" | "kotako"): string[] =>
          (agent.readDiary(null, who)?.entries ?? []).map(
            (entry) => entry.text
          );

        return { calf: texts("calf"), kotako: texts("kotako") };
      }
    );

    const asked = await exports.default.fetch(
      new Request(`${ORIGIN}/api/diary?who=calf`)
    );

    expect(result.calf.toSorted()).toStrictEqual([
      `${CALF_NAME} sang: “la la la”`,
      "the reef looks tiny",
    ]);
    expect(result.kotako).not.toContain("the reef looks tiny");
    expect(asked.status).toBe(200);
    await expect(asked.json()).resolves.toMatchObject({ day: 1, today: 1 });
  });
});

describe("the whale's calf, with no mind of its own", () => {
  it("is not there to tend before there is a reef", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("no-reef-yet"),
      (agent: CreatureAgent, state) => {
        migrate(state.storage.sql);

        return [agent.tendCalf(0, 0), agent.tellCalf(0)];
      }
    );

    expect(result).toStrictEqual([false, false]);
  });

  it("looks after itself by the stand-in, which thinks nothing and costs nothing", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("stand-in-calf"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        const first = agent.tendCalf(ten, Date.now());
        const next = agent.tendCalf(ten + 1000, Date.now());

        for (let at = ten + MINUTE; at < ten + 3 * HOUR; at += MINUTE) {
          agent.tendCalf(at, Date.now());
        }

        return {
          asked: sql.exec("SELECT id FROM calf_turns").toArray(),
          did: sql.exec("SELECT COUNT(*) AS count FROM calf_events").one()
            .count,
          first,
          next,
          thought: agent.state?.calf?.thought,
          turns: loadCalf(sql)?.turns ?? 0,
        };
      }
    );

    expect(result).toMatchObject({
      asked: [],
      first: true,
      next: false,
      thought: null,
    });
    expect(result.turns).toBeGreaterThan(3);
    expect(Number(result.did)).toBeGreaterThan(1);
  });
});

describe("writing to the whale's calf", () => {
  it("is not offered, and is turned down, where the calf has no mind to read with", async () => {
    const seen = nothingSeen();

    const lines = await runInDurableObject(
      env.CreatureAgent.getByName("no-reader"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, settledIn("edge", ten));
        agent.useMind(chatty(seen));
        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);

        return sql.exec("SELECT id FROM calf_lines").toArray();
      }
    );

    expect(
      seen.observations.map((observation) => observation.calf)
    ).toStrictEqual([null, null]);
    expect(seen.results).toStrictEqual([
      {
        ok: false,
        reason: `${CALF_NAME} is too far off to make out your ink just now.`,
      },
    ]);
    expect(lines).toStrictEqual([]);
  });

  it("is turned down while the calf is anywhere but down at the edge", async () => {
    const seen = nothingSeen();

    await runInDurableObject(
      env.CreatureAgent.getByName("not-down"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, settledIn("surface", ten));
        agent.useMind(chatty(seen));
        agent.useCalf(scripted([], []));
        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
      }
    );

    expect(
      seen.observations.map((observation) => observation.calf)
    ).toStrictEqual([null, null]);
    expect(seen.results).toStrictEqual([
      { ok: false, reason: `${CALF_NAME} is not down at the edge just now.` },
    ]);
  });

  it("is turned down once the day's lines are all written", async () => {
    const seen = nothingSeen();

    await runInDurableObject(
      env.CreatureAgent.getByName("read-out"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, settledIn("edge", ten));
        agent.useMind(chatty(seen));
        agent.useCalf(scripted([], []));
        const world = loadWorld(sql);
        const day = world === null ? 0 : dayNumber(world.creature, ten);

        for (let line = 0; line < CALF_LINES_A_DAY; line += 1) {
          sql.exec(
            `INSERT INTO calf_lines (call_id, day, at, real_at, said, status)
             VALUES (?, ?, ?, ?, 'hello', 'done')`,
            `earlier-${line}`,
            day,
            ten,
            Date.now()
          );
        }

        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
      }
    );

    expect(seen.results).toStrictEqual([
      {
        ok: false,
        reason: `${CALF_NAME} has had enough of reading for today.`,
      },
    ]);
  });
});
