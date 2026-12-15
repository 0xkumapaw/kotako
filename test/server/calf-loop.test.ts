import { describe, expect, it } from "bun:test";

import type { CalfState } from "../../src/server/calf-loop.ts";
import {
  CALF_IDLE_MS,
  CALF_NEWS_KEPT,
  CALF_PAUSE_MS,
  CALF_URGENT_GAP_MS,
  applyCalfTurn,
  calfTurnDue,
  createCalfState,
  hearKotako,
  standInCalfAction,
  takeCalfNews,
  tendCalf,
  toldToCalf,
} from "../../src/server/calf-loop.ts";
import type { Calf, CalfDoing } from "../../src/world/calf.ts";
import { CALF_USE } from "../../src/world/calf.ts";
import { DAY_MS, HOUR, MINUTE, SECOND } from "../../src/world/clock.ts";

/** Four in the morning on some day: the calf next sleeps at eight. */
const AT = DAY_MS * 20_000 + 4 * HOUR;
const EIGHT = AT + 4 * HOUR;

/** The calf's state with it doing a given thing. */
const stateDoing = (
  doing: Partial<CalfDoing>,
  more: Partial<Calf> = {}
): CalfState => {
  const state = createCalfState(AT);

  return {
    ...state,
    calf: { ...state.calf, ...more, doing: { ...state.calf.doing, ...doing } },
  };
};

describe("what is kept of the calf", () => {
  it("begins with a calf at its mother's side that is due a turn", () => {
    const state = createCalfState(AT);

    expect(state.calf.doing.water).toBe("mother");
    expect(state).toMatchObject({
      inbox: [],
      last: null,
      nextTurnAt: AT,
      said: null,
      thought: null,
    });
    expect(calfTurnDue(state, AT)).toBeTruthy();
  });

  it("tells the calf what happened to it as something that happened to you", () => {
    expect(toldToCalf("Umi got back to its mother's side.")).toBe(
      "You got back to your mother's side."
    );
  });
});

describe("bringing the calf up to a moment", () => {
  it("keeps what happened on the way as news for its next turn", () => {
    const swimming = stateDoing({
      endsAt: AT + 80 * SECOND,
      kind: "swimming",
      to: "edge",
    });

    const { events, state } = tendCalf(
      { ...swimming, thought: "going to look" },
      AT + 2 * MINUTE
    );

    expect(events.map((event) => event.kind)).toEqual(["arrived"]);
    expect(state.inbox).toEqual(["You reached the edge of the reef."]);
    expect(state.calf.doing.water).toBe("edge");
    expect(state.thought).toBe("going to look");
  });

  it("lets go of what was on its mind when it falls asleep, and of the oldest news", () => {
    const full: CalfState = {
      ...createCalfState(AT),
      inbox: Array.from(
        { length: CALF_NEWS_KEPT },
        (_, index) => `news ${index}`
      ),
      said: { at: AT, text: "la" },
      thought: "sleepy",
    };

    const { state } = tendCalf(full, EIGHT + MINUTE);

    expect(state.calf.doing.kind).toBe("sleeping");
    expect([state.thought, state.said]).toEqual([null, null]);
    expect(state.inbox).toHaveLength(CALF_NEWS_KEPT);
    expect(state.inbox.at(-1)).toBe("You fell asleep at your mother's side.");
    expect(state.inbox[0]).toBe("news 1");
  });
});

describe("when the calf is given a turn", () => {
  it("is when it is free and its time has come", () => {
    const waiting = { ...createCalfState(AT), nextTurnAt: AT + MINUTE };
    const busy = stateDoing({ endsAt: AT + HOUR, kind: "nurse" });

    expect(calfTurnDue(waiting, AT)).toBeFalsy();
    expect(calfTurnDue(waiting, AT + MINUTE)).toBeTruthy();
    expect(calfTurnDue(busy, AT + MINUTE)).toBeFalsy();
    expect(
      calfTurnDue(stateDoing({ endsAt: AT + HOUR, kind: "waiting" }), AT)
    ).toBeTruthy();
  });

  it("is at once when Kotako has written, whatever it is doing, but never in its sleep", () => {
    const busy = stateDoing({ endsAt: AT + HOUR, kind: "nurse" });
    const heard = hearKotako(busy, "oi", AT + MINUTE).state;
    const justTurned = { ...heard, turnedAt: AT + MINUTE - SECOND };
    const asleep = stateDoing({ endsAt: AT + HOUR, kind: "sleeping" });

    expect(calfTurnDue(heard, AT + MINUTE)).toBeTruthy();
    expect(calfTurnDue(justTurned, AT + MINUTE)).toBeFalsy();
    expect(
      calfTurnDue(justTurned, AT + MINUTE - SECOND + CALF_URGENT_GAP_MS)
    ).toBeTruthy();
    expect(
      calfTurnDue(hearKotako(asleep, "oi", AT).state, AT + MINUTE)
    ).toBeFalsy();
  });

  it("hears a line of Kotako's as news, is a little less alone, and has it written down", () => {
    const lonely = stateDoing(
      {},
      { needs: { ...createCalfState(AT).calf.needs, company: 0.4 } }
    );

    const { events, state } = hearKotako(lonely, "oi. you", AT);

    expect(events).toEqual([
      {
        at: AT,
        kind: "heard",
        line: "oi. you",
        text: "Kotako wrote in ink for Umi: “oi. you”",
      },
    ]);
    expect(state.inbox).toEqual(["Tako wrote in ink for you: “oi. you”"]);
    expect(state.calf.needs.company).toBeCloseTo(0.52, 10);
    expect(state.urgent).toBeTruthy();
  });

  it("has its news taken off as the turn begins, and is not asked again for a while", () => {
    const state = takeCalfNews(
      { ...createCalfState(AT), inbox: ["news"], urgent: true },
      AT + MINUTE
    );

    expect(state).toMatchObject({
      inbox: [],
      nextTurnAt: AT + MINUTE + CALF_IDLE_MS,
      turnedAt: AT + MINUTE,
      urgent: false,
    });
  });
});

