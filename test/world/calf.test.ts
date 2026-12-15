import { describe, expect, it } from "bun:test";

import type { Calf, CalfDoing } from "../../src/world/calf.ts";
import {
  CALF_NAME,
  CALF_SLEEP_MS,
  CALF_USE,
  CALF_WAIT_MAX_MINUTES,
  SONG_COOLDOWN_SECONDS,
  SONG_MAX_LENGTH,
  WATERS,
  WATER_IDS,
  advanceCalf,
  calfAct,
  calfRates,
  calfSleepAt,
  calfWhereAt,
  canCalfUse,
  createCalf,
  describeCalfDoing,
  describeCalfWaking,
  heardFromKotako,
  isCalfBusy,
  isCalfDown,
  isCalfUse,
  isWaterId,
  labelCalfAction,
  nextCalfSleep,
  swimSeconds,
  usesAt,
  yourWater,
} from "../../src/world/calf.ts";
import { DAY_MS, HOUR, MINUTE, SECOND } from "../../src/world/clock.ts";

/** Midnight on some day, by the reef's clock. */
const MIDNIGHT = DAY_MS * 20_000;

/** Four in the morning: the calf's last sleep is over, the next is at eight. */
const FOUR = MIDNIGHT + 4 * HOUR;

/** The calf with nothing on in a water, at four. */
const calfIn = (water: CalfDoing["water"], at = FOUR): Calf => ({
  ...createCalf(at),
  doing: { endsAt: null, kind: "idle", startedAt: at, water },
});

/** The calf in the middle of something that ends in a while. */
const calfDoing = (doing: Partial<CalfDoing>, at = FOUR): Calf => ({
  ...createCalf(at),
  doing: {
    endsAt: at + 10 * MINUTE,
    kind: "nurse",
    startedAt: at,
    water: "mother",
    ...doing,
  },
});

