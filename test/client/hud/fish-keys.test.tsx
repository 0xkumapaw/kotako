import { describe, expect, it } from "bun:test";

import { FishPad, FishSwitch } from "../../../src/client/hud/fish-keys.tsx";
import type { You } from "../../../src/client/live/fish-messages.ts";
import type { Holding } from "../../../src/client/live/use-holder.ts";
import type { RideView } from "../../../src/client/scene/camera.ts";
import type { FishAsk } from "../../../src/world/fish.ts";
import { draw, press, settle, withPage } from "../page.ts";
import { named, wordsOf } from "./on-the-page.ts";

withPage();

const NOBODY: You = { glass: null, id: null, why: null };
const A_FISH: You = { glass: 2, id: "mine", why: null };

/** Where a test has no use for the ride key. */
const NOTHING = (): void => undefined;

/** What a test asks of a fish with, and what it asked. */
interface Asking {
  asked: FishAsk[];
  ask: (ask: FishAsk) => void;
}

/** What was asked of the fish, first to last. */
const asking = (): Asking => {
  const asked: FishAsk[] = [];

  return {
    ask: (ask) => {
      asked.push(ask);
    },
    asked,
  };
};

describe("the key for being a fish", () => {
  it("makes the visitor a fish, and takes them off the reef again", async () => {
    const { ask, asked } = asking();
    const before = await draw(<FishSwitch ask={ask} connected you={NOBODY} />);
    const offKey = named(before, "Be a fish");
    const off = offKey.getAttribute("aria-pressed");
    await press(offKey);
    const after = await draw(<FishSwitch ask={ask} connected you={A_FISH} />);
    const on = named(after, "Be a fish").getAttribute("aria-pressed");
    await press(named(after, "Be a fish"));

    expect([off, on]).toStrictEqual(["false", "true"]);
    expect(asked).toStrictEqual([{ do: "join" }, { do: "leave" }]);
  });

  it("is not there while the reef cannot be reached", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishSwitch ask={ask} connected={false} you={NOBODY} />
    );

    expect(within.querySelector("button")).toBeNull();
  });
});

describe("what a fish can do", () => {
  it("is nothing for a visitor who is not a fish", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishPad
        ask={ask}
        holding={null}
        onRide={NOTHING}
        pearl={null}
        riding={null}
        you={NOBODY}
      />
    );

    expect(within.querySelector("section")).toBeNull();
  });

  it("says how to get about, and does each thing when asked", async () => {
    const { ask, asked } = asking();

    const within = await draw(
      <FishPad
        ask={ask}
        holding={null}
        onRide={NOTHING}
        pearl={null}
        riding={null}
        you={A_FISH}
      />
    );

    const names = [...within.querySelectorAll("button")].map((button) =>
      button.getAttribute("aria-label")
    );

    for (const button of within.querySelectorAll("button:not([data-camera])")) {
      // oxlint-disable-next-line no-await-in-loop -- each press is its own.
      await press(button);
    }

    expect(wordsOf(within, "section > p > span")).toStrictEqual([
      "Swim with W A S D, up with E and down with Q.",
      "Swim with the stick, and up and down with the arrows.",
    ]);
    expect(names).toStrictEqual([
      "Follow Kotako",
      "Blow bubbles",
      "Do a loop",
      "Nudge Kotako",
      "Leave a bit of sea glass (2 left today)",
      "Swim behind your fish",
    ]);
    expect(asked.map((one) => one.do)).toStrictEqual([
      "follow",
      "bubbles",
      "loop",
      "nudge",
      "glass",
    ]);
  });

  it("has no sea glass to leave once the day's is left", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishPad
        ask={ask}
        holding={null}
        onRide={NOTHING}
        pearl={null}
        riding={null}
        you={{ ...A_FISH, glass: 0 }}
      />
    );

    expect(
      named(within, "Leave a bit of sea glass (0 left today)").hasAttribute(
        "disabled"
      )
    ).toBeTruthy();
  });

  it("says for a little while why something could not be done", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishPad
        ask={ask}
        holding={null}
        onRide={NOTHING}
        pearl={null}
        riding={null}
        you={{ ...A_FISH, why: "Swim up to Kotako first." }}
      />
    );

    const said = wordsOf(within, "section > p");
    await settle(3600);

    expect(said).toStrictEqual(["Swim up to Kotako first."]);
    expect(wordsOf(within, "section > p > span")).toHaveLength(2);
  });

  it("brings out what there is for a holder, and puts it away", async () => {
    const { ask } = asking();

    const holding: Holding = {
      busy: false,
      holder: null,
      planting: { busy: false, grown: 0, plant: NOTHING, word: null },
      takeOff: NOTHING,
      wallets: [],
      wear: NOTHING,
      word: null,
    };

    const within = await draw(
      <FishPad
        ask={ask}
        holding={holding}
        onRide={NOTHING}
        pearl={null}
        riding={null}
        you={A_FISH}
      />
    );

    const before = within.querySelector("output");
    await press(named(within, "Swim as a holder"));
    const out = wordsOf(within, "output");
    await press(named(within, "Swim as a holder"));

    expect(before).toBeNull();
    expect(out).toStrictEqual(["There is no Solana wallet in this browser."]);
    expect(within.querySelector("output")).toBeNull();
  });

  it("takes the camera from behind the fish to its eyes, and back to Kotako", async () => {
    const { ask } = asking();
    const views: (RideView | null)[] = [];

    const onRide = (view: RideView | null): void => {
      views.push(view);
    };

    const names: (string | null)[] = [];

    for (const riding of [null, "behind", "eyes"] as const) {
      // oxlint-disable-next-line no-await-in-loop -- each is drawn and pressed in turn.
      const within = await draw(
        <FishPad
          ask={ask}
          holding={null}
          onRide={onRide}
          pearl={null}
          riding={riding}
          you={A_FISH}
        />
      );

      const key = within.querySelector("[data-camera]");
      names.push(key?.getAttribute("aria-label") ?? null);

      if (key) {
        // oxlint-disable-next-line no-await-in-loop -- as above.
        await press(key);
      }
    }

    expect(names).toStrictEqual([
      "Swim behind your fish",
      "See through your fish’s eyes",
      "Back to watching Kotako",
    ]);
    expect(views).toStrictEqual(["behind", "eyes", null]);
  });
});
