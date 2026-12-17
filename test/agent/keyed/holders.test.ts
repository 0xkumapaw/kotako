import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { REAL_DAY_MS } from "../../../src/server/budget.ts";
import type { CreatureAgent } from "../../../src/server/creature-agent.ts";
import { tellEmpty } from "../../../src/server/holders.ts";
import type { JsonObject } from "../../../src/server/json.ts";
import { encodeBase58 } from "../../../src/server/solana/base58.ts";
import { newSecret, walletFrom } from "../../../src/server/solana/keys.ts";
import { ASK_MESSAGE, FISH_MESSAGE } from "../../../src/world/fish.ts";
import { WALLET_MESSAGE, wordsToSign } from "../../../src/world/holder.ts";
import { CREATURE_NAME } from "../../../src/world/viewer.ts";
import { createFakeSolana } from "../../fake-solana-rpc.ts";
import type { FakeSolana } from "../../fake-solana-rpc.ts";

/**
 * Visitors who hold the reef's coin: a wallet signs what the reef gives it,
 * and its visitor's fish becomes the one its coins make it. The wallets are
 * made here and the Solana is a pretend one.
 */

const AGENT_PATH = `/agents/creature-agent/${CREATURE_NAME}`;
const MINUTE = 60_000;

interface Frame {
  type: string;
  fish?: { id: string; holder: JsonObject | null }[];
  holder?: JsonObject | null;
  once?: string | null;
  pass?: string | null;
  why?: string | null;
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

  const answerTo = async (type: string, send: () => void): Promise<Frame> => {
    const of = () => frames.filter((frame) => frame.type === type);
    const before = of().length;
    send();
    await expect
      .poll(() => of().length, { timeout: 3000 })
      .toBeGreaterThan(before);

    return of().at(-1) ?? { type };
  };

  // The reef has a seat for a viewer once it has sent them the fish.
  await expect
    .poll(() => frames.some(({ type }) => type === FISH_MESSAGE))
    .toBeTruthy();

  const say = (fields: JsonObject): void => {
    socket.send(JSON.stringify(fields));
  };

  return {
    ask: async (fields: JsonObject): Promise<Frame> =>
      await answerTo(WALLET_MESSAGE, () => {
        say({ ...fields, type: WALLET_MESSAGE });
      }),
    frames,
    swim: async (): Promise<void> => {
      await answerTo(FISH_MESSAGE, () => {
        say({ do: "join", type: ASK_MESSAGE });
      });
    },
  };
};

type Viewer = Awaited<ReturnType<typeof connect>>;

const makeWallet = async () => {
  const wallet = await walletFrom(await newSecret());

  if (wallet === null) {
    throw new Error("A wallet could not be made.");
  }

  return wallet;
};

type Wallet = Awaited<ReturnType<typeof makeWallet>>;

/** Has a wallet sign for a viewer, and gives what the reef made of it. */
const prove = async (viewer: Viewer, wallet: Wallet): Promise<Frame> => {
  const { once } = await viewer.ask({ do: "begin" });

  const words = new TextEncoder().encode(
    wordsToSign(wallet.address, once ?? "")
  );

  return await viewer.ask({
    address: wallet.address,
    do: "prove",
    signature: encodeBase58(await wallet.sign(words)),
  });
};

/** Starts the reef with a Solana where each wallet holds so much. */
const onReef = async (held: Record<string, number>): Promise<FakeSolana> => {
  const solana = createFakeSolana({ held });

  await runInDurableObject(reef(), async (agent: CreatureAgent, state) => {
    await agent.onStart();
    agent.useSolana(solana.send);
    // The one reef is every test's, and the last test's wallets are not this one's.
    state.storage.sql.exec("DELETE FROM holders");
  });

  return solana;
};

/** Reads the wallets again that are due some time from now. */
const sweep = async (later: number): Promise<boolean> =>
  await runInDurableObject(reef(), async (agent: CreatureAgent) => {
    const began = agent.checkHolders(Date.now() + later);
    await agent.readHolders();

    return began;
  });

const lastFish = (viewer: Viewer) =>
  viewer.frames.findLast(({ type }) => type === FISH_MESSAGE)?.fish;

