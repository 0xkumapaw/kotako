import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { REAL_DAY_MS, spendingDayStart } from "../../../src/server/budget.ts";
import type { CreatureAgent } from "../../../src/server/creature-agent.ts";
import { takePearl } from "../../../src/server/db/pearls.ts";
import type { Seat } from "../../../src/server/fishes.ts";
import { SHELLS_EVERY_MS } from "../../../src/server/jobs/shell.ts";
import { PEARL_KEPT_MS, PURSE_EVERY_MS } from "../../../src/server/pearls.ts";
import { ASK_MESSAGE, FISH_MESSAGE } from "../../../src/world/fish.ts";
import { PEARL_MESSAGE } from "../../../src/world/pearl.ts";
import { CREATURE_NAME } from "../../../src/world/viewer.ts";
import { createFakeSolana } from "../../fake-solana-rpc.ts";
import type { FakeSolana } from "../../fake-solana-rpc.ts";

/**
 * The pearl hunt: a holder's fish swims up to a pearl, and what it comes to
 * is owed to their wallet and sent the way a shell is. The Solana is a
 * pretend one, and the wallet pearls are sent from is only the tests'.
 */

const SECRET =
  "3bToozbJ3dM7nF8xF1SCh1doH2ieJSrvukFSSHLpTEfUb1xQxhnh3EV7sug1DxigJbBR3ZaMWef57RQkrSBbXQy6";

const ANNA = "ah2QheH5B2hWPmcdXiJABhkpzDdY8kHwtqnZXfUtYsy";
const BEN = "BzBEK8eeTv4n9ZzyQjnt1b9xXEZHKzdUDxTShdr5bN1L";
const PEARL = 20_000_000;

/** Where the tests' one pearl is, and well off from it. */
const THERE = { x: 420, y: 300 };
const FAR = { x: 900, y: 80 };

/** What a wallet has to hold, and for how many days, to look for pearls. */
const ENOUGH = { coins: 1000, days: 7 };

interface Frame {
  type: string;
  at?: { x: number; y: number } | null;
  found?: number | null;
  heat?: string | null;
  standing?: string;
}

/**
 * The time the tests tell the reef. The one reef is every test's and goes by
 * what it was last told, so this only ever goes on, and the reef's own ticks,
 * which are behind it, have nothing to see to.
 */
let clock = Date.now();

const later = (ms: number): number => {
  clock += ms;

  return clock;
};

const reef = () => env.CreatureAgent.getByName(CREATURE_NAME);

const connect = async (address: string) => {
  const response = await exports.default.fetch(
    new Request(
      `http://kotako.test/agents/creature-agent/${CREATURE_NAME}?_pk=${address}`,
      { headers: { "CF-Connecting-IP": address, Upgrade: "websocket" } }
    )
  );

  const socket = response.webSocket;

  if (!socket) {
    throw new Error(`Expected a WebSocket, got status ${response.status}.`);
  }

  const frames: Frame[] = [];
  socket.addEventListener("message", (event) => {
    // SAFETY: the agent sends nothing but JSON objects that say their type.
    frames.push(JSON.parse(String(event.data)) as Frame);
  });
  socket.accept();
  await expect
    .poll(() => frames.some(({ type }) => type === FISH_MESSAGE))
    .toBeTruthy();

  return { address, frames, socket };
};

type Viewer = Awaited<ReturnType<typeof connect>>;

/** What a viewer has been told of the hunt, first to last. */
const told = ({ frames }: Viewer): Frame[] =>
  frames.filter(({ type }) => type === PEARL_MESSAGE);

/** Has a viewer be a holder's fish at rest somewhere. */
const put = async (
  { address }: Viewer,
  wallet: string | null,
  at: { x: number; y: number },
  holds = ENOUGH
): Promise<void> => {
  await runInDurableObject(reef(), (agent: CreatureAgent) => {
    const viewer = agent.getConnection<Seat>(address);
    const seat = viewer?.state;

    if (!viewer || !seat) {
      throw new Error("There is no such viewer.");
    }

    const holder = { ...holds, age: 1, kind: "reef_fish" as const };

    viewer.setState({
      ...seat,
      fish: {
        follows: false,
        from: at,
        gesture: null,
        holder: null,
        hue: 0,
        id: address,
        pattern: 0,
        rise: { at: 0, from: 0, to: 0 },
        setOff: 0,
        to: at,
      },
      holder: wallet === null ? null : holder,
      wallet,
    });
  });
};

