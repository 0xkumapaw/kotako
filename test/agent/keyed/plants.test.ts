import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { REAL_DAY_MS } from "../../../src/server/budget.ts";
import type { CreatureAgent } from "../../../src/server/creature-agent.ts";
import { memoFor } from "../../../src/server/jobs/burn.ts";
import type { JsonObject } from "../../../src/server/json.ts";
import {
  SOON_FOR_MS,
  LOOK_SOON_MS,
  PLANT_REFUSALS,
  tellFull,
} from "../../../src/server/planting.ts";
import { encodeBase58 } from "../../../src/server/solana/base58.ts";
import { newSecret, walletFrom } from "../../../src/server/solana/keys.ts";
import { ASK_MESSAGE, FISH_MESSAGE } from "../../../src/world/fish.ts";
import { WALLET_MESSAGE, wordsToSign } from "../../../src/world/holder.ts";
import type { PlantsPage } from "../../../src/world/pages.ts";
import { BURNS, PLANT_MESSAGE, bedsFor } from "../../../src/world/plants.ts";
import type { PlantKind, PlantMessage } from "../../../src/world/plants.ts";
import { CREATURE_NAME } from "../../../src/world/viewer.ts";
import { burnOf, createFakeSolana } from "../../fake-solana-rpc.ts";
import type { FakeSolana } from "../../fake-solana-rpc.ts";

/**
 * Holders who burn some of the reef's coin to plant something. The wallets
 * are made here and the Solana is a pretend one, so nothing is burned: a
 * test says what Solana has settled, and the reef goes and finds it.
 */

const AGENT_PATH = `/agents/creature-agent/${CREATURE_NAME}`;
const MINT = "82sxdXNCc8dN7xeUNLxbbeNMnAg2NRi57oVxPEjspump";

interface Frame extends Partial<Omit<PlantMessage, "type">> {
  type: string;
  holder?: { coins: number; days: number; kind: string } | null;
  once?: string | null;
}

const reef = () => env.CreatureAgent.getByName(CREATURE_NAME);

