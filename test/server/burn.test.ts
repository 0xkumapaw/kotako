import { describe, expect, it } from "bun:test";

import {
  didBurn,
  findBurn,
  memoFor,
  prepareBurn,
} from "../../src/server/jobs/burn.ts";
import { createRpc } from "../../src/server/jobs/coin.ts";
import type { Json } from "../../src/server/json.ts";
import { decodeBase58 } from "../../src/server/solana/base58.ts";
import {
  COIN_PROGRAMS,
  burnCoins,
  writeMemo,
} from "../../src/server/solana/tokens.ts";
import { unsignedFor } from "../../src/server/solana/transaction.ts";
import { ACCOUNTS, burnOf, createFakeSolana } from "../fake-solana-rpc.ts";
import type { FakeChain } from "../fake-solana-rpc.ts";

const MINT = "82sxdXNCc8dN7xeUNLxbbeNMnAg2NRi57oVxPEjspump";
const WALLET = "CJRfAqJZP8FtT3DK9isusg5mVUXw1CMREc9ML1DrJXSg";
const BLOCKHASH = "7Jwz6CkR4rYxw8gPRcVpCpXWyQSRPk9nzTUY3srAqfGw";
const MILLION = 1_000_000;

/**
 * Ten thousand of the coin burned for a coral, not signed. Solana's own
 * library read it back as just that, and Solana itself, asked to try one
 * made the same way without sending it, said that it would go through.
 */
const WIRE =
  "AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAIFp+dPmdwlEEIBbVOCGZIlvNlXqqVhgdPvwOkEEAJGD8GjOoq85lNBWS1+LPmsOic9us+0s4B+lRtaOzAZSpDzN2h9AkvKPNNXJ7AgWj+aGLOOOwrKIQPMFuq//K+ykotvBt324e51j94YQl285GzN2rYa/E2DuQ0n/r35KNihi/wFSlNamSkhBk0k6HFg2jh8fDW13bySu4HkH6hAQQVEjV2/KpBOaihhZcXHwwyEoiLxNRSfFF5yBl4gnSBkioIkAgMDAQIACg8A5AtUAgAAAAYEADZLb3Rha28ncyByZWVmOiBidXJuZWQgdG8gcGxhbnQgYSBjb3JhbC4gT3JkZXIgYW4tb3JkZXI=";

const ORDER = {
  id: "an-order",
  kind: "coral",
  mint: MINT,
  wallet: WALLET,
} as const;

const MEMO = memoFor("coral", "an-order");
const DONE = { coins: 10_000, memo: MEMO, mint: MINT, wallet: WALLET };

const solanaWith = (chain: Partial<FakeChain>) => {
  const solana = createFakeSolana(chain);

  return { ...solana, rpc: createRpc("https://solana.test/", solana.send) };
};

/** A Solana that says the wallet has accounts which are none of the coin's. */
const strange = (method: string): Promise<Json> =>
  Promise.resolve(
    method === "getLatestBlockhash"
      ? { value: { blockhash: BLOCKHASH } }
      : {
          value: [
            { account: { owner: WALLET }, pubkey: ACCOUNTS[0] ?? "" },
            null,
          ],
        }
  );

/** Whether a burn would do for the order with something about it changed. */
const burnsWith = (changed: Partial<typeof DONE>): boolean =>
  didBurn(burnOf({ ...DONE, ...changed }, "a-burn").transaction, ORDER);

/** Whether the bytes of a transaction have those of an address among them. */
const names = (wire: string, address: string): boolean =>
  atob(wire).includes(
    String.fromCodePoint(...(decodeBase58(address) ?? new Uint8Array()))
  );