/** Starts the reef afresh, with a wallet to send from and one pearl out. */
const begin = async (sol: number): Promise<FakeSolana> => {
  const solana = createFakeSolana({ sol });
  const real = later(PURSE_EVERY_MS);

  await runInDurableObject(reef(), async (agent: CreatureAgent, state) => {
    await agent.onStart();
    agent.useSolana(solana.send);
    agent.useShellWallet(SECRET);
    const { sql } = state.storage;
    sql.exec("DELETE FROM pearls");
    sql.exec("DELETE FROM shells");
    sql.exec(
      "INSERT INTO pearls (day, x, y, opens_at) VALUES (?, ?, ?, 0)",
      spendingDayStart(real),
      THERE.x,
      THERE.y
    );

    for (const viewer of agent.getConnections()) {
      viewer.close(1000, "the last test's");
    }

    // The wallet has to be looked in before any pearl is out.
    agent.tendPearls(real);
    await agent.whenLookedIn();
  });

  return solana;
};

/** Sees to the hunt, and gives how many pearls are out. */
const tend = async (): Promise<number> =>
  await runInDurableObject(reef(), (agent: CreatureAgent) =>
    agent.tendPearls(clock)
  );

const owedIn = async () =>
  await runInDurableObject(reef(), (_agent: CreatureAgent, state) =>
    state.storage.sql
      .exec("SELECT wallet, lamports, status, pearl FROM shells")
      .toArray()
  );