describe("what a turn does", () => {
  it("has the calf begin what it chose, and asks it again a little after that is over", () => {
    const turned = applyCalfTurn(
      createCalfState(AT),
      { action: { type: "nurse" }, problem: null, thought: "milk" },
      AT
    );

    const ends = AT + CALF_USE.nurse.seconds * SECOND;

    expect(turned).toMatchObject({
      accepted: true,
      events: [],
      label: "nurse",
      sung: null,
    });
    expect(turned.state).toMatchObject({
      last: "nurse: Having milk at its mother's side.",
      nextTurnAt: ends + CALF_PAUSE_MS,
      thought: "milk",
      turnedAt: AT,
      turns: 1,
    });
    expect(turned.state.calf.doing.kind).toBe("nurse");
  });

  it("has what it sang up for whoever is watching, and asks again in a few minutes", () => {
    const turned = applyCalfTurn(
      createCalfState(AT),
      { action: { text: "la", type: "sing" }, problem: null, thought: null },
      AT
    );

    expect(turned.sung).toBe("la");
    expect(turned.events.map((event) => event.kind)).toEqual(["said"]);
    expect(turned.state.said).toEqual({ at: AT, text: "la" });
    expect(turned.state.nextTurnAt).toBe(AT + CALF_IDLE_MS);
    expect(turned.state.last).toBe("sing: You sang it.");
  });

  it("tells it next time why something could not be done", () => {
    const refused = applyCalfTurn(
      createCalfState(AT),
      { action: { type: "dive" }, problem: null, thought: "down" },
      AT
    );

    const unread = applyCalfTurn(
      { ...createCalfState(AT), said: { at: AT, text: "old" } },
      { action: null, problem: "Nothing was done.", thought: null },
      AT
    );

    expect(refused.accepted).toBeFalsy();
    expect(refused.state.last).toBe(
      "dive could not be done: That is something for the deep. You would have to swim there first."
    );
    expect(unread).toMatchObject({ accepted: null, label: null, sung: null });
    expect(unread.state.last).toBe("Nothing was done.");
    expect(unread.state.said).toBeNull();
  });
});

describe("the calf with no mind to ask", () => {
  it("sees to whichever need is lowest, swimming to where that is done first", () => {
    const hungry = stateDoing(
      { water: "edge" },
      {
        needs: {
          belly: 0.2,
          comfort: 0.5,
          company: 0.9,
          curiosity: 0.9,
          rest: 0.9,
        },
      }
    ).calf;

    const beside: Calf = {
      ...hungry,
      doing: { ...hungry.doing, water: "mother" },
    };

    expect(standInCalfAction(hungry, AT)).toEqual({
      type: "swim_to",
      water: "mother",
    });
    expect(standInCalfAction(beside, AT)).toEqual({ type: "nurse" });
  });

  it("goes back to its mother when it is lonely, and tries the next thing when it cannot do the first", () => {
    const needs = {
      belly: 0.9,
      comfort: 0.9,
      company: 0.2,
      curiosity: 0.4,
      rest: 0.9,
    };

    const lonely = stateDoing({ water: "deep" }, { needs }).calf;
    const beside = stateDoing({ water: "mother" }, { needs }).calf;

    const peered: Calf = {
      ...beside,
      cooldowns: { peer: AT + HOUR },
    };

    expect(standInCalfAction(lonely, AT)).toEqual({
      type: "swim_to",
      water: "mother",
    });
    expect(standInCalfAction(beside, AT)).toEqual({
      type: "swim_to",
      water: "edge",
    });
    expect(standInCalfAction(peered, AT)).toEqual({
      type: "swim_to",
      water: "deep",
    });
  });

  it("waits about when it wants for nothing, or can do nothing about what it wants", () => {
    const tired = stateDoing(
      {},
      {
        cooldowns: { nap: AT + HOUR },
        needs: {
          belly: 0.9,
          comfort: 0.9,
          company: 0.9,
          curiosity: 0.9,
          rest: 0.3,
        },
      }
    ).calf;

    expect(standInCalfAction(createCalfState(AT).calf, AT)).toEqual({
      minutes: 5,
      type: "wait",
    });
    expect(standInCalfAction(tired, AT)).toEqual({ minutes: 5, type: "wait" });
  });

  it("carries on with whatever it is in the middle of", () => {
    expect(
      standInCalfAction(stateDoing({ endsAt: AT + HOUR, kind: "nap" }).calf, AT)
    ).toEqual({ type: "carry_on" });
  });
});
