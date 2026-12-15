import { describe, expect, it } from "bun:test";

import { act, labelAction } from "../../src/world/actions.ts";
import { MINUTE } from "../../src/world/clock.ts";
import { describeSeen } from "../../src/world/describe.ts";
import type { Arrangement, Destination, Piece } from "../../src/world/home.ts";
import {
  FIRST_HOME,
  WORN_AFTER,
  arrange,
  clothName,
  describeHomeCloth,
  isDestination,
  isDye,
  isFabric,
  isMount,
  isWeave,
  spotsAt,
  wear,
} from "../../src/world/home.ts";
import { advanceWorld, createWorld } from "../../src/world/world.ts";

const AT = 1_800_000_000_000;

const KITE: Piece = {
  height: 600,
  id: 1,
  shows: "Green weed on a string.",
  title: "Weed Kite",
  width: 800,
};

const EEL = { ...KITE, id: 2, title: "Little Eel" };
const CHEST = [KITE, EEL];

const move = (id: number, to: Destination): Arrangement => ({
  id,
  to,
  type: "arrange",
});

describe("setting things out", () => {
  it("leaves one of each where Kotako set it, and says what it put away", () => {
    const start = createWorld(7, AT);
    const first = act(start, move(1, "bedside"), AT, CHEST);
    const second = act(first.world, move(1, "mouth"), AT + MINUTE);
    const third = act(second.world, move(2, "mouth"), AT + 2 * MINUTE, [EEL]);

    expect(labelAction(move(1, "mouth"))).toBe("arrange 1 mouth");
    expect(start.display).toStrictEqual([]);
    expect(first.world.display).toStrictEqual([
      { ...KITE, mount: "stand", since: 1, spot: "bedside" },
    ]);
    expect(second.world.display).toStrictEqual([
      { ...KITE, mount: "stand", since: 1, spot: "mouth" },
    ]);
    expect(third.world.display).toStrictEqual([
      { ...EEL, mount: "stand", since: 1, spot: "mouth" },
    ]);
    expect(third.events).toStrictEqual([
      {
        at: AT + 2 * MINUTE,
        kind: "arranged",
        link: "/gallery",
        text: "Kotako set “Little Eel” just inside the mouth of the Den and put “Weed Kite” in the chest.",
      },
    ]);
    expect(
      act(third.world, move(2, "store"), AT + 3 * MINUTE).result.ok
    ).toBeFalse();
  });

  it("dates a stay by the day of Kotako's life, and keeps it through a change of how it is set up", () => {
    const start = createWorld(1, AT);
    const set = act(start, move(1, "mouth"), AT, CHEST);

    const hung = act(
      set.world,
      { ...move(1, "mouth"), mount: "weed" },
      AT + 1440 * MINUTE
    );

    expect(hung.world.display[0]).toStrictEqual({
      ...KITE,
      mount: "weed",
      since: 1,
      spot: "mouth",
    });
    expect(hung.events[0]?.text).toContain("hanging from a strand of weed");
    expect(
      act(hung.world, { ...move(1, "mouth"), mount: "weed" }, AT).result.ok
    ).toBeFalse();
    const moved = act(hung.world, move(1, "bedside"), AT + 1441 * MINUTE);
    expect(moved.world.display[0]).toStrictEqual({
      ...KITE,
      mount: "weed",
      since: 2,
      spot: "bedside",
    });
  });

  it("lets Kotako change the weed of one soft thing at home, and counts only the rests it had", () => {
    const start = createWorld(1, AT);

    const change = {
      colour: "gold",
      part: "bed",
      pattern: "woven",
      type: "decorate",
    } as const;

    const search = { query: "kite", type: "rummage" } as const;
    expect(labelAction(change)).toBe("decorate bed woven gold and cream");
    expect(labelAction(search)).toBe("rummage");
    const set = act(start, change, AT);
    expect(set.world.home.bed).toStrictEqual({
      colour: "gold",
      pattern: "woven",
    });
    expect(set.events[0]?.text).toBe(
      "Kotako changed the weed of the bed to woven gold and cream."
    );
    expect(act(set.world, change, AT + MINUTE).result.ok).toBeFalse();
    const nap = act(set.world, { type: "use_place" }, AT);
    expect(nap.world.home.rests).toBe(0);
    const woke = advanceWorld(nap.world, AT + 31 * MINUTE);
    expect(woke.world.home.rests).toBe(1);
    expect(advanceWorld(woke.world, AT + 32 * MINUTE).world.home.rests).toBe(1);

    const look = act(set.world, { type: "inspect" }, AT).world.creature
      .activity;

    expect(describeSeen(look, 1, [], set.world.home)).toContain(
      "Your bed is woven of woven gold and cream weed, your rug of banded red and cream and your curtain of plain brown."
    );
    expect(describeSeen(look, 1, [], set.world.home)).not.toContain(
      "the rug is fading"
    );
    expect(
      describeSeen(look, 1, [], { ...set.world.home, rests: WORN_AFTER })
    ).toContain("the rug is fading");
    expect(describeSeen(look, 1)).toContain("plain green");

    const away = createWorld(1, AT);
    away.creature.activity.placeId = "mooring";
    expect(act(away, change, AT).result.ok).toBeFalse();
    expect(act(away, search, AT).result.ok).toBeFalse();
    const found = act(set.world, search, AT + 2 * MINUTE);
    expect(found.world.search).toBe("kite");
    expect(found.events[0]?.text).not.toContain("kite");
    expect(
      act(found.world, move(1, "mouth"), AT + 3 * MINUTE, CHEST).world.search
    ).toBeNull();
  });

  it("leaves things as they are for a while when asked to change them over and over", () => {
    let { world } = act(createWorld(3, AT), move(1, "bedside"), AT, CHEST);

    for (const [index, to] of (
      ["mouth", "bedside", "mouth"] as const
    ).entries()) {
      ({ world } = act(world, move(1, to), AT + (index + 1) * MINUTE, CHEST));
    }

    const again = act(world, move(1, "bedside"), AT + 5 * MINUTE, CHEST);

    expect(again.result).toMatchObject({ ok: false });
  });

  it("lets a thing go in the chest from place to place, or go for good", () => {
    const here = act(createWorld(7, AT), move(1, "mouth"), AT, CHEST).world;
    const away = act(here, move(1, "store"), AT + MINUTE);
    const there = arrange([], [KITE], "wreck", move(1, "stern"));
    const gone = act(here, move(1, "discard"), AT + MINUTE);

    expect(away.world.display).toStrictEqual([]);
    expect(away.events[0]?.text).toBe(
      "Kotako put “Weed Kite” away in the chest."
    );
    expect(there).toMatchObject({
      display: [{ ...KITE, spot: "stern" }],
      ok: true,
    });
    expect(gone.world.display).toStrictEqual([]);
    expect(gone.events[0]?.text).toBe("Kotako let go of “Weed Kite” for good.");
  });

  it("will not make things up, reach across the reef, or change a spot on a refusal", () => {
    const here = act(createWorld(7, AT), move(1, "mouth"), AT, CHEST).world;

    const out = {
      ...here,
      creature: {
        ...here.creature,
        activity: { ...here.creature.activity, landmark: "arch" as const },
      },
    };

    const busy = act(here, { type: "inspect" }, AT).world;

    for (const refusal of [
      act(here, move(99, "mouth"), AT, [EEL]),
      act(here, move(2, "bench"), AT, [EEL]),
      act(here, move(1, "mouth"), AT),
      act(here, move(2, "store"), AT, [EEL]),
      act(out, move(1, "store"), AT),
      act(out, { query: "kite", type: "rummage" }, AT),
      act(busy, move(1, "store"), AT),
    ]) {
      expect(refusal.result.ok).toBeFalse();
      expect(refusal.world.display).toStrictEqual(here.display);
      expect(refusal.events[0]?.kind).toBe("refused");
    }

    expect(arrange(here.display, [], "wreck", move(1, "discard")).ok).toBe(
      false
    );
    expect(arrange([], CHEST, "shallows", move(2, "discard")).ok).toBe(false);
  });

  it("sees the work in its place on a look round, and never from out past a place", () => {
    const { world } = act(createWorld(7, AT), move(1, "mouth"), AT, CHEST);

    const inspecting = act(world, { type: "inspect" }, AT).world.creature
      .activity;

    expect(describeSeen(inspecting, 7, world.display)).toContain(
      "“Weed Kite” is just inside the mouth of the Den. Green weed on a string. It is on a stand of flat stones."
    );
    expect(
      describeSeen(
        inspecting,
        7,
        world.display.map((piece) => ({ ...piece, mount: undefined }))
      )
    ).toContain("It is on a stand of flat stones.");
    expect(
      describeSeen({ ...inspecting, landmark: "arch" }, 7, world.display)
    ).not.toContain(KITE.title);
  });
});

describe("the names of things at home", () => {
  it("knows each spot, way of setting up, soft thing, weed and weave, and nothing else", () => {
    expect(spotsAt("den")).toStrictEqual(["bedside", "mouth"]);
    expect(spotsAt("wreck")).toStrictEqual(["bench", "stern"]);
    expect(spotsAt("pass")).toStrictEqual([]);

    for (const [guard, good] of [
      [isDestination, "store"],
      [isMount, "wedge"],
      [isFabric, "curtain"],
      [isDye, "brown"],
      [isWeave, "banded"],
    ] as const) {
      expect(guard(good)).toBeTrue();
      expect(guard("__proto__")).toBeFalse();
    }
  });

  it("says what the weed is, and how worn the Den is", () => {
    expect(clothName({ colour: "red", pattern: "plain" })).toBe("plain red");
    expect(describeHomeCloth(FIRST_HOME)).toBe(
      "bed: plain green, rug: banded red and cream, curtain: plain brown"
    );
    expect(wear(FIRST_HOME)).toBe(0);
    expect(wear({ ...FIRST_HOME, rests: WORN_AFTER / 2 })).toBe(0.5);
    expect(wear({ ...FIRST_HOME, rests: WORN_AFTER * 3 })).toBe(1);
  });
});
