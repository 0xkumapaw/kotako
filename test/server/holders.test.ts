import { describe, expect, it } from "bun:test";

import { REAL_DAY_MS } from "../../src/server/budget.ts";
import {
  PASS_LASTS_MS,
  colouredBy,
  hasSigned,
  holderFrom,
  openPass,
  passFor,
  readWalletAsk,
  heldAfterBurn,
  settleHeld,
  tellEmpty,
} from "../../src/server/holders.ts";
import type { Held } from "../../src/server/holders.ts";
import type { Json } from "../../src/server/json.ts";
import { SYSTEM_PROGRAM } from "../../src/server/solana/address.ts";
import { encodeBase58 } from "../../src/server/solana/base58.ts";
import { newSecret, walletFrom } from "../../src/server/solana/keys.ts";
import { WALLET_MESSAGE, wordsToSign } from "../../src/world/holder.ts";

const NOW = 1_800_000_000_000;
const SECRET = "a-secret-for-a-test";

const asked = (fields: Readonly<Record<string, Json>>): string =>
  JSON.stringify({ type: WALLET_MESSAGE, ...fields });

/** A wallet made for a test, and its signature of some words. */
const signer = async () => {
  const wallet = await walletFrom(await newSecret());

  if (wallet === null) {
    throw new Error("A wallet could not be made.");
  }

  const sign = async (words: string): Promise<string> =>
    encodeBase58(await wallet.sign(new TextEncoder().encode(words)));

  return { address: wallet.address, sign };
};

describe("what a page asks about a wallet", () => {
  it("is one of four things, each with only what it needs", () => {
    expect(
      [
        asked({ do: "begin", more: "words" }),
        asked({ do: "forget" }),
        asked({ do: "again", pass: "a-pass" }),
        asked({ address: "a", do: "prove", signature: "b" }),
      ].map(readWalletAsk)
    ).toStrictEqual([
      { do: "begin" },
      { do: "forget" },
      { do: "again", pass: "a-pass" },
      { address: "a", do: "prove", signature: "b" },
    ]);
  });

  it("is nothing when it is anything else, or is too long", () => {
    const long = "a".repeat(201);

    expect(
      [
        "not JSON",
        JSON.stringify({ do: "begin" }),
        asked({ do: "send" }),
        asked({ do: "again" }),
        asked({ do: "again", pass: long }),
        asked({ address: long, do: "prove", signature: "b" }),
        asked({ address: "a", do: "prove" }),
      ].map(readWalletAsk)
    ).toStrictEqual([null, null, null, null, null, null, null]);
  });
});

describe("whether a wallet signed", () => {
  it("is so only of the words it was given, by itself", async () => {
    const mine = await signer();
    const other = await signer();
    const signature = await mine.sign(wordsToSign(mine.address, "once"));

    expect(await hasSigned(mine.address, signature, "once")).toBeTruthy();
    expect(await hasSigned(mine.address, signature, "twice")).toBeFalsy();
    expect(await hasSigned(other.address, signature, "once")).toBeFalsy();
  });

  it("is not so of what is no wallet, or no signature", async () => {
    const { address, sign } = await signer();
    const signature = await sign(wordsToSign(address, "once"));

    expect(await hasSigned("not an address", signature, "once")).toBeFalsy();
    expect(await hasSigned(address, "0 is no digit", "once")).toBeFalsy();
    expect(await hasSigned(address, "abc", "once")).toBeFalsy();
    expect(await hasSigned(SYSTEM_PROGRAM, signature, "once")).toBeFalsy();
  });
});

describe("a wallet's pass", () => {
  it("is good for its wallet until it runs out", async () => {
    const pass = await passFor(SECRET, "a-wallet", NOW);

    expect(await openPass(SECRET, pass, NOW + 1)).toBe("a-wallet");
    expect(await openPass(SECRET, pass, NOW + PASS_LASTS_MS)).toBeNull();
  });

  it("is no good if it was changed, or is not one of ours", async () => {
    const pass = await passFor(SECRET, "a-wallet", NOW);

    const tries = await Promise.all(
      [
        pass.replace("a-wallet", "b-wallet"),
        `${pass}.more`,
        "nothing like one",
        "a-wallet.soon.mark",
      ].map(async (one) => await openPass(SECRET, one, NOW))
    );

    expect(tries).toStrictEqual([null, null, null, null]);
    expect(await openPass("another-secret", pass, NOW)).toBeNull();
  });

  it("has nothing to do with what its fish is coloured by", async () => {
    const colour = await colouredBy(SECRET, "a-wallet");

    expect(colour).toBe(await colouredBy(SECRET, "a-wallet"));
    expect(colour).not.toBe(await colouredBy("another-secret", "a-wallet"));
  });
});

describe("how long a wallet has held", () => {
  const HELD: Held = { coins: 1000, falling: false, most: 1000, since: NOW };
  const LATER = NOW + 8 * REAL_DAY_MS;

  it("begins when the reef first sees it, and not with nothing in it", () => {
    expect(settleHeld(null, 1000, NOW)).toStrictEqual(HELD);
    expect(settleHeld(null, 0, NOW)).toBeNull();
  });

  it("goes on when more is bought, and for a loss to rounding", () => {
    expect(settleHeld(HELD, 5000, LATER)).toStrictEqual({
      ...HELD,
      coins: 5000,
      most: 5000,
    });
    expect(settleHeld(HELD, 995, LATER)).toStrictEqual({ ...HELD, coins: 995 });
  });

  it("begins again once it has been found down twice", () => {
    const once = settleHeld(HELD, 400, LATER);

    expect(once).toStrictEqual({ ...HELD, falling: true });
    expect(settleHeld(once, 1000, LATER)).toStrictEqual(HELD);
    expect(settleHeld(once, 400, LATER)).toStrictEqual({
      coins: 400,
      falling: false,
      most: 400,
      since: LATER,
    });
    expect(settleHeld(once, 0, LATER)).toBeNull();
  });

  it("goes on after a burn, before the reef has heard of it and after", () => {
    const before = settleHeld(HELD, 400, LATER, 600);

    expect(before).toStrictEqual({ ...HELD, coins: 400 });
    expect(settleHeld(HELD, 300, LATER, 600)?.falling).toBeTruthy();
    // The wallet may or may not have been read since the coins were burned.
    expect(heldAfterBurn(HELD, 600)).toStrictEqual({
      ...HELD,
      coins: 400,
      most: 400,
    });
    expect(
      heldAfterBurn({ ...HELD, coins: 400, falling: true }, 600)
    ).toStrictEqual({ ...HELD, coins: 400, most: 400 });
    expect(heldAfterBurn(HELD, 1000)).toBeNull();
  });

  it("makes of its visitor a holder of so many days", () => {
    expect(holderFrom({ ...HELD, coins: 1_000_000 }, LATER)).toStrictEqual({
      age: 1,
      coins: 1_000_000,
      days: 8,
      kind: "manta",
    });
    expect(holderFrom(null, LATER)).toBeNull();
    expect(holderFrom({ ...HELD, coins: 0 }, LATER)).toBeNull();
  });

  it("is told which account was empty by the ends of its address", () => {
    expect(tellEmpty("7xKXabcdefghijkmnopqrst9fQ2")).toBe(
      "There is none of Kotako's coin in 7xKX…9fQ2. Pick the account that holds it in your wallet, and try again."
    );
  });
});
