import { afterEach, describe, expect, it, jest } from "bun:test";

import { act } from "react";

import type { PlantWord } from "../../../src/client/live/fish-messages.ts";
import {
  WAITED_MS,
  tellPlanted,
  usePlanting,
} from "../../../src/client/live/use-planting.ts";
import type { StandardWallet } from "../../../src/client/wallet/standard.ts";
import { PLANT_MESSAGE } from "../../../src/world/plants.ts";
import { draw, settle, withPage } from "../page.ts";
import { pretendWallet } from "../wallet/pretend.ts";

withPage();

const WIRE = btoa("a burn");
const SIGN = { wallet: "a-wallet", wire: WIRE };
const QUIET: PlantWord = { planted: null, sign: null, why: null };

const asks: string[] = [];

const send = (text: string): void => {
  asks.push(text);
};

/** What the hook gave each time the page was drawn, latest last. */
const seen: ReturnType<typeof usePlanting>[] = [];

const Watcher = ({ wallets }: { wallets: readonly StandardWallet[] }): null => {
  seen.push(usePlanting(send, wallets));

  return null;
};

const latest = (): ReturnType<typeof usePlanting> => {
  const side = seen.at(-1);

  if (side === undefined) {
    throw new Error("The page has not been drawn.");
  }

  return side;
};

const hear = async (word: Partial<PlantWord>): Promise<void> => {
  await act(async () => {
    latest().hear({ ...QUIET, ...word });
    await Promise.resolve();
  });
  await settle();
};

/** A page whose holder has asked for a coral, and the wallet it has. */
const asking = async (manner: Parameters<typeof pretendWallet>[1] = {}) => {
  const pretend = pretendWallet("Pretend", manner);
  await draw(<Watcher wallets={[pretend.wallet]} />);
  await act(() => {
    latest().planting.plant("coral");
  });

  return pretend;
};

const asked = () => asks.map((text) => JSON.parse(text));

afterEach(() => {
  asks.length = 0;
  seen.length = 0;
  localStorage.clear();
});

describe("planting something", () => {
  it("has the wallet send the burn, and hears when it has come up", async () => {
    const pretend = await asking();
    const before = latest().planting;
    await hear({ sign: SIGN });
    const waiting = latest().planting;
    const planted = { kind: "coral", place: "wreck" } as const;
    await hear({ planted });

    expect(before).toMatchObject({ busy: true, grown: 0 });
    expect(pretend.sent).toStrictEqual([WIRE]);
    expect(waiting.busy).toBeTruthy();
    expect(waiting.word).toStartWith("Sent.");
    expect(latest().planting).toMatchObject({
      busy: false,
      grown: 1,
      word: tellPlanted(planted),
    });
    expect(asked()).toStrictEqual([
      { do: "plant", plant: "coral", type: PLANT_MESSAGE },
    ]);
  });

  it("says so when the wallet does not send it", async () => {
    await asking({ refuses: true });
    await hear({ sign: SIGN });

    expect(latest().planting).toMatchObject({
      busy: false,
      word: "Your wallet did not send that. Nothing is planted without a burn.",
    });
  });

  it("says why the reef would not have it", async () => {
    await asking();
    await hear({ why: "There is no room." });

    expect(latest().planting).toMatchObject({
      busy: false,
      grown: 0,
      word: "There is no room.",
    });
  });

  it("stops waiting on one that is slow to settle, or once the reef is lost", async () => {
    await asking();
    jest.useFakeTimers();

    try {
      await act(async () => {
        latest().hear({ ...QUIET, sign: SIGN });

        for (let turn = 0; turn < 10; turn += 1) {
          // oxlint-disable-next-line no-await-in-loop -- one turn after another.
          await Promise.resolve();
        }
      });
      await act(() => {
        jest.advanceTimersByTime(WAITED_MS);
      });
    } finally {
      jest.useRealTimers();
    }

    const slow = latest().planting;
    await act(() => {
      latest().lost();
    });

    expect(slow.busy).toBeFalsy();
    expect(slow.word).toContain("comes up by itself");
    expect(latest().planting.word).toBeNull();
  });
});
