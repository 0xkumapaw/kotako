import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import { queueTrade } from "../../src/server/db/pocket.ts";
import { loadLoop } from "../../src/server/db/store.ts";
import type { Send } from "../../src/server/jobs/coin.ts";
import { isList, isObject, readJson } from "../../src/server/json.ts";
import type { Mind } from "../../src/server/mind/mind.ts";
import type {
  Observation,
  PocketSeen,
} from "../../src/server/mind/observation.ts";
import {
  PRICES_EVERY_MS,
  SCAN_EVERY_MS,
  TRADE_KEPT_MS,
  WORTH_EVERY_MS,
} from "../../src/server/pocket.ts";
import type { Action, ActionResult } from "../../src/world/actions.ts";
import { MINUTE } from "../../src/world/clock.ts";
import { TRADE_PLACE } from "../../src/world/wares.ts";
import { createFakeJupiter, emptyMarket } from "../fake-jupiter-api.ts";
import type { FakeCoin, FakeMarket } from "../fake-jupiter-api.ts";
import { begin } from "./calf-reef.ts";

/**
 * Kotako's pocket, on a reef the tests gave one: the market is the pretend
 * Jupiter and Solana a few accounts made up here, so nothing leaves the
 * machine, and every swap is practice.
 */

const ORIGIN = "http://kotako.test";

/** Longer than the crawl from anywhere to the Pass. */
const WALK_MS = 30 * MINUTE;

/** Longer than a swap takes, and than the turtle wants between two. */
const BETWEEN_MS = 30 * MINUTE;

const coin = (symbol: string, change: Partial<FakeCoin> = {}): FakeCoin => ({
  decimals: 6,
  mint: `${symbol}mint`,
  symbol,
  usd: 0.01,
  ...change,
});

/** A market that lists the coins it is given, with SOL at a hundred dollars. */
const marketOf = (...coins: FakeCoin[]): FakeMarket => {
  const market = emptyMarket();
  market.coins = coins;
  market.lists = { toptraded: coins.map(({ mint }) => mint), toptrending: [] };

  return market;
};

/** The coin a market has by its ticker. */
const coinOf = (market: FakeMarket, symbol: string): FakeCoin => {
  const found = market.coins.find((one) => one.symbol === symbol);

  if (found === undefined) {
    throw new Error(`The market has no ${symbol}.`);
  }

  return found;
};

/** A coin's own account on Solana: an ordinary one, that nobody can add to or freeze. */
const MINT_ACCOUNT = {
  data: {
    parsed: {
      info: {
        decimals: 6,
        freezeAuthority: null,
        mintAuthority: null,
        supply: "1000000000000",
      },
      type: "mint",
    },
    program: "spl-token",
  },
  owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
};

/** A Solana that has an ordinary coin at every address, unless it is down. */
const solana =
  (state: { down: boolean }): Send =>
  (_url, init) => {
    const question = readJson(String(init.body));

    const [mints] =
      isObject(question) && isList(question.params) ? question.params : [];

    return Promise.resolve(
      state.down
        ? Response.json({
            error: { code: 429, message: "Too many requests" },
            id: 1,
            jsonrpc: "2.0",
          })
        : Response.json({
            id: 1,
            jsonrpc: "2.0",
            result: {
              value: isList(mints) ? mints.map(() => MINT_ACCOUNT) : [],
            },
          })
    );
  };

/** What a mind of the tests' own saw, and how what it tried went. */
interface Seen {
  observations: Observation[];
  results: ActionResult[];
}

const nothingSeen = (): Seen => ({ observations: [], results: [] });

/**
 * A mind that crawls to the Pass and, once there, does whatever it is told
 * to with the pocket it is shown. Words are checked by it: anything foul
 * fails.
 */
const trader = (
  seen: Seen,
  choose: (pocket: PocketSeen | null) => Action[]
): Mind => ({
  moderate: (text) => Promise.resolve(!text.includes("foul")),
  takeTurn: async (observation, act) => {
    seen.observations.push(observation);

    if (observation.place !== TRADE_PLACE) {
      await act({
        action: { place: TRADE_PLACE, type: "go_to" },
        id: `trader-${observation.heartbeat}`,
      });

      return { thought: null };
    }

    for (const [index, action] of choose(observation.pocket).entries()) {
      seen.results.push(
        // oxlint-disable-next-line no-await-in-loop -- actions happen in order.
        await act({ action, id: `trader-${observation.heartbeat}-${index}` })
      );
    }

    return { thought: null };
  },
});

