import { afterEach, describe, expect, it } from "bun:test";

import { act } from "react";

import type { WalletWord } from "../../../src/client/live/fish-messages.ts";
import { useHolder } from "../../../src/client/live/use-holder.ts";
import type { WornHolder } from "../../../src/world/holder.ts";
import { WALLET_MESSAGE, wordsToSign } from "../../../src/world/holder.ts";
import { draw, settle, withPage } from "../page.ts";
import { pretendWallet, putForward } from "../wallet/pretend.ts";
import type { PretendWallet } from "../wallet/pretend.ts";

withPage();

const KEPT_AS = "kotako.holder";

const MANTA: WornHolder = {
  age: 1,
  coins: 2_000_000,
  days: 12,
  kind: "manta",
};

const QUIET: WalletWord = { holder: null, once: null, pass: null, why: null };

const asks: string[] = [];

const send = (text: string): void => {
  asks.push(text);
};

/** What the hook gave each time the page was drawn, latest last. */
const seen: ReturnType<typeof useHolder>[] = [];

const Watcher = (): null => {
  seen.push(useHolder(send));

  return null;
};

const latest = (): ReturnType<typeof useHolder> => {
  const side = seen.at(-1);

  if (side === undefined) {
    throw new Error("The page has not been drawn.");
  }

  return side;
};

/** The reef says something about the wallet. */
const hear = async (word: Partial<WalletWord>): Promise<void> => {
  await act(async () => {
    latest().ear.hear({ ...QUIET, ...word });
    await Promise.resolve();
  });
  await settle();
};

/** A page with one wallet, which its visitor has picked. */
const picked = async (pretend: PretendWallet): Promise<void> => {
  await draw(<Watcher />);
  await putForward(pretend.wallet);
  await act(async () => {
    const { holding } = latest();
    holding.wear(holding.wallets[0] ?? pretend.wallet);
    await Promise.resolve();
  });
  await settle();
};

const asked = () => asks.map((text) => JSON.parse(text));

afterEach(() => {
  asks.length = 0;
  seen.length = 0;
  localStorage.clear();
});

describe("swimming as a wallet's fish", () => {
  it("has the wallet sign what the reef gives it, and keeps the pass", async () => {
    const pretend = pretendWallet();
    await picked(pretend);
    const waiting = latest().holding;
    await hear({ once: "one-asking" });
    await hear({ holder: MANTA, pass: "a-pass" });

    expect(waiting.busy).toBeTruthy();
    expect(waiting.word).toContain("only signs a message");
    expect(pretend.signed).toStrictEqual([
      wordsToSign("a-wallet", "one-asking"),
    ]);
    expect(asked()).toStrictEqual([
      { do: "begin", type: WALLET_MESSAGE },
      {
        address: "a-wallet",
        do: "prove",
        signature: expect.any(String),
        type: WALLET_MESSAGE,
      },
    ]);
    expect(latest().holding).toMatchObject({
      busy: false,
      holder: MANTA,
      word: null,
    });
    expect(localStorage.getItem(KEPT_AS)).toBe("a-pass");
  });

  it("says so when the wallet turns it down, at any step", async () => {
    const words: (string | null)[] = [];

    for (const manner of [
      { accounts: [] },
      { refuses: true },
      { silent: true },
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- one wallet after another.
      await picked(pretendWallet("Firm", manner));
      // oxlint-disable-next-line no-await-in-loop -- as above.
      await hear({ once: "one-asking" });
      words.push(latest().holding.word);
    }

    const shut = pretendWallet("Shut");
    await picked({
      ...shut,
      wallet: {
        ...shut.wallet,
        features: {
          ...shut.wallet.features,
          "standard:connect": {
            connect: () => Promise.reject(new Error("Shut.")),
          },
        },
      },
    });
    words.push(latest().holding.word);

    expect(new Set(words)).toStrictEqual(
      new Set(["Your wallet turned that down."])
    );
    expect(latest().holding.busy).toBeFalsy();
  });

  it("goes back to the plain fish, and forgets the pass", async () => {
    localStorage.setItem(KEPT_AS, "a-pass");
    await draw(<Watcher />);
    await act(() => {
      latest().holding.takeOff();
    });

    expect(asked()).toStrictEqual([{ do: "forget", type: WALLET_MESSAGE }]);
    expect(localStorage.getItem(KEPT_AS)).toBeNull();
  });
});

describe("a holder who comes back", () => {
  it("shows the pass once each time the reef is found", async () => {
    localStorage.setItem(KEPT_AS, "a-pass");
    await draw(<Watcher />);
    await act(() => {
      const { ear } = latest();
      ear.seated();
      ear.seated();
      ear.lost();
      ear.seated();
    });

    const again = { do: "again", pass: "a-pass", type: WALLET_MESSAGE };

    expect(asked()).toStrictEqual([again, again]);
  });

  it("keeps the pass when the wallet could not be read, and not when it was for nothing", async () => {
    localStorage.setItem(KEPT_AS, "a-pass");
    await draw(<Watcher />);
    await hear({ why: "Try again soon." });
    const stillKept = localStorage.getItem(KEPT_AS);
    const { word } = latest().holding;
    await hear({});

    expect(stillKept).toBe("a-pass");
    expect(word).toBe("Try again soon.");
    expect(localStorage.getItem(KEPT_AS)).toBeNull();
  });

  it("asks for nothing without a pass", async () => {
    await draw(<Watcher />);
    await act(() => {
      latest().ear.seated();
    });

    expect(asks).toStrictEqual([]);
  });
});