/** Connects as a viewer, each from an address of its own. */
const connect = async (address: string) => {
  const response = await exports.default.fetch(
    new Request(`http://kotako.test${AGENT_PATH}`, {
      headers: { "CF-Connecting-IP": address, Upgrade: "websocket" },
    })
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

  const last = (type: string): Frame | undefined =>
    frames.findLast((frame) => frame.type === type);

  const say = (fields: JsonObject): void => {
    socket.send(JSON.stringify(fields));
  };

  const answerTo = async (type: string, fields: JsonObject): Promise<Frame> => {
    const before = last(type);
    say(fields);
    await expect.poll(() => last(type) !== before).toBeTruthy();

    return last(type) ?? { type };
  };

  // The reef has a seat for a viewer once it has sent them the fish.
  await expect.poll(() => last(FISH_MESSAGE) !== undefined).toBeTruthy();

  return { answerTo, frames, last, say };
};

type Viewer = Awaited<ReturnType<typeof connect>>;

/** Starts the reef with nothing planted, and a Solana to ask. */
const onReef = async (): Promise<FakeSolana> => {
  const solana = createFakeSolana({});

  await runInDurableObject(reef(), async (agent: CreatureAgent, state) => {
    await agent.onStart();
    agent.useSolana(solana.send);

    // The one reef is every test's.
    for (const table of ["holders", "plants", "burn_orders"]) {
      state.storage.sql.exec(`DELETE FROM ${table}`);
    }
  });

  return solana;
};

/** The visitors' addresses, so that each is a new one. */
let visitors = 0;

/** A holder of so many coins, who swims as their fish. */
const holderOf = async (solana: FakeSolana, coins: number) => {
  const wallet = await walletFrom(await newSecret());

  if (wallet === null) {
    throw new Error("A wallet could not be made.");
  }

  visitors += 1;
  solana.chain.held = { ...solana.chain.held, [wallet.address]: coins };
  const viewer = await connect(`10.2.0.${visitors}`);
  await viewer.answerTo(FISH_MESSAGE, { do: "join", type: ASK_MESSAGE });

  const { once } = await viewer.answerTo(WALLET_MESSAGE, {
    do: "begin",
    type: WALLET_MESSAGE,
  });

  const words = new TextEncoder().encode(
    wordsToSign(wallet.address, once ?? "")
  );

  await viewer.answerTo(WALLET_MESSAGE, {
    address: wallet.address,
    do: "prove",
    signature: encodeBase58(await wallet.sign(words)),
    type: WALLET_MESSAGE,
  });

  return { address: wallet.address, viewer };
};

/** How many days on the reef was last told it is. */
let forgotten = 0;

/**
 * Asks to plant something, some while after the wallet was last read: the
 * reef holds each visitor to a rest between the two.
 */
const ask = async (viewer: Viewer, plant: PlantKind): Promise<Frame> => {
  await runInDurableObject(reef(), (agent: CreatureAgent) => {
    // It forgets who asked when as a day turns, so it is told of another day
    // and then of this one again. Left on the other, it would turn back by
    // itself at its next tick, and forget in the middle of a test.
    forgotten += 1;
    agent.prune(Date.now() + forgotten * REAL_DAY_MS);
    agent.prune(Date.now());
  });

  return await viewer.answerTo(PLANT_MESSAGE, {
    do: "plant",
    plant,
    type: PLANT_MESSAGE,
  });
};

const orders = async () =>
  await runInDurableObject(reef(), (_agent: CreatureAgent, state) =>
    state.storage.sql
      .exec<{
        id: string;
        kind: PlantKind;
        wallet: string;
      }>("SELECT id, kind, wallet FROM burn_orders ORDER BY made_at")
      .toArray()
  );

/** Has Solana settle the burn of every order there is, with these coins gone. */
const settleAll = async (solana: FakeSolana, signature: string) => {
  const waiting = await orders();

  solana.chain.done = waiting.map(({ id, kind, wallet }, index) =>
    burnOf(
      { coins: BURNS[kind], memo: memoFor(kind, id), mint: MINT, wallet },
      `${signature}-${index}`
    )
  );
};

/** Looks for a burn, so long from now. */
const look = async (later: number): Promise<boolean> =>
  await runInDurableObject(reef(), async (agent: CreatureAgent) => {
    const began = agent.checkBurns(Date.now() + later);
    await agent.findBurns();

    return began;
  });

/** Waits for something a viewer is told to come to what it should be. */
const until = async <Thing>(
  given: () => Thing | Promise<Thing>,
  wanted: Thing
): Promise<void> => {
  await expect.poll(given).toBe(wanted);
};

/** Reads the wallet that is due, so long from now. */
const readWallet = async (later: number): Promise<void> => {
  await runInDurableObject(reef(), async (agent: CreatureAgent) => {
    agent.checkHolders(Date.now() + later);
    await agent.readHolders();
  });
};

const pageOf = async (): Promise<PlantsPage> => {
  const response = await exports.default.fetch(
    new Request("http://kotako.test/api/plants")
  );

  return await response.json<PlantsPage>();
};

describe("planting something on the reef", () => {
  it("gives the holder's wallet a burn to send, and plants it once Solana has settled it", async () => {
    const solana = await onReef();
    const { address, viewer } = await holderOf(solana, 120_000);
    const before = await pageOf();
    const { planted, sign, why } = await ask(viewer, "coral");
    const held = await pageOf();
    const tooSoon = await look(0);
    const nothing = await look(LOOK_SOON_MS);
    const still = await pageOf();
    await settleAll(solana, "a-burn");
    await look(2 * LOOK_SOON_MS + 1);
    await until(() => viewer.last(PLANT_MESSAGE)?.planted?.kind, "coral");
    const after = await pageOf();
    const left = await orders();

    expect(before).toStrictEqual({
      burned: 0,
      burns: [],
      left: { anemone: 160, arch: 40, clam: 80, coral: 320 },
      open: true,
      plants: [],
    });
    expect({ planted, sign, why }).toStrictEqual({
      planted: null,
      sign: { wallet: address, wire: expect.any(String) },
      why: null,
    });
    expect([
      held.left.coral,
      tooSoon,
      nothing,
      still.plants.length,
    ]).toStrictEqual([319, false, true, 0]);
    expect(after).toMatchObject({
      burned: 10_000,
      burns: [{ coins: 10_000, kind: "coral", signature: "a-burn-0" }],
      left: { coral: 319 },
      plants: [{ kind: "coral" }],
    });
    // Nobody is told whose it was, and the reef itself sent nothing.
    expect([
      JSON.stringify(after).includes(address),
      solana.chain.sent.length,
      left.length,
    ]).toStrictEqual([false, 0, 0]);
  });

  it("leaves the holder's fish as old as it was", async () => {
    const solana = await onReef();
    const { address, viewer } = await holderOf(solana, 120_000);
    const soon = 8 * REAL_DAY_MS;

    await ask(viewer, "anemone");
    solana.chain.held = { [address]: 70_000 };

    const worn = () => viewer.last(WALLET_MESSAGE)?.holder;

    // The wallet is found with less in it, twice, before the burn is found.
    await readWallet(soon);
    await readWallet(soon + 10 * 60_000);
    await until(() => worn()?.coins, 70_000);
    const before = worn();
    await settleAll(solana, "older");
    await look(LOOK_SOON_MS);
    await readWallet(2 * soon);
    await until(() => worn()?.days, 16);

    expect(before?.days).toBe(8);
    expect(worn()).toMatchObject({ coins: 70_000, days: 16 });
  });

  it("tells whoever burned their last coins, who is a plain fish from then on", async () => {
    const solana = await onReef();
    const { viewer } = await holderOf(solana, 10_000);
    await ask(viewer, "coral");
    await settleAll(solana, "the-last");
    await look(LOOK_SOON_MS);
    await until(() => viewer.last(PLANT_MESSAGE)?.planted?.kind, "coral");

    expect(viewer.last(WALLET_MESSAGE)?.holder).toBeNull();
  });

  it("gives the last bed there is to one holder, and then says there is no room", async () => {
    const solana = await onReef();
    const one = await holderOf(solana, 2_000_000);
    const other = await holderOf(solana, 2_000_000);

    await runInDurableObject(reef(), (_agent: CreatureAgent, state) => {
      for (let bed = 1; bed < bedsFor("arch"); bed += 1) {
        state.storage.sql.exec(
          "INSERT INTO plants (kind, bed, signature, coins, real_at) VALUES ('arch', ?, ?, 1000000, 0)",
          bed,
          `arch-${bed}`
        );
      }
    });

    const first = await ask(one.viewer, "arch");
    const full = await ask(other.viewer, "arch");
    await settleAll(solana, "the-last-arch");
    await look(LOOK_SOON_MS);
    const { left, plants } = await pageOf();

    expect(first.sign).not.toBeNull();
    expect(full).toMatchObject({ sign: null, why: tellFull("arch") });
    expect(plants.at(-1)).toMatchObject({ bed: 0, kind: "arch" });
    expect(left.arch).toBe(0);
  });

  it("holds nobody to so many in a day, so long as each is burned for", async () => {
    const solana = await onReef();
    const { viewer } = await holderOf(solana, 1_000_000);
    const many = 12;

    for (let each = 0; each < many; each += 1) {
      // oxlint-disable-next-line no-await-in-loop -- one plant after another.
      await ask(viewer, "coral");
      // oxlint-disable-next-line no-await-in-loop -- as above.
      await settleAll(solana, `burn-${each}`);
      // oxlint-disable-next-line no-await-in-loop -- as above.
      await look(LOOK_SOON_MS);
    }

    const { plants } = await pageOf();

    expect(plants).toHaveLength(many);
  });

  it("is refused to whoever has too little, asks too often or cannot be read", async () => {
    const solana = await onReef();
    const { address, viewer } = await holderOf(solana, 20_000);
    const few = await ask(viewer, "clam");
    solana.chain.held = { [address]: 5000 };
    const sold = await ask(viewer, "coral");
    solana.chain.busy = ["getTokenAccountsByOwner"];
    const unread = await ask(viewer, "coral");
    solana.chain.busy = [];
    solana.chain.held = { [address]: 20_000 };

    const soon = await viewer.answerTo(PLANT_MESSAGE, {
      do: "plant",
      plant: "coral",
      type: PLANT_MESSAGE,
    });

    for (let each = 0; each < 10; each += 1) {
      // oxlint-disable-next-line no-await-in-loop -- one ask after another.
      await ask(viewer, "coral");
    }

    const often = await ask(viewer, "coral");

    expect(
      [few, sold, unread, soon, often].map(({ why }) => why)
    ).toStrictEqual([
      PLANT_REFUSALS.few,
      PLANT_REFUSALS.few,
      PLANT_REFUSALS.unread,
      PLANT_REFUSALS.soon,
      PLANT_REFUSALS.often,
    ]);
  });

  it("says nothing to whoever is not a holder's fish", async () => {
    await onReef();
    const viewer = await connect("10.2.1.1");
    viewer.say({ do: "plant", plant: "coral", type: PLANT_MESSAGE });
    await viewer.answerTo(WALLET_MESSAGE, {
      do: "begin",
      type: WALLET_MESSAGE,
    });

    expect(viewer.last(PLANT_MESSAGE)).toBeUndefined();
    await expect(orders()).resolves.toStrictEqual([]);
  });
});

describe("a burn that is slow to turn up", () => {
  it("is looked for through trouble for a day, and then let go", async () => {
    const solana = await onReef();
    const { viewer } = await holderOf(solana, 20_000);
    await ask(viewer, "coral");
    solana.chain.busy = ["getSignaturesForAddress"];
    await look(REAL_DAY_MS + SOON_FOR_MS);
    const kept = await orders();
    solana.chain.busy = [];
    await look(REAL_DAY_MS + 5 * SOON_FOR_MS);

    expect(kept).toHaveLength(1);
    await expect(orders()).resolves.toStrictEqual([]);
    await expect(look(3 * REAL_DAY_MS)).resolves.toBeFalsy();
  });

  it("plants one thing, however many orders are written in it", async () => {
    const solana = await onReef();
    const { viewer } = await holderOf(solana, 50_000);
    await ask(viewer, "coral");
    await ask(viewer, "coral");
    const [one, other] = await orders();
    await settleAll(solana, "unused");

    solana.chain.done = solana.chain.done.map((done) => ({
      ...done,
      memo: `${one?.id} ${other?.id}`,
      signature: "one-burn",
    }));

    // Each order finds its own words in the one burn of that name.
    const [first] = solana.chain.done;
    await look(LOOK_SOON_MS);
    solana.chain.done = solana.chain.done.filter((done) => done !== first);
    await look(LOOK_SOON_MS);

    const { plants } = await pageOf();

    expect(plants).toHaveLength(1);
    await expect(orders()).resolves.toStrictEqual([]);
  });

  it("is not looked for where the order was never made ready", async () => {
    await onReef();

    const left = await runInDurableObject(
      reef(),
      (agent: CreatureAgent, state) => {
        state.storage.sql.exec(
          `INSERT INTO burn_orders (id, kind, wallet, x, y, made_at, asked_at)
           VALUES ('half-made', 'coral', 'a-wallet', 0, 0, 0, 0)`
        );
        const began = agent.checkBurns();
        agent.prune(Date.now() + 300 * REAL_DAY_MS);

        return [
          began,
          state.storage.sql.exec("SELECT id FROM burn_orders").toArray(),
        ];
      }
    );

    expect(left).toStrictEqual([false, []]);
  });
});
