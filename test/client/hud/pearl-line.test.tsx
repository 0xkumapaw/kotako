import { describe, expect, it } from "bun:test";

import {
  PearlLine,
  tellHunting,
  tellWaiting,
} from "../../../src/client/hud/pearl-line.tsx";
import type { PearlWord } from "../../../src/client/live/fish-messages.ts";
import type { WornHolder } from "../../../src/world/holder.ts";
import { HEATS } from "../../../src/world/pearl.ts";
import { draw, withPage } from "../page.ts";
import { wordsOf } from "./on-the-page.ts";

withPage();

const HUNTING: PearlWord = {
  at: null,
  found: null,
  going: null,
  heat: "warm",
  standing: "hunting",
};

const HOLDER: WornHolder = { age: 0, coins: 2000, days: 5, kind: "reef_fish" };

describe("how a hunt for a pearl is going", () => {
  it("is said in words, with which way it is going where it is going any", () => {
    expect(tellHunting(HUNTING)).toBe("Warm. You are on to something.");
    expect(tellHunting({ ...HUNTING, going: "warmer" })).toBe(
      "Warm. You are on to something, and getting warmer."
    );
    expect(tellHunting({ ...HUNTING, going: "colder", heat: "seen" })).toBe(
      "There it is! Swim down onto the pearl."
    );
    expect(
      new Set(HEATS.map((heat) => tellHunting({ ...HUNTING, heat }))).size
    ).toBe(5);
  });

  it("is that there is none, or that it is theirs", () => {
    expect(
      tellHunting({ ...HUNTING, heat: null, standing: "none" })
    ).toStartWith("No pearl is out just now.");
    expect(
      tellHunting({ ...HUNTING, found: 0.02, heat: null, standing: "had" })
    ).toBe("You found a pearl! 0.02 SOL is on its way to your wallet.");
    expect(tellHunting({ ...HUNTING, heat: null, standing: "few" })).toBeNull();
  });

  it("has a pip for each step nearer, and is lit up once there is one to see", async () => {
    const warm = await draw(<PearlLine word={HUNTING} />);
    const found = { ...HUNTING, found: 0.02, heat: null } as const;
    const had = await draw(<PearlLine word={found} />);

    expect(warm.querySelectorAll("[data-on]")).toHaveLength(3);
    expect(warm.querySelector("[data-lit]")).toBeNull();
    expect(had.querySelector("[data-lit]")).not.toBeNull();
    expect(wordsOf(had, "output")).toHaveLength(1);
  });

  it("is nothing for a visitor on no hunt", async () => {
    const none = await draw(<PearlLine word={null} />);
    const few = { ...HUNTING, heat: null, standing: "few" } as const;
    const barred = await draw(<PearlLine word={few} />);

    expect([none.textContent, barred.textContent]).toStrictEqual(["", ""]);
  });
});

/** Why a holder of so many days who stands so is not on the hunt. */
const why = (standing: PearlWord["standing"], days = 5): string | null =>
  tellWaiting({ ...HUNTING, heat: null, standing }, { ...HOLDER, days });

describe("why a holder is not on the hunt", () => {
  it("is said with what would change it", () => {
    expect(why("few")).toBe("Hold 1,000 or more to hunt for pearls.");
    expect(why("young")).toBe("You can hunt for pearls in 2 days.");
    expect(why("young", 6)).toBe("You can hunt for pearls in 1 day.");
    expect(why("had")).toContain("this week");
    expect(why("shared")).toContain("tomorrow");
    expect(why("hunting")).toBeNull();
  });
});