describe("a burn made ready", () => {
  it("is written as Solana's own library reads one", () => {
    const burn = burnCoins({
      account: ACCOUNTS[0] ?? "",
      decimals: 6,
      mint: MINT,
      parts: 10_000n * BigInt(MILLION),
      program: COIN_PROGRAMS[1],
      wallet: WALLET,
    });

    expect(unsignedFor(WALLET, [burn, writeMemo(MEMO)], BLOCKHASH)).toBe(WIRE);
  });

  it("burns what the plant takes, out of the wallet's own account", async () => {
    const { chain, rpc } = solanaWith({ held: { [WALLET]: 25_000 } });
    const ready = await prepareBurn(rpc, ORDER);

    expect(ready).toStrictEqual({
      account: ACCOUNTS[0] ?? "",
      ok: true,
      wire: WIRE,
    });
    expect(chain.sent).toStrictEqual([]);
  });

  it("takes from a second account where the largest has too little", async () => {
    const both = solanaWith({ treasuryCoins: [4000, 7000] });
    const ready = await prepareBurn(both.rpc, ORDER);

    const one = await prepareBurn(
      solanaWith({ treasuryCoins: [4000, 70_000] }).rpc,
      ORDER
    );

    expect(ready.ok && ready.account).toBe(ACCOUNTS[1] ?? "");
    expect(
      ready.ok && ACCOUNTS.map((each) => names(ready.wire, each))
    ).toStrictEqual([true, true]);
    expect(
      one.ok && ACCOUNTS.map((each) => names(one.wire, each))
    ).toStrictEqual([false, true]);
  });

  it("is not made for a wallet with too little, or while Solana gives no block", async () => {
    const few = solanaWith({ held: { [WALLET]: 9999 } });
    const none = solanaWith({});
    const lost = solanaWith({ blockhash: null, held: { [WALLET]: 25_000 } });

    expect(await prepareBurn(few.rpc, ORDER)).toStrictEqual({
      ok: false,
      why: "few",
    });
    expect(await prepareBurn(none.rpc, ORDER)).toStrictEqual({
      ok: false,
      why: "few",
    });
    expect(await prepareBurn(lost.rpc, ORDER)).toStrictEqual({
      ok: false,
      why: "unread",
    });
  });

  it("leaves out an account that is not one of the coin's", async () => {
    expect(await prepareBurn(strange, ORDER)).toStrictEqual({
      ok: false,
      why: "few",
    });
  });
});

describe("whether a burn was done", () => {
  it("goes by its order, its wallet, its coin and how much of it", () => {
    expect([burnsWith({}), burnsWith({ coins: 20_000 })]).toStrictEqual([
      true,
      true,
    ]);
    expect([
      burnsWith({ coins: 9999 }),
      burnsWith({ memo: memoFor("coral", "another") }),
      burnsWith({ memo: memoFor("arch", "an-order") }),
      burnsWith({ mint: "another-coin" }),
      burnsWith({ wallet: "another-wallet" }),
    ]).toStrictEqual([false, false, false, false, false]);
  });

  it("is no for one that failed, says nothing of how it went, or is not there", () => {
    const { transaction } = burnOf(DONE, "a-burn");
    const whole = JSON.stringify(transaction);

    const failed: Json = JSON.parse(
      whole.replace('"err":null', '"err":{"InstructionError":[0,"Custom"]}')
    );

    const silent: Json = JSON.parse(whole.replace('"err":null', '"fee":5000'));

    const elsewhere: Json = JSON.parse(
      whole.replace(/"programId":"[^"]+"/u, '"programId":"somebody-elses"')
    );

    expect(
      [failed, silent, elsewhere, null].map((each) => didBurn(each, ORDER))
    ).toStrictEqual([false, false, false, false]);
  });
});

describe("looking for a burn", () => {
  const order = { ...ORDER, account: ACCOUNTS[0] ?? "" };

  it("finds it by the order written in it, once it is settled", async () => {
    const { asked, chain, rpc } = solanaWith({});
    const before = await findBurn(rpc, order);
    chain.done = [
      { memo: null, signature: "a-trade", transaction: null },
      burnOf({ ...DONE, coins: 1 }, "too-small"),
      burnOf(DONE, "the-burn"),
    ];

    expect(before).toBeNull();
    expect(await findBurn(rpc, order)).toBe("the-burn");
    // Only what has the order in it is read, and only what is settled.
    expect(
      asked
        .filter(({ method }) => method === "getTransaction")
        .map(({ params }) => params[0])
    ).toStrictEqual(["too-small", "the-burn"]);
    expect(
      asked.every(({ params }) => JSON.stringify(params).includes("finalized"))
    ).toBeTruthy();
  });

  it("does not take Solana's not answering for there being none", async () => {
    const { rpc } = solanaWith({ busy: ["getSignaturesForAddress"] });

    await expect(findBurn(rpc, order)).rejects.toThrow("Too many requests");
  });
});
