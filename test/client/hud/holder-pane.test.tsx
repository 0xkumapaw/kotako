import { describe, expect, it } from "bun:test";

import {
  HolderPane,
  appAddress,
  tellHolder,
} from "../../../src/client/hud/holder-pane.tsx";
import type { Holding } from "../../../src/client/live/use-holder.ts";
import type { Planting } from "../../../src/client/live/use-planting.ts";
import { draw, press, withPage } from "../page.ts";
import { pretendWallet } from "../wallet/pretend.ts";
import { wordsOf, worded } from "./on-the-page.ts";

withPage();

const NOTHING = (): void => undefined;

const PLANTING: Planting = {
  busy: false,
  grown: 0,
  plant: NOTHING,
  word: null,
};

const HOLDING: Holding = {
  busy: false,
  holder: null,
  planting: PLANTING,
  takeOff: NOTHING,
  wallets: [],
  wear: NOTHING,
  word: null,
};

describe("what there is for a holder", () => {
  it("is the wallets to choose from, each asked when it is pressed", async () => {
    const worn: string[] = [];

    const within = await draw(
      <HolderPane
        pearl={null}
        holding={{
          ...HOLDING,
          wallets: [pretendWallet("One").wallet, pretendWallet("Two").wallet],
          wear: ({ name }) => {
            worn.push(name);
          },
        }}
      />
    );

    await press(worded(within, "button", "Two"));

    expect(wordsOf(within, "button")).toStrictEqual(["One", "Two"]);
    expect(wordsOf(within, "output")[0]).toContain("moves nothing");
    expect(worn).toStrictEqual(["Two"]);
  });

  it("is a way to a wallet's own browser where there is none in this one", async () => {
    const within = await draw(<HolderPane pearl={null} holding={HOLDING} />);

    expect(wordsOf(within, "output")).toStrictEqual([
      "There is no Solana wallet in this browser.",
    ]);
    expect(
      worded(within, "a", "Open in Phantom").getAttribute("href")
    ).toStartWith("https://phantom.com/ul/browse/");
    expect(appAddress(new URL("https://kotako.world/fish"))).toBe(
      "https://phantom.com/ul/browse/https%3A%2F%2Fkotako.world%2Ffish?ref=https%3A%2F%2Fkotako.world"
    );
  });

  it("is their fish, and a way back to a plain one", async () => {
    let off = 0;

    const within = await draw(
      <HolderPane
        pearl={null}
        holding={{
          ...HOLDING,
          holder: { age: 1, coins: 2_000_000, days: 12, kind: "manta" },
          takeOff: () => {
            off += 1;
          },
        }}
      />
    );

    await press(worded(within, "button", "Be a plain fish"));

    expect(wordsOf(within, "output")).toStrictEqual([
      "You are a manta, 12 days old.",
    ]);
    expect(off).toBe(1);
  });

  it("is word of how it went, before anything else", async () => {
    const within = await draw(
      <HolderPane
        pearl={null}
        holding={{ ...HOLDING, word: "Try again soon." }}
      />
    );

    const waiting = await draw(
      <HolderPane
        pearl={null}
        holding={{ ...HOLDING, busy: true, word: "Say yes." }}
      />
    );

    expect(wordsOf(within, "output")).toStrictEqual(["Try again soon."]);
    // What came of it stands out, and being waited on does not.
    expect(within.querySelector("output")?.className).toContain("terracotta");
    expect(waiting.querySelector("output")?.className).not.toContain(
      "terracotta"
    );
  });

  it("is word of what a plain fish planted with the last of its coins", async () => {
    const within = await draw(
      <HolderPane
        holding={{ ...HOLDING, planting: { ...PLANTING, word: "It is up." } }}
        pearl={null}
      />
    );

    expect(wordsOf(within, "output")).toStrictEqual(["It is up."]);
  });

  it("says why a holder is not on the pearl hunt, where they are not", async () => {
    const holder = { age: 0, coins: 5, days: 12, kind: "reef_fish" as const };
    const word = { at: null, found: null, going: null, heat: null };

    const within = await draw(
      <HolderPane
        holding={{ ...HOLDING, holder }}
        pearl={{ ...word, standing: "few" }}
      />
    );

    expect(wordsOf(within, "p")).toStrictEqual([
      "Hold 1,000 or more to hunt for pearls.",
    ]);
  });

  it("tells a fish's age as it would be said", () => {
    const fish = { age: 0, coins: 5, kind: "reef_fish" as const };

    expect(tellHolder({ ...fish, days: 0 })).toBe(
      "You are a holder's fish, and new today."
    );
    expect(tellHolder({ ...fish, days: 1 })).toBe(
      "You are a holder's fish, 1 day old."
    );
  });
});