/** A buy of the first shell the turtle carries that Kotako does not hold. */
const buyNew = (pocket: PocketSeen | null): Action[] => {
  const held = new Set(pocket?.held.map(({ shell }) => shell));
  const ware = pocket?.turtle?.wares.find(({ shell }) => !held.has(shell));

  return ware === undefined
    ? []
    : [
        {
          floor: 20,
          shell: ware.shell,
          size: "middle",
          target: 60,
          type: "buy_shell",
          why: "more are taking it up than letting it go",
        },
      ];
};

/** A sale of the first shell Kotako holds. */
const sellFirst = (pocket: PocketSeen | null): Action[] => {
  const [held] = pocket?.held ?? [];

  return held === undefined
    ? []
    : [{ shell: held.shell, type: "sell_shell", why: "it has done enough" }];
};

/**
 * Starts a reef with a pocket of five SOL and the market it is given, finds
 * the turtle's shells, and gives ten in the morning.
 */
const beginWith = async (
  agent: CreatureAgent,
  sql: SqlStorage,
  market: FakeMarket,
  mind: Mind
): Promise<number> => {
  const ten = await begin(agent, sql);
  agent.usePocket("5", createFakeJupiter(market));
  agent.useSolana(solana({ down: false }));
  agent.useMind(mind);
  agent.tendPocket(Date.now());
  await agent.whenTraded();

  return ten;
};

/** Sees to the pocket at a moment, and waits for it. */
const tend = async (agent: CreatureAgent, real: number): Promise<boolean> => {
  const begun = agent.tendPocket(real);
  await agent.whenTraded();

  return begun;
};

const tradesIn = (sql: SqlStorage) =>
  sql
    .exec(
      "SELECT side, cause, symbol, status, trouble, lamports, cost FROM trades ORDER BY id"
    )
    .toArray();

/** What anyone watching was shown of the swaps, oldest first. */
const tradedIn = (sql: SqlStorage) =>
  sql
    .exec("SELECT text, link FROM events WHERE kind = 'traded' ORDER BY rowid")
    .toArray();

/** What only Kotako is told of the swaps it has yet to hear of. */
const asidesIn = (sql: SqlStorage) =>
  (loadLoop(sql)?.inbox ?? [])
    .filter(({ kind }) => kind === "traded")
    .map(({ aside }) => aside);

