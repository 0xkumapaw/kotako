import { describe, expect, it } from "bun:test";

import { PlantPane, tellBurn } from "../../../src/client/hud/plant-pane.tsx";
import type { Planting } from "../../../src/client/live/use-planting.ts";
import type { PlantsPage } from "../../../src/world/pages.ts";
import type { PlantKind } from "../../../src/world/plants.ts";
import { draw, press, serve, settle, withPage } from "../page.ts";
import { worded, wordsOf } from "./on-the-page.ts";

withPage();

const PAGE: PlantsPage = {
  burned: 0,
  burns: [],
  left: { anemone: 6, arch: 0, clam: 3, coral: 12 },
  open: true,
  plants: [],
};

const HOLDER = {
  age: 1,
  coins: 2_000_000,
  days: 12,
  kind: "manta",
} as const;

/** The pane as it is for a holder, with what they asked to plant. */
const shown = async (
  page: Partial<PlantsPage> = {},
  planting: Partial<Planting> = {},
  coins: number = HOLDER.coins
) => {
  const planted: PlantKind[] = [];
  serve(() => Response.json({ ...PAGE, ...page }));

  const within = await draw(
    <PlantPane
      holder={{ ...HOLDER, coins }}
      planting={{
        busy: false,
        grown: 0,
        plant: (kind) => {
          planted.push(kind);
        },
        word: null,
        ...planting,
      }}
    />
  );

  await settle();

  return { planted, within };
};

const isOff = (within: ParentNode, words: string): boolean =>
  worded(within, "button", words).hasAttribute("disabled");

describe("planting something, from the fish's pane", () => {
  it("is not there on a reef where nothing can be planted", async () => {
    const { within } = await shown({ open: false });

    expect(within.textContent).toBe("");
  });

  it("lists what there is, what it takes and how many are left", async () => {
    const { within } = await shown({}, {}, 60_000);
    const before = wordsOf(within, "button");
    await press(worded(within, "button", "Plant something"));

    expect(before).toStrictEqual(["Plant something"]);
    expect(wordsOf(within, "li span")).toStrictEqual([
      "10,000, 12 left",
      "50,000, 6 left",
      "250,000, 3 left",
      "1,000,000, 0 left",
    ]);
    // One they have not the coins for, and one there is no room for.
    expect(
      ["A coral", "A giant clam", "A rock arch"].map((words) =>
        isOff(within, words)
      )
    ).toStrictEqual([false, true, true]);
  });

  it("says what burning is before anything is asked of the wallet", async () => {
    const { planted, within } = await shown();
    await press(worded(within, "button", "Plant something"));
    await press(worded(within, "button", "A giant clam"));
    const told = wordsOf(within, "p");
    await press(worded(within, "button", "Not now"));
    const after = [...planted];
    await press(worded(within, "button", "A coral"));
    await press(worded(within, "button", "Burn and plant"));

    expect(told).toStrictEqual([tellBurn("clam")]);
    expect(told[0]).toContain("250,000");
    expect(told[0]).toContain("gone for good");
    expect(after).toStrictEqual([]);
    expect(planted).toStrictEqual(["coral"]);
    expect(wordsOf(within, "button")).toStrictEqual(["Plant something"]);
  });

  it("says how it stands, and offers nothing more while it is waited on", async () => {
    const { within } = await shown({}, { busy: true, word: "Sent." });

    expect(wordsOf(within, "output")).toStrictEqual(["Sent."]);
    expect(wordsOf(within, "button")).toStrictEqual([]);
  });
});