describe("the whale's calf", () => {
  it("begins at its mother's side, content, with nothing on", () => {
    const calf = createCalf(FOUR);

    expect(calf.doing).toEqual({
      endsAt: null,
      kind: "idle",
      startedAt: FOUR,
      water: "mother",
    });
    expect(calf.needs.belly).toBe(0.8);
    expect(CALF_NAME).toBe("Umi");
  });

  it("has four waters, each with a name, and things to do in each", () => {
    expect(WATER_IDS.map((id) => WATERS[id].id)).toEqual([...WATER_IDS]);
    expect(usesAt("mother")).toEqual(["nurse", "nap"]);
    expect(usesAt("edge")).toEqual(["peer"]);
    expect(yourWater("mother")).toBe("your mother's side");
    expect([isWaterId("deep"), isWaterId("den"), isCalfUse("dive")]).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("takes as long to swim back as it took to swim out", () => {
    expect(swimSeconds("mother", "edge")).toBe(80);
    expect(swimSeconds("edge", "mother")).toBe(80);
    expect(swimSeconds("deep", "deep")).toBe(0);
  });
});

describe("what the calf's needs do", () => {
  it("run down by themselves, and its mother's side fills its need for company", () => {
    const away = calfRates(calfIn("edge").doing);
    const beside = calfRates(calfIn("mother").doing);

    expect(away.company).toBeLessThan(0);
    expect(beside.company).toBeGreaterThan(0);
    expect(beside.comfort).toBeGreaterThan(away.comfort);
    expect(beside.belly).toBe(away.belly);
  });

  it("tire it faster on a swim, and are filled by what it does about them", () => {
    const idle = calfRates(calfIn("edge").doing);

    const swimming = calfRates(
      calfDoing({ kind: "swimming", to: "deep", water: "edge" }).doing
    );

    const nursing = calfRates(calfDoing({ kind: "nurse" }).doing);
    const asleep = calfRates(calfDoing({ kind: "sleeping" }).doing);

    expect(swimming.rest).toBeLessThan(idle.rest);
    expect(nursing.belly).toBeCloseTo(0.6 / CALF_USE.nurse.seconds, 10);
    expect(asleep.rest).toBeGreaterThan(0);
    expect(asleep.company).toBe(0);
  });
});

describe("when the calf sleeps", () => {
  it("is for an hour, four times a day, from two, eight, two and eight", () => {
    expect(nextCalfSleep(FOUR)).toEqual({
      from: MIDNIGHT + 8 * HOUR,
      until: MIDNIGHT + 9 * HOUR,
    });
    expect(nextCalfSleep(MIDNIGHT + 8.5 * HOUR).from).toBe(MIDNIGHT + 8 * HOUR);
    expect(nextCalfSleep(MIDNIGHT + 9 * HOUR).from).toBe(MIDNIGHT + 14 * HOUR);
    expect(CALF_SLEEP_MS).toBe(HOUR);
  });

  it("is in a sleep from when it begins until it ends, and not between", () => {
    expect(calfSleepAt(FOUR)).toBeNull();
    expect(calfSleepAt(MIDNIGHT + 8 * HOUR)?.until).toBe(MIDNIGHT + 9 * HOUR);
    expect(calfSleepAt(MIDNIGHT + 9 * HOUR)).toBeNull();
  });

  it("falls asleep at its mother's side when the hour comes, and wakes when it is over", () => {
    const asleep = advanceCalf(calfIn("mother"), MIDNIGHT + 8.5 * HOUR);
    const woken = advanceCalf(asleep.calf, MIDNIGHT + 9.5 * HOUR);

    expect(asleep.calf.doing).toMatchObject({
      endsAt: MIDNIGHT + 9 * HOUR,
      kind: "sleeping",
      startedAt: MIDNIGHT + 8 * HOUR,
    });
    expect(asleep.events).toEqual([
      {
        at: MIDNIGHT + 8 * HOUR,
        kind: "slept",
        text: "Umi fell asleep at its mother's side.",
      },
    ]);
    expect(woken.calf.doing.kind).toBe("idle");
    expect(woken.events).toEqual([
      {
        at: MIDNIGHT + 9 * HOUR,
        kind: "woke",
        text: "Umi woke at its mother's side.",
      },
    ]);
    expect(woken.calf.needs.rest).toBeGreaterThan(asleep.calf.needs.rest);
  });

  it("is taken back to its mother first when it is somewhere else", () => {
    const { calf, events } = advanceCalf(
      calfIn("deep"),
      MIDNIGHT + 8 * HOUR + MINUTE
    );

    const later = advanceCalf(calf, MIDNIGHT + 8 * HOUR + 3 * MINUTE);

    expect(calf.doing).toMatchObject({
      kind: "swimming",
      to: "mother",
      water: "deep",
    });
    expect(events).toEqual([]);
    expect(later.calf.doing.kind).toBe("sleeping");
    expect(later.events.map((event) => event.kind)).toEqual([
      "arrived",
      "slept",
    ]);
    expect(later.events[0]?.text).toBe("Umi got back to its mother's side.");
  });

  it("finishes what it is in the middle of first, and is not put down for a last minute", () => {
    const busy = calfDoing(
      { endsAt: MIDNIGHT + 8 * HOUR + 59.5 * MINUTE, kind: "nap" },
      MIDNIGHT + 7.9 * HOUR
    );

    const through = advanceCalf(busy, MIDNIGHT + 8.5 * HOUR);
    const after = advanceCalf(busy, MIDNIGHT + 10 * HOUR);

    expect(through.calf.doing.kind).toBe("nap");
    expect(after.calf.doing.kind).toBe("idle");
    expect(after.events.map((event) => event.kind)).toEqual(["finished"]);
  });
});

describe("the calf as time goes by", () => {
  it("gets hungrier and more bored with nothing on", () => {
    const { calf, events } = advanceCalf(calfIn("edge"), FOUR + HOUR);

    expect(calf.at).toBe(FOUR + HOUR);
    expect(calf.needs.belly).toBeCloseTo(0.8 - 1 / 4, 6);
    expect(calf.needs.curiosity).toBeCloseTo(0.8 - 1 / 3, 6);
    expect(events).toEqual([]);
  });

  it("arrives where it was swimming to, and is free there", () => {
    const swimming = calfDoing({
      endsAt: FOUR + 80 * SECOND,
      kind: "swimming",
      to: "edge",
      water: "mother",
    });

    const { calf, events } = advanceCalf(swimming, FOUR + 2 * MINUTE);

    expect(calf.doing).toEqual({
      endsAt: null,
      kind: "idle",
      startedAt: FOUR + 80 * SECOND,
      water: "edge",
    });
    expect(events).toEqual([
      {
        at: FOUR + 80 * SECOND,
        kind: "arrived",
        text: "Umi reached the edge of the reef.",
      },
    ]);
  });

  it("is the better for something it needed, and says nothing of a wait being over", () => {
    const hungry = calfDoing({ kind: "nurse", rewarding: true });
    const fed = advanceCalf(hungry, FOUR + 11 * MINUTE);
    const waited = advanceCalf(calfDoing({ kind: "waiting" }), FOUR + HOUR);

    expect(fed.events).toEqual([
      {
        at: FOUR + 10 * MINUTE,
        kind: "finished",
        text: "Umi had its fill of milk.",
      },
    ]);
    expect(fed.calf.moodBump).toBeGreaterThan(0);
    expect(waited.events).toEqual([]);
    expect(waited.calf.doing.kind).toBe("idle");
  });

  it("gets over a lift and over a knock alike", () => {
    const lifted = advanceCalf(
      { ...calfIn("edge"), moodBump: 0.2 },
      FOUR + MINUTE
    );

    const knocked = advanceCalf(
      { ...calfIn("edge"), moodBump: -0.2 },
      FOUR + MINUTE
    );

    const long = advanceCalf(
      { ...calfIn("edge"), moodBump: -0.2 },
      FOUR + HOUR
    );

    expect(lifted.calf.moodBump).toBeCloseTo(0.185, 6);
    expect(knocked.calf.moodBump).toBeCloseTo(-0.185, 6);
    expect(long.calf.moodBump).toBe(0);
  });
});

describe("what the calf is doing, in words", () => {
  it("says where it is idling and where it is swimming to", () => {
    expect(describeCalfDoing(calfIn("surface").doing)).toBe(
      "Bobbing at the top of the water"
    );
    expect(
      describeCalfDoing(
        calfDoing({ kind: "swimming", to: "mother", water: "deep" }).doing
      )
    ).toBe("Swimming back to its mother");
    expect(
      describeCalfDoing(
        calfDoing({ kind: "swimming", to: "deep", water: "edge" }).doing
      )
    ).toBe("Swimming to the deep");
    expect(describeCalfDoing(calfDoing({ kind: "play" }).doing)).toBe(
      "Playing at the top of the water"
    );
  });

  it("says how long a sleeping calf has left, in the watcher's own time", () => {
    const asleep = calfDoing({ endsAt: FOUR + HOUR, kind: "sleeping" }).doing;

    expect(describeCalfWaking(asleep, FOUR)).toBe("Wakes in 60 minutes");
    expect(describeCalfWaking(asleep, FOUR, 2)).toBe("Wakes in 30 minutes");
    expect(describeCalfWaking(asleep, FOUR + HOUR)).toBeNull();
    expect(describeCalfWaking(calfIn("mother").doing, FOUR)).toBeNull();
  });

  it("is down where Kotako can write to it only when it is at the edge", () => {
    expect(isCalfDown(calfIn("edge"))).toBeTruthy();
    expect(isCalfDown(calfIn("mother"))).toBeFalsy();
    expect(
      isCalfDown(calfDoing({ kind: "swimming", to: "deep", water: "edge" }))
    ).toBeFalsy();
  });

  it("is somewhere between two waters on a swim, and in one otherwise", () => {
    const swimming = calfDoing({
      endsAt: FOUR + 80 * SECOND,
      kind: "swimming",
      to: "edge",
      water: "mother",
    });

    expect(calfWhereAt(swimming, FOUR + 20 * SECOND)).toEqual({
      along: 0.25,
      from: "mother",
      to: "edge",
    });
    expect(calfWhereAt(swimming, FOUR + HOUR).along).toBe(1);
    expect(calfWhereAt(calfIn("deep"), FOUR)).toEqual({
      along: 1,
      from: "deep",
      to: "deep",
    });
  });
});

describe("what the calf can do", () => {
  it("swims to another water, and not to the one it is in", () => {
    const swum = calfAct(
      calfIn("mother"),
      { type: "swim_to", water: "edge" },
      FOUR
    );

    const stayed = calfAct(
      calfIn("edge"),
      { type: "swim_to", water: "edge" },
      FOUR
    );

    expect(swum.calf.doing).toEqual({
      endsAt: FOUR + 80 * SECOND,
      kind: "swimming",
      startedAt: FOUR,
      to: "edge",
      water: "mother",
    });
    expect(swum.result).toEqual({
      ok: true,
      summary: "Swimming to the edge of the reef.",
    });
    expect(stayed.result).toEqual({
      ok: false,
      reason: "You are there already.",
    });
    expect(stayed.calf.moodBump).toBeLessThan(0);
  });

  it("does what a water is for, and feels the better for one it needed", () => {
    const hungry: Calf = {
      ...calfIn("mother"),
      needs: { ...calfIn("mother").needs, belly: 0.3 },
    };

    const { calf, result } = calfAct(hungry, { type: "nurse" }, FOUR);
    const full = calfAct(calfIn("mother"), { type: "nurse" }, FOUR);

    expect(result).toEqual({
      ok: true,
      summary: "Having milk at its mother's side.",
    });
    expect(calf.doing).toMatchObject({ kind: "nurse", rewarding: true });
    expect(calf.cooldowns.nurse).toBe(
      FOUR + (CALF_USE.nurse.seconds + CALF_USE.nurse.cooldownSeconds) * SECOND
    );
    expect(calf.recent).toEqual(["nurse"]);
    expect(full.calf.doing.rewarding).toBeFalsy();
  });

  it("is turned down in the wrong water, too soon, and when it keeps on at one thing", () => {
    const elsewhere = calfAct(calfIn("edge"), { type: "nurse" }, FOUR);

    const rested: Calf = {
      ...calfIn("mother"),
      cooldowns: { nap: FOUR + HOUR },
    };

    const soon = calfAct(rested, { type: "nap" }, FOUR);

    const dull: Calf = { ...calfIn("edge"), recent: ["peer", "peer", "peer"] };
    const again = calfAct(dull, { type: "peer" }, FOUR);

    expect(elsewhere.result).toEqual({
      ok: false,
      reason:
        "That is something for your mother's side. You would have to swim there first.",
    });
    expect(soon.result).toEqual({
      ok: false,
      reason: "You have only just done that. Give it another 60 minutes.",
    });
    expect(again.result).toEqual({
      ok: false,
      reason: "You keep doing the same thing. Do something else for a bit.",
    });
    expect([
      canCalfUse(rested, "nap", FOUR),
      canCalfUse(dull, "peer", FOUR),
    ]).toEqual([false, false]);
    expect(canCalfUse(calfIn("edge"), "peer", FOUR)).toBeTruthy();
  });

  it("sings a line, which takes no time, and has to catch its breath after", () => {
    const sung = calfAct(
      calfIn("edge"),
      { text: " hello small one ", type: "sing" },
      FOUR
    );

    const again = calfAct(
      sung.calf,
      { text: "and again", type: "sing" },
      FOUR + SECOND
    );

    expect(sung.result).toEqual({
      ok: true,
      summary: "You sang it.",
      sung: "hello small one",
    });
    expect(sung.events).toEqual([
      {
        at: FOUR,
        kind: "said",
        line: "hello small one",
        text: "Umi sang: “hello small one”",
      },
    ]);
    expect(sung.calf.doing.kind).toBe("idle");
    expect(sung.calf.cooldowns.sing).toBe(
      FOUR + SONG_COOLDOWN_SECONDS * SECOND
    );
    expect(again.result).toEqual({
      ok: false,
      reason:
        "You have only just sung. Catch your breath for another 2 minutes.",
    });
  });

  it("sings nothing when there is nothing to sing, or too much", () => {
    const nothing = calfAct(calfIn("edge"), { text: "  ", type: "sing" }, FOUR);

    const long = calfAct(
      calfIn("edge"),
      { text: "la".repeat(SONG_MAX_LENGTH), type: "sing" },
      FOUR
    );

    expect(nothing.result).toEqual({
      ok: false,
      reason: "You opened your mouth and nothing came.",
    });
    expect(long.result).toEqual({
      ok: false,
      reason:
        "That is too much to sing in one breath. Keep it to 140 characters or fewer.",
    });
  });

  it("waits about for a few minutes, and for no longer than it may", () => {
    const waited = calfAct(
      calfIn("deep"),
      { minutes: 3.4, type: "wait" },
      FOUR
    );

    const long = calfAct(
      calfIn("deep"),
      { minutes: CALF_WAIT_MAX_MINUTES + 1, type: "wait" },
      FOUR
    );

    expect(waited.calf.doing).toEqual({
      endsAt: FOUR + 3 * MINUTE,
      kind: "waiting",
      startedAt: FOUR,
      water: "deep",
    });
    expect(waited.result).toEqual({ ok: true, summary: "Waiting about." });
    expect(long.result).toEqual({
      ok: false,
      reason: "You can wait about for 1 to 10 minutes.",
    });
    expect([
      isCalfBusy(waited.calf.doing),
      isCalfBusy(calfIn("deep").doing),
    ]).toEqual([false, false]);
  });

  it("can only sing or carry on in the middle of something", () => {
    const busy = calfDoing({ kind: "nurse" });
    const carried = calfAct(busy, { type: "carry_on" }, FOUR);
    const sung = calfAct(busy, { text: "mm", type: "sing" }, FOUR);
    const swum = calfAct(busy, { type: "swim_to", water: "edge" }, FOUR);

    expect(isCalfBusy(busy.doing)).toBeTruthy();
    expect(carried.result).toEqual({ ok: true, summary: "You carried on." });
    expect(carried.calf).toBe(busy);
    expect(sung.result.ok).toBeTruthy();
    expect(swum.result).toEqual({
      ok: false,
      reason: "You are in the middle of something. It is over in 10 minutes.",
    });
  });

  it("is a little less alone for a line from Kotako, and never more than full", () => {
    const lonely: Calf = {
      ...calfIn("edge"),
      needs: { ...calfIn("edge").needs, company: 0.5 },
    };

    expect(heardFromKotako(lonely).needs.company).toBeCloseTo(0.62, 10);
    expect(
      heardFromKotako({
        ...lonely,
        needs: { ...lonely.needs, company: 0.95 },
      }).needs.company
    ).toBe(1);
  });

  it("is written down in a few words for the log", () => {
    expect(labelCalfAction({ type: "swim_to", water: "deep" })).toBe(
      "swim_to deep"
    );
    expect(labelCalfAction({ minutes: 4, type: "wait" })).toBe("wait 4");
    expect(labelCalfAction({ type: "dive" })).toBe("dive");
  });
});