describe("the pearl hunt", () => {
  it("tells a holder how near they are, and where it is only once they see it", async () => {
    await begin(1);
    const viewer = await connect("10.9.0.1");
    await put(viewer, ANNA, FAR);
    const out = await tend();
    await tend();
    await expect.poll(() => told(viewer).length).toBe(1);
    await put(viewer, ANNA, { x: THERE.x + 20, y: THERE.y });
    await tend();
    await expect.poll(() => told(viewer).length).toBe(2);

    expect(out).toBe(1);
    expect(told(viewer)).toMatchObject([
      { at: null, found: null, standing: "hunting" },
      { at: THERE, heat: "seen", standing: "hunting" },
    ]);
    await expect(owedIn()).resolves.toStrictEqual([]);
  });

  it("gives it to the first to swim onto it, once, and sends it to their wallet", async () => {
    const solana = await begin(1);
    const anna = await connect("10.9.1.1");
    const ben = await connect("10.9.1.2");
    await put(anna, ANNA, THERE);
    await put(ben, BEN, THERE);
    const left = await tend();
    await tend();
    await expect.poll(() => told(anna).length + told(ben).length).toBe(2);
    const owed = await owedIn();
    const winner = owed[0]?.wallet === ANNA ? anna : ben;
    const other = winner === anna ? ben : anna;

    const ledger = await runInDurableObject(
      reef(),
      async (agent: CreatureAgent, state) => {
        agent.checkShells(later(SHELLS_EVERY_MS));
        await agent.whenPaid();

        const { signature } = state.storage.sql
          .exec("SELECT signature FROM shells")
          .one();

        solana.chain.statuses[String(signature)] = {
          confirmationStatus: "finalized",
          err: null,
        };
        agent.checkShells(later(SHELLS_EVERY_MS));
        await agent.whenPaid();

        return agent.readShells();
      }
    );

    expect(left).toBe(0);
    expect(owed).toMatchObject([{ lamports: PEARL, pearl: 1, status: "owed" }]);
    expect([told(winner), told(other)]).toMatchObject([
      [{ found: 0.02, standing: "had" }],
      [{ found: null, standing: "none" }],
    ]);
    expect(solana.chain.sent).toHaveLength(1);
    expect(ledger).toMatchObject({
      shells: [{ pearl: true, sol: 0.02 }],
      total: 1,
    });
  });

  it("is had by one finder only, whoever else says they have it", async () => {
    await begin(1);

    const had = await runInDurableObject(
      reef(),
      (_agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const id = Number(sql.exec("SELECT id FROM pearls").one().id);
        const owed = { lamports: PEARL, real: clock };

        return [ANNA, BEN].map((wallet) =>
          takePearl(sql, id, { place: wallet, wallet }, owed)
        );
      }
    );

    expect(had).toStrictEqual([true, false]);
    await expect(owedIn()).resolves.toMatchObject([{ wallet: ANNA }]);
  });

  it("is had on the way by, as a fish that is steered turns off again", async () => {
    await begin(1);
    const viewer = await connect("10.9.2.1");
    await tend();
    await put(viewer, ANNA, THERE);
    viewer.socket.send(
      JSON.stringify({ do: "steer", to: FAR, type: ASK_MESSAGE })
    );
    await expect.poll(() => told(viewer).length).toBe(1);

    expect(told(viewer)[0]).toMatchObject({ found: 0.02 });
    await expect(owedIn()).resolves.toHaveLength(1);
  });

  it("gives none to one who may not look, or who is no holder", async () => {
    await begin(1);
    const few = await connect("10.9.3.1");
    const young = await connect("10.9.3.2");
    const plain = await connect("10.9.3.3");
    await put(few, ANNA, THERE, { coins: 999, days: 30 });
    await put(young, BEN, THERE, { coins: 5_000_000, days: 6 });
    await put(plain, null, THERE);
    const left = await tend();
    await expect.poll(() => told(few).length + told(young).length).toBe(2);

    expect(left).toBe(1);
    expect([told(few)[0]?.standing, told(young)[0]?.standing]).toStrictEqual([
      "few",
      "young",
    ]);
    expect(told(plain)).toStrictEqual([]);
    await expect(owedIn()).resolves.toStrictEqual([]);
  });

  it("gives a wallet one in a week, and a network one in a day", async () => {
    await begin(1);
    const anna = await connect("10.9.4.1");
    const ben = await connect("10.9.4.2");
    await put(anna, ANNA, THERE);
    await tend();

    await runInDurableObject(reef(), (_agent: CreatureAgent, state) => {
      state.storage.sql.exec(
        "INSERT INTO pearls (day, x, y, opens_at) VALUES (?, ?, ?, 0)",
        spendingDayStart(clock),
        THERE.x,
        THERE.y
      );
    });

    // Another wallet from the same network, and then the same from another.
    await put(anna, BEN, THERE);
    await put(ben, ANNA, THERE);
    const left = await tend();
    await expect.poll(() => told(ben).length).toBe(1);
    await expect.poll(() => told(anna).length).toBe(2);

    expect(left).toBe(1);
    expect([told(anna).at(-1), told(ben)[0]]).toMatchObject([
      { standing: "shared" },
      { standing: "had" },
    ]);
    await expect(owedIn()).resolves.toHaveLength(1);
  });

  it("rests while the wallet has too little in it, or Solana will not say", async () => {
    await begin(0.015);
    const empty = await tend();
    const solana = await begin(1);
    const full = await tend();
    solana.chain.busy = ["getBalance"];

    const unsaid = await runInDurableObject(
      reef(),
      async (agent: CreatureAgent) => {
        agent.tendPearls(later(PURSE_EVERY_MS));
        await agent.whenLookedIn();

        return agent.tendPearls(clock);
      }
    );

    expect([empty, full, unsaid]).toStrictEqual([0, 1, 0]);
  });

  it("hides a day's pearls once, and forgets where they were found from, and then them", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-hides-pearls"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        agent.useSolana(createFakeSolana({ sol: 1 }).send);
        await agent.onStart();
        const before = agent.tendPearls();
        agent.useShellWallet(SECRET);
        agent.tendPearls();
        agent.tendPearls();
        const hidden = sql.exec("SELECT x, y, opens_at FROM pearls").toArray();
        sql.exec("UPDATE pearls SET place = 'somewhere', found_at = 1");
        agent.prune(Date.now() + REAL_DAY_MS);

        const places = sql.exec("SELECT DISTINCT place FROM pearls").toArray();

        agent.prune(Date.now() + 12 * REAL_DAY_MS);

        return {
          before,
          hidden: hidden.length,
          left: sql.exec("SELECT COUNT(*) AS count FROM pearls").one().count,
          places,
        };
      }
    );

    expect(result).toStrictEqual({
      before: 0,
      hidden: 5,
      left: 0,
      places: [{ place: null }],
    });
  });

  it("is owed for a week, where a shell for a gift lapses in a day", async () => {
    await begin(1);
    const viewer = await connect("10.9.5.1");
    await put(viewer, ANNA, THERE);
    await tend();

    const statuses = await runInDurableObject(
      reef(),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const status = () => sql.exec("SELECT status FROM shells").one().status;
        agent.useSolana(createFakeSolana({ sol: 0 }).send);
        agent.checkShells(clock + 2 * REAL_DAY_MS);
        await agent.whenPaid();
        const days = status();
        agent.checkShells(clock + PEARL_KEPT_MS + REAL_DAY_MS);
        await agent.whenPaid();

        return [days, status()];
      }
    );

    expect(statuses).toStrictEqual(["owed", "lapsed"]);
  });
});