describe("a holder's wallet", () => {
  it("makes its visitor's fish what it holds, and is never shown to anyone", async () => {
    const wallet = await makeWallet();
    await onReef({ [wallet.address]: 2_000_000 });
    const viewer = await connect("10.1.0.1");
    const watching = await connect("10.1.0.2");
    await viewer.swim();
    const proved = await prove(viewer, wallet);
    const seen = lastFish(viewer);
    const plain = await viewer.ask({ do: "forget" });

    expect(proved).toMatchObject({
      holder: { age: 0, coins: 2_000_000, days: 0, kind: "manta" },
      pass: expect.any(String),
      why: null,
    });
    expect(seen).toMatchObject([{ holder: { age: 0, kind: "manta" } }]);
    expect(
      [wallet.address, "2000000"].filter((secret) =>
        JSON.stringify(watching.frames).includes(secret)
      )
    ).toStrictEqual([]);
    expect(plain).toMatchObject({ holder: null, pass: null, why: null });
    expect(lastFish(viewer)).toMatchObject([{ holder: null }]);
  });

  it("is not taken for its visitor's without a signature that is good, once", async () => {
    const wallet = await makeWallet();
    await onReef({ [wallet.address]: 10 });
    const viewer = await connect("10.1.1.1");
    const signature = encodeBase58(await wallet.sign(new Uint8Array(4)));
    const asked = { address: wallet.address, do: "prove", signature };
    const unasked = await viewer.ask(asked);
    await viewer.ask({ do: "begin" });
    const forged = await viewer.ask(asked);
    const madeUp = await viewer.ask({ do: "again", pass: "made.up.pass" });

    expect([unasked.why, forged.why]).toStrictEqual([
      "That did not check out. Try again.",
      "That did not check out. Try again.",
    ]);
    expect(madeUp).toMatchObject({ holder: null, pass: null, why: null });
  });

  it("is told so when it holds nothing, or cannot be read, or is read too often", async () => {
    const empty = await makeWallet();
    const other = await makeWallet();
    const solana = await onReef({ [empty.address]: 0, [other.address]: 5 });
    const viewer = await connect("10.1.2.1");
    const nothing = await prove(viewer, empty);
    const tooSoon = await prove(viewer, other);
    solana.chain.busy = ["getTokenAccountsByOwner"];
    const unread = await prove(await connect("10.1.2.2"), other);

    expect(nothing.why).toBe(tellEmpty(empty.address));
    expect([tooSoon.why, unread.why]).toStrictEqual([
      "The reef could not read that wallet just now. Try again soon.",
      "The reef could not read that wallet just now. Try again soon.",
    ]);
  });

  it("comes back by its pass, and swims from one page at a time", async () => {
    const wallet = await makeWallet();
    const solana = await onReef({ [wallet.address]: 150_000 });
    const first = await connect("10.1.3.1");
    const { pass } = await prove(first, wallet);

    // The reef reads the coin itself now and then, which is none of this.
    const ofWallet = () =>
      solana.asked.filter((one) => JSON.stringify(one).includes(wallet.address))
        .length;

    const read = ofWallet();
    const second = await connect("10.1.3.2");
    const again = await second.ask({ do: "again", pass: pass ?? "" });

    const left = first.frames.findLast(({ type }) => type === WALLET_MESSAGE);

    expect(again.holder).toMatchObject({ kind: "parrotfish" });
    expect(ofWallet()).toBe(read);
    expect(left).toMatchObject({
      holder: null,
      why: "Your wallet's fish is swimming from another page now.",
    });
  });
});

describe("how a holder's fish gets on", () => {
  it("gets older as it is held, and is a plain fish once all of it is sold", async () => {
    const wallet = await makeWallet();
    const solana = await onReef({ [wallet.address]: 6_000_000 });
    const viewer = await connect("10.1.4.1");
    await viewer.swim();
    await prove(viewer, wallet);

    const heard = () =>
      viewer.frames.findLast(({ type }) => type === WALLET_MESSAGE)?.holder;

    const early = await sweep(0);
    const began = await sweep(31 * REAL_DAY_MS);
    const tooSoon = await sweep(31 * REAL_DAY_MS + 1);
    await expect.poll(() => heard()?.age).toBe(2);
    const older = heard();
    solana.chain.busy = ["getTokenAccountsByOwner"];
    await sweep(32 * REAL_DAY_MS);
    solana.chain.busy = [];
    solana.chain.held = { [wallet.address]: 0 };
    await sweep(33 * REAL_DAY_MS);
    await expect.poll(() => heard()?.days).toBe(33);
    await sweep(33 * REAL_DAY_MS + 6 * MINUTE);
    await expect.poll(heard).toBeNull();

    expect([early, began, tooSoon]).toStrictEqual([false, true, false]);
    expect(older).toMatchObject({ age: 2, days: 31, kind: "whale_shark" });
    await expect
      .poll(() => lastFish(viewer)?.filter((fish) => fish.holder !== null))
      .toStrictEqual([]);
  });

  it("is let go of once its holder has long stopped coming", async () => {
    const wallet = await makeWallet();
    await onReef({ [wallet.address]: 10 });
    await prove(await connect("10.1.5.1"), wallet);

    const left = await runInDurableObject(
      reef(),
      (agent: CreatureAgent, state) => {
        const count = () =>
          state.storage.sql
            .exec(
              "SELECT COUNT(*) AS count FROM holders WHERE wallet = ?",
              wallet.address
            )
            .one().count;

        const before = count();
        agent.prune(Date.now() + 200 * REAL_DAY_MS);

        return [before, count()];
      }
    );

    expect(left).toStrictEqual([1, 0]);
  });
});
