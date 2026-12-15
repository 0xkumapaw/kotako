import type { Calf, CalfAction, CalfEvent, CalfUse } from "../world/calf.ts";
import {
  CALF_NAME,
  CALF_USE,
  advanceCalf,
  calfAct,
  canCalfUse,
  createCalf,
  heardFromKotako,
  isCalfBusy,
  labelCalfAction,
} from "../world/calf.ts";
import { MINUTE, SECOND } from "../world/clock.ts";
import type { NeedId } from "../world/needs.ts";
import { NEED_IDS } from "../world/needs.ts";
import type { Said } from "../world/world.ts";

/**
 * The loop that gives the whale's calf its turns, as Kotako's heartbeat
 * gives Kotako its own. It is the plain part of it: what is kept of the
 * calf between turns, when a turn is due, and what a turn does to it. The
 * Durable Object does the asking and the saving.
 */

/** What is kept of the calf. */
export interface CalfState {
  calf: Calf;
  /** What was on its mind on its latest turn, while that still holds. */
  thought: string | null;
  /** What it sang on that turn, if anything. */
  said: Said | null;
  /** What has happened since its last turn, as it will be told it. */
  inbox: string[];
  /** How the last thing it asked for went, for its next turn. */
  last: string | null;
  /** When it is next given a turn, if it is free by then. */
  nextTurnAt: number;
  /** When it last had one. */
  turnedAt: number;
  /** How many it has had, ever. */
  turns: number;
  /** Whether Kotako has written to it since, which gets it a turn at once. */
  urgent: boolean;
}

/** How much news is kept for its next turn. Older news than that is let go. */
export const CALF_NEWS_KEPT = 12;

/** How long after it finishes something the calf is given its next turn. */
export const CALF_PAUSE_MS = 20 * SECOND;

/** How long a calf with nothing on is left before it is asked again. */
export const CALF_IDLE_MS = 4 * MINUTE;

/** The least there is between two turns, however much Kotako writes. */
export const CALF_URGENT_GAP_MS = 20 * SECOND;

export const createCalfState = (at: number): CalfState => ({
  calf: createCalf(at),
  inbox: [],
  last: null,
  nextTurnAt: at,
  said: null,
  thought: null,
  turnedAt: 0,
  turns: 0,
  urgent: false,
});

const ITS = / its /gu;

/** Something that happened to the calf, as the calf itself is told it. */
export const toldToCalf = (text: string): string =>
  text.replace(`${CALF_NAME} `, "You ").replaceAll(ITS, " your ");

const withNews = (
  inbox: readonly string[],
  news: readonly string[]
): string[] => [...inbox, ...news].slice(-CALF_NEWS_KEPT);

/** The calf a moment later, and what happened to it on the way. */
export interface Tended {
  state: CalfState;
  events: CalfEvent[];
}

/**
 * Brings the calf up to a moment. What happened on the way is kept as news
 * for its next turn, and what was on its mind goes when it falls asleep.
 */
export const tendCalf = (state: CalfState, at: number): Tended => {
  const { calf, events } = advanceCalf(state.calf, at);
  const asleep = calf.doing.kind === "sleeping";

  return {
    events,
    state: {
      ...state,
      calf,
      inbox: withNews(
        state.inbox,
        events.map((event) => toldToCalf(event.text))
      ),
      said: asleep ? null : state.said,
      thought: asleep ? null : state.thought,
    },
  };
};

/**
 * Whether the calf is to be given a turn. It has none in its sleep. A line
 * from Kotako gets it one at once, in the middle of whatever it is doing.
 * Otherwise it has one when it is free and its time has come.
 */
export const calfTurnDue = (state: CalfState, at: number): boolean => {
  const { doing } = state.calf;

  if (doing.kind === "sleeping") {
    return false;
  }

  return state.urgent
    ? at - state.turnedAt >= CALF_URGENT_GAP_MS
    : !isCalfBusy(doing) && at >= state.nextTurnAt;
};

/** A line of Kotako's reaching the calf, and what is written down of it. */
export const hearKotako = (
  state: CalfState,
  line: string,
  at: number
): Tended => ({
  events: [
    {
      at,
      kind: "heard",
      line,
      text: `Kotako wrote in ink for ${CALF_NAME}: “${line}”`,
    },
  ],
  state: {
    ...state,
    calf: heardFromKotako(state.calf),
    inbox: withNews(state.inbox, [`Tako wrote in ink for you: “${line}”`]),
    urgent: true,
  },
});