describe("Kotako's pocket", () => {
  it("is not there on a reef that was given none", async () => {
    const seen = nothingSeen();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("no-pocket"),
      async (agent: CreatureAgent, state) => {
        const ten = await begin(agent, state.storage.sql);

        agent.useMind(
          trader(seen, () => [
            { shell: "spotted cowrie", type: "sell_shell", why: "to see" },
          ])
        );
        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);

        return {
          page: agent.readPocket(),
          shown: agent.state?.pocket,
          tended: agent.tendPocket(Date.now()),
          told: agent.tellTrades(ten + WALK_MS),
        };
      }
    );

    const answer = await exports.default.fetch(
      new Request(`${ORIGIN}/api/pocket`)
    );

    expect(result).toStrictEqual({
      page: null,
      shown: undefined,
      tended: false,
      told: false,
    });
    expect(seen.observations.at(-1)?.pocket).toBeNull();
    expect(seen.results).toStrictEqual([
      { ok: false, reason: "The turtle has nothing to swap." },
    ]);
    expect(answer.status).toBe(404);
  });

  it("buys a shell the turtle carries and sells it back, for practice", async () => {
    const seen = nothingSeen();
    const market = marketOf(coin("COW"));
    let choose = buyNew;

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-buy-and-a-sale"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;

        const ten = await beginWith(
          agent,
          sql,
          market,
          trader(seen, (pocket) => choose(pocket))
        );

        const found = agent.readPocket();
        const idle = agent.tendPocket(Date.now());
        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
        const waiting = tradesIn(sql);
        const begun = agent.tendPocket(Date.now());
        const again = agent.tendPocket(Date.now());
        await agent.whenTraded();
        const told = agent.tellTrades(ten + WALK_MS + MINUTE);
        const retold = agent.tellTrades(ten + WALK_MS + 2 * MINUTE);
        const bought = agent.readPocket();
        choose = sellFirst;
        await agent.beatAt(ten + WALK_MS + BETWEEN_MS);
        await tend(agent, Date.now());
        agent.tellTrades(ten + WALK_MS + BETWEEN_MS + MINUTE);

        return {
          again,
          asides: asidesIn(sql),
          begun,
          bought,
          events: tradedIn(sql),
          found,
          idle,
          retold,
          shown: agent.state?.pocket,
          sold: agent.readPocket(),
          told,
          waiting,
        };
      }
    );

    const [ware] = result.found?.carried ?? [];
    const shell = ware?.shell ?? "";

    expect(shell).not.toBe("");
    expect({ ...result, results: seen.results }).toMatchObject({
      // What it cost is told to Kotako alone, and is kept for nobody else.
      asides: ["It cost you 0.25, so you came out even."],
      bought: {
        held: [{ cost: 0.25, floor: 20, shell, target: 60, worth: 0.25 }],
        made: 1,
        sol: 4.75,
        trades: [
          {
            cause: "asked",
            coins: 2500,
            made: true,
            practice: true,
            side: "buy",
            sol: 0.25,
            symbol: "COW",
            why: "more are taking it up than letting it go",
          },
        ],
        worth: 5,
      },
      events: [
        {
          link: "/pocket",
          text: `Kotako gave the turtle 0.25 sand dollars for the ${shell}.`,
        },
        {
          link: "/pocket",
          text: `Kotako gave the turtle back the ${shell} for 0.25 sand dollars.`,
        },
      ],
      // The scan found the one coin, and gave it a shell's name.
      found: {
        carried: [{ mint: "COWmint", symbol: "COW" }],
        held: [],
        practice: true,
        seed: 5,
        sol: 5,
        worth: 5,
      },
      results: [{ ok: true }, { ok: true }],
      retold: false,
      shown: true,
      sold: {
        held: [],
        losses: 0,
        made: 2,
        realised: 0,
        sol: 5,
        trades: [{ cost: 0.25, side: "sell", sol: 0.25 }, { side: "buy" }],
        wins: 0,
      },
      told: true,
      // The swap is written down before anything is done about it.
      waiting: [
        { cause: "asked", side: "buy", status: "waiting", symbol: "COW" },
      ],
    });
    // Nothing is due straight after a round, and one round runs at a time.
    expect([result.idle, result.begun, result.again]).toStrictEqual([
      false,
      true,
      false,
    ]);
    // At the Pass the mind is shown the turtle, and no coin's own name. What
    // came of the swap is news to it at its next turn.
    expect(seen.observations).toMatchObject([
      {},
      {
        pocket: {
          turtle: {
            light: false,
            readyInSeconds: 0,
            sizes: { full: 0.5, middle: 0.25, small: 0.125 },
            tradesLeft: 4,
            wares: [{ shell }],
          },
        },
      },
      {
        news: [
          {
            aside:
              "The turtle will take it back if it falls 20% under that or climbs 60% over it.",
            kind: "traded",
            text: `Kotako gave the turtle 0.25 sand dollars for the ${shell}.`,
          },
          { kind: "finished" },
        ],
        pocket: { turtle: { tradesLeft: 3 } },
      },
    ]);
    expect(JSON.stringify(seen.observations[1]?.pocket)).not.toContain("COW");
  });

  it("is told whether it has been to see the turtle today, wherever it has gone since", async () => {
    const seen = nothingSeen();

    await runInDurableObject(
      env.CreatureAgent.getByName("a-look-at-the-turtle"),
      async (agent: CreatureAgent, state) => {
        const ten = await beginWith(
          agent,
          state.storage.sql,
          marketOf(coin("COW")),
          // It crawls to the Pass, and then home again.
          trader(seen, () => [{ place: "den", type: "go_to" }])
        );

        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
        await agent.beatAt(ten + 2 * WALK_MS);
      }
    );

    expect(
      seen.observations.map(({ place, pocket }) => [
        place === TRADE_PLACE,
        pocket?.looked,
      ])
    ).toStrictEqual([
      [false, false],
      [true, true],
      [false, true],
    ]);
  });

  it("has the turtle take a shell back at its floor or its target, unasked", async () => {
    const seen = nothingSeen();
    const market = marketOf(coin("COW"), coin("EEL"));

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-floor-and-a-target"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await beginWith(agent, sql, market, trader(seen, buyNew));
        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
        await tend(agent, Date.now());
        await agent.beatAt(ten + WALK_MS + BETWEEN_MS);
        await tend(agent, Date.now());
        agent.tellTrades(ten + WALK_MS + BETWEEN_MS + MINUTE);
        const held = agent.readPocket()?.held.length;
        // One falls by three parts in ten, and the other doubles.
        coinOf(market, "COW").usd = 0.007;
        coinOf(market, "EEL").usd = 0.02;
        const soon = await tend(agent, Date.now() + PRICES_EVERY_MS - 1000);
        const due = await tend(agent, Date.now() + PRICES_EVERY_MS);
        agent.tellTrades(ten + WALK_MS + 2 * BETWEEN_MS);

        return {
          asides: asidesIn(sql).slice(2),
          due,
          events: tradedIn(sql).slice(2),
          held,
          page: agent.readPocket(),
          soon,
          trades: tradesIn(sql).slice(2),
        };
      }
    );

    expect(seen.results).toMatchObject([{ ok: true }, { ok: true }]);
    expect(result).toMatchObject({
      asides: [
        "It cost you 0.25, so you came out 0.075 behind.",
        "It cost you 0.25, so you came out 0.25 ahead.",
      ],
      // What is held is priced every so often, and no sooner.
      due: true,
      held: 2,
      page: {
        held: [],
        losses: 1,
        made: 4,
        realised: 0.175,
        sol: 5.175,
        wins: 1,
      },
      soon: false,
      trades: [
        { cause: "floor", side: "sell", status: "made", symbol: "COW" },
        { cause: "target", side: "sell", status: "made", symbol: "EEL" },
      ],
    });
    expect(String(result.events[0]?.text)).toContain(
      "fell to its floor, and the turtle took it back for 0.175 sand dollars."
    );
    expect(String(result.events[1]?.text)).toContain(
      "reached its target, and the turtle took it back for 0.5 sand dollars."
    );
  });

  it("tries again a sale the turtle could not make unasked, and tells nobody of the tries", async () => {
    const market = marketOf(coin("COW"));

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-sale-that-stuck"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;

        const ten = await beginWith(
          agent,
          sql,
          market,
          trader(nothingSeen(), buyNew)
        );

        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
        await tend(agent, Date.now());
        agent.tellTrades(ten + WALK_MS + MINUTE);
        const cow = coinOf(market, "COW");
        cow.usd = 0.005;
        cow.stuck = true;
        await tend(agent, Date.now() + PRICES_EVERY_MS);
        const stuck = tradesIn(sql);
        const told = agent.tellTrades(ten + WALK_MS + 2 * MINUTE);
        cow.stuck = false;
        await tend(agent, Date.now() + 2 * PRICES_EVERY_MS);

        return { stuck, told, trades: tradesIn(sql) };
      }
    );

    expect(result.stuck).toMatchObject([{ side: "buy", status: "made" }]);
    expect(result.stuck).toHaveLength(1);
    expect(result.told).toBeFalsy();
    expect(result.trades).toMatchObject([
      { side: "buy" },
      { cause: "floor", lamports: 125_000_000, side: "sell", status: "made" },
    ]);
  });

  it("is refused what the pocket's rules do not allow, and nothing is written down", async () => {
    const seen = nothingSeen();
    const market = marketOf(coin("COW"));

    const trades = await runInDurableObject(
      env.CreatureAgent.getByName("refused-swaps"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;

        const tries: Action[] = [
          {
            floor: 20,
            shell: "No Such Shell",
            size: "full",
            target: 60,
            type: "buy_shell",
            why: "to see",
          },
          { shell: "no such shell", type: "sell_shell", why: "to see" },
          { shell: "no such shell", type: "sell_shell", why: "foul words" },
        ];

        const ten = await beginWith(
          agent,
          sql,
          market,
          trader(seen, () => tries.splice(0, 1))
        );

        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
        await agent.beatAt(ten + WALK_MS + MINUTE);
        await agent.beatAt(ten + WALK_MS + 2 * MINUTE);

        return tradesIn(sql);
      }
    );

    expect(seen.results).toMatchObject([
      {
        ok: false,
        reason: 'The turtle has no shell called "no such shell" just now.',
      },
      { ok: false, reason: 'You hold no shell called "no such shell".' },
      { ok: false },
    ]);
    expect(trades).toStrictEqual([]);
  });

  it("tells Kotako of a swap that could not be made, and leaves the pocket as it was", async () => {
    const seen = nothingSeen();
    const market = marketOf(coin("COW"), coin("EEL"));

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("swaps-unmade"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await beginWith(agent, sql, market, trader(seen, buyNew));
        await agent.beatAt(ten);
        await agent.beatAt(ten + WALK_MS);
        // The turtle wants too much for it, by the time the swap is made.
        coinOf(market, "COW").loss = 0.1;
        await tend(agent, Date.now());
        agent.tellTrades(ten + WALK_MS + MINUTE);
        coinOf(market, "COW").loss = 0;
        // It is asked for again, and the turtle has stopped carrying it by
        // the time the swap is made.
        await agent.beatAt(ten + WALK_MS + BETWEEN_MS);
        market.lists.toptraded = ["EELmint"];
        await tend(agent, Date.now() + SCAN_EVERY_MS);

        const asked = {
          at: ten,
          callId: null,
          cause: "asked",
          day: 1,
          decimals: 6,
          floor: 20,
          realAt: Date.now() + SCAN_EVERY_MS,
          shell: "old one",
          size: "small",
          symbol: "EEL",
          target: 60,
          why: null,
        } as const;

        // One that waited too long, and one for a shell that is not held.
        queueTrade(sql, {
          ...asked,
          mint: "EELmint",
          realAt: Date.now() - TRADE_KEPT_MS - MINUTE,
          side: "buy",
        });
        queueTrade(sql, { ...asked, mint: "GONEmint", side: "sell" });
        await tend(agent, Date.now() + SCAN_EVERY_MS + 1000);
        agent.tellTrades(ten + WALK_MS + BETWEEN_MS + MINUTE);

        return {
          events: tradedIn(sql),
          page: agent.readPocket(),
          trades: tradesIn(sql),
        };
      }
    );

    const shell = seen.observations[1]?.pocket?.turtle?.wares[0]?.shell ?? "";

    expect(seen.results).toMatchObject([{ ok: true }, { ok: true }]);
    // A swap that came to nothing is not one of the day's four.
    expect(seen.observations[2]?.pocket?.turtle?.tradesLeft).toBe(4);
    expect(result.trades).toMatchObject([
      { side: "buy", status: "failed", symbol: "COW", trouble: "dear" },
      { side: "buy", status: "failed", symbol: "COW", trouble: "unmade" },
      { side: "buy", status: "failed", symbol: "EEL", trouble: "unmade" },
      { side: "sell", status: "failed", trouble: "unmade" },
    ]);
    expect(result.page).toMatchObject({
      carried: [{ symbol: "EEL" }],
      held: [],
      made: 0,
      sol: 5,
    });
    expect(result.events.map(({ text }) => text)).toStrictEqual([
      `The turtle wanted too much for the ${shell}, and nothing changed hands.`,
      `The turtle could not make the swap for the ${shell}, and nothing changed hands.`,
      "The turtle could not make the swap for the old one, and nothing changed hands.",
      "The turtle could not make the swap for the old one, and nothing changed hands.",
    ]);
  });

  it("carries on with what it had when the market or Solana cannot be reached", async () => {
    const market = marketOf(coin("COW"));
    const chain = { down: true };

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("out-of-reach"),
      async (agent: CreatureAgent, state) => {
        await begin(agent, state.storage.sql);
        agent.usePocket("5", createFakeJupiter(market));
        agent.useSolana(solana(chain));
        // Solana is down: the scan fails, and the turtle carries nothing.
        await tend(agent, Date.now());
        const none = agent.readPocket();
        // The market is down: the round fails, and is not begun again
        // until it is next due.
        chain.down = false;
        market.busy = ["/price/v3"];
        await tend(agent, Date.now() + SCAN_EVERY_MS);
        const still = agent.readPocket();
        const early = agent.tendPocket(Date.now() + SCAN_EVERY_MS + 1000);
        market.busy = [];
        // The market says nothing of what SOL is worth: nothing is scanned.
        market.garbled = "{}";
        await tend(agent, Date.now() + 2 * SCAN_EVERY_MS);
        const unpriced = agent.readPocket();
        market.garbled = null;
        await tend(agent, Date.now() + 3 * SCAN_EVERY_MS);
        const found = agent.readPocket();

        await tend(
          agent,
          Date.now() + 3 * SCAN_EVERY_MS + WORTH_EVERY_MS + 1000
        );

        return {
          early,
          found,
          line: agent.readPocket()?.line,
          none,
          still,
          unpriced,
        };
      }
    );

    expect(result).toMatchObject({
      early: false,
      found: { carried: [{ symbol: "COW" }] },
      // What the pocket comes to is written down once an hour.
      line: [{ worth: 5 }, { worth: 5 }],
      none: { carried: [], line: [{ worth: 5 }] },
      still: { carried: [] },
      unpriced: { carried: [] },
    });
  });
});