/**
 * The calf as a turn of its begins: the news it is about to be told is
 * taken off, and it is not asked again for a while even if this turn comes
 * to nothing.
 */
export const takeCalfNews = (state: CalfState, at: number): CalfState => ({
  ...state,
  inbox: [],
  nextTurnAt: at + CALF_IDLE_MS,
  turnedAt: at,
  urgent: false,
});

/** What the calf's mind made of a turn, once its words have been checked. */
export interface CalfMade {
  thought: string | null;
  action: CalfAction | null;
  /** Why there is no action, where what was asked for could not be done. */
  problem: string | null;
}

/** What a turn came to. */
export interface CalfTurned extends Tended {
  /** What it asked for, in a few words, if it asked for anything. */
  label: string | null;
  /** Whether it was done. Null if nothing was asked for. */
  accepted: boolean | null;
  /** The line it sang, if it sang one. */
  sung: string | null;
}

/**
 * Has the calf do what its mind chose, as of a moment it has already been
 * brought up to, and sets when it is next asked: a little after what it
 * began is over, or in a few minutes if it began nothing.
 */
export const applyCalfTurn = (
  state: CalfState,
  made: CalfMade,
  at: number
): CalfTurned => {
  const acted =
    made.action === null ? null : calfAct(state.calf, made.action, at);

  const label = made.action === null ? null : labelCalfAction(made.action);
  const calf = acted?.calf ?? state.calf;
  const result = acted?.result ?? null;
  const sung = result?.ok === true ? (result.sung ?? null) : null;

  const went =
    result?.ok === true
      ? `${label}: ${result.summary}`
      : `${label} could not be done: ${result?.reason}`;

  return {
    accepted: result?.ok ?? null,
    events: acted?.events ?? [],
    label,
    state: {
      ...state,
      calf,
      last: result === null ? made.problem : went,
      nextTurnAt:
        calf.doing.endsAt === null
          ? at + CALF_IDLE_MS
          : calf.doing.endsAt + CALF_PAUSE_MS,
      said: sung === null ? null : { at, text: sung },
      thought: made.thought,
      turnedAt: at,
      turns: state.turns + 1,
    },
    sung,
  };
};

/** A need above this is one the stand-in leaves alone. */
const CONTENT = 0.6;

/** How long the stand-in waits about when there is nothing it wants. */
const STAND_IN_WAIT_MINUTES = 5;

/** What the stand-in does about each need, in the order it tries them. */
const STAND_IN_USES: Readonly<Record<NeedId, readonly CalfUse[]>> = {
  belly: ["nurse"],
  comfort: ["play"],
  company: [],
  curiosity: ["peer", "dive"],
  rest: ["nap"],
};

/** What the stand-in does about one need, or null if it can do nothing. */
const standInFor = (
  calf: Calf,
  need: NeedId,
  at: number
): CalfAction | null => {
  const { water } = calf.doing;

  // Its mother's side is all that mends being lonely.
  if (need === "company") {
    return water === "mother" ? null : { type: "swim_to", water: "mother" };
  }

  const use = STAND_IN_USES[need].find((kind) => canCalfUse(calf, kind, at));

  if (use === undefined) {
    return null;
  }

  return water === CALF_USE[use].water
    ? { type: use }
    : { type: "swim_to", water: CALF_USE[use].water };
};

/**
 * What the calf does with no mind to ask: it sees to whichever need is
 * lowest, swimming to where that is done first, and otherwise waits about.
 * It is scripted and costs nothing, as Kotako's own stand-in is, and it
 * has nothing to think and nothing to sing.
 */
export const standInCalfAction = (calf: Calf, at: number): CalfAction => {
  if (isCalfBusy(calf.doing)) {
    return { type: "carry_on" };
  }

  const wanting = NEED_IDS.filter((id) => calf.needs[id] < CONTENT).toSorted(
    (one, other) => calf.needs[one] - calf.needs[other]
  );

  for (const need of wanting) {
    const action = standInFor(calf, need, at);

    if (action !== null) {
      return action;
    }
  }

  return { minutes: STAND_IN_WAIT_MINUTES, type: "wait" };
};
