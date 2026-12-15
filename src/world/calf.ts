import { DAY_MS, HOUR, MINUTE, SECOND, describeSpan } from "./clock.ts";
import { REFUSAL_HIT, SUCCESS_LIFT, clampMoodBump } from "./creature.ts";
import type { PlaceId } from "./map.ts";
import type { NeedId, Needs } from "./needs.ts";
import { NEED_IDS, driftNeeds } from "./needs.ts";

/**
 * The whale's calf. A whale goes round over the reef with her calf, and the
 * calf has a life of its own: it keeps to her side, comes down to the edge
 * of the Drop-off, goes up to the top of the water and out over the deep,
 * as it likes. It has needs as Kotako has, and a mind of its own chooses
 * what it does, a thing at a time.
 *
 * Like Kotako, nothing here ticks. A calf is a snapshot that says what was
 * true at `at`, and `advanceCalf` works out what is true at any later
 * moment, so the server and every viewer agree on it.
 */

/** What the calf is called. */
export const CALF_NAME = "Umi";

/** The one place of Kotako's that the calf comes down beside. */
export const CALF_PLACE: PlaceId = "dropoff";

/** The waters the calf can be in. */
export const WATER_IDS = ["mother", "edge", "surface", "deep"] as const;

export type WaterId = (typeof WATER_IDS)[number];

export interface Water {
  id: WaterId;
  /** As it reads after "at" or "to". */
  name: string;
  /** What it is, as the calf is told. */
  blurb: string;
}

export const WATERS: Readonly<Record<WaterId, Water>> = {
  deep: {
    blurb:
      "Out past the edge, where the blue goes dark and there is no floor to see.",
    id: "deep",
    name: "the deep",
  },
  edge: {
    blurb:
      "Down where the reef falls away, just off the top of it. The small octopus can see you from here, and you can see it.",
    id: "edge",
    name: "the edge of the reef",
  },
  mother: {
    blurb:
      "High over the reef, where your mother goes round and round. There is milk here, and somewhere safe to sleep.",
    id: "mother",
    name: "its mother's side",
  },
  surface: {
    blurb: "Up at the top of the water, where the light and the air are.",
    id: "surface",
    name: "the top of the water",
  },
};

/** The one or two things each water is for. */
export const CALF_USES = ["nurse", "nap", "play", "peer", "dive"] as const;

export type CalfUse = (typeof CALF_USES)[number];

export type CalfKind = "idle" | "swimming" | "waiting" | "sleeping" | CalfUse;

/** What the calf is doing, from when until when. */
export interface CalfDoing {
  kind: CalfKind;
  /** The water it is in. For a swim, the one it set out from. */
  water: WaterId;
  /** For a swim: the water it ends in. */
  to?: WaterId;
  startedAt: number;
  /** When it is over. Null for idling, which lasts until something starts. */
  endsAt: number | null;
  /** Whether finishing it will lift the calf's mood. */
  rewarding?: boolean;
}

/** The calf at one moment. */
export interface Calf {
  /** The moment this snapshot is exact for. */
  at: number;
  doing: CalfDoing;
  needs: Needs;
  /** A short-lived push on mood, as Kotako has. */
  moodBump: number;
  /** When each thing with a rest after it may next be done, by key. */
  cooldowns: Record<string, number>;
  /** Keys of the last few things it did, newest last, to spot repetition. */
  recent: string[];
}

/**
 * Something that happened to the calf, written for people watching. One
 * that is a line carries the line itself as well: what the calf sang, or
 * what Kotako wrote for it, which the calf's diary has as heard.
 */
export interface CalfEvent {
  at: number;
  kind: "arrived" | "finished" | "heard" | "said" | "slept" | "woke";
  text: string;
  line?: string;
}

const MINUTES = 60;

interface UseOf {
  water: WaterId;
  seconds: number;
  /** The need it is mainly for. */
  serves: NeedId;
  /** How much each need gains over the whole of it. */
  gains: Partial<Needs>;
  /** How long before it can be done again. */
  cooldownSeconds: number;
}

export const CALF_USE: Readonly<Record<CalfUse, UseOf>> = {
  dive: {
    cooldownSeconds: 60 * MINUTES,
    gains: { curiosity: 0.5 },
    seconds: 8 * MINUTES,
    serves: "curiosity",
    water: "deep",
  },
  nap: {
    cooldownSeconds: 60 * MINUTES,
    gains: { comfort: 0.1, rest: 0.4 },
    seconds: 20 * MINUTES,
    serves: "rest",
    water: "mother",
  },
  nurse: {
    cooldownSeconds: 45 * MINUTES,
    gains: { belly: 0.6, comfort: 0.15 },
    seconds: 8 * MINUTES,
    serves: "belly",
    water: "mother",
  },
  peer: {
    cooldownSeconds: 20 * MINUTES,
    gains: { company: 0.2, curiosity: 0.3 },
    seconds: 6 * MINUTES,
    serves: "curiosity",
    water: "edge",
  },
  play: {
    cooldownSeconds: 30 * MINUTES,
    gains: { comfort: 0.4, curiosity: 0.1 },
    seconds: 5 * MINUTES,
    serves: "comfort",
    water: "surface",
  },
};

/** The uses a water offers, in the order they are told. */
export const usesAt = (water: WaterId): CalfUse[] =>
  CALF_USES.filter((use) => CALF_USE[use].water === water);

/**
 * How many hours each of the calf's needs takes to run from content to
 * desperate. A calf is hungry sooner than an octopus and bored sooner, and
 * it misses its mother quickly once it is away from her.
 */
export const CALF_HOURS_TO_EMPTY: Readonly<Needs> = {
  belly: 4,
  comfort: 6,
  company: 4,
  curiosity: 3,
  rest: 9,
};

const SECONDS_PER_HOUR = 3600;

const perSecond = (hours: number): number => 1 / (hours * SECONDS_PER_HOUR);

/** How long its mother's company takes to fill the need for it. */
const MOTHER_FILLS_HOURS = 1.5;

/** At its mother's side, comfort runs down this much slower. */
const MOTHER_COMFORT = 0.3;

/** Swimming from one water to another is tiring. */
const SWIM_REST_FACTOR = 1.5;

/** What an hour's sleep does: most of its rest back, and some comfort. */
const SLEEPING_RATES: Readonly<Needs> = {
  belly: -perSecond(CALF_HOURS_TO_EMPTY.belly) * 0.2,
  comfort: perSecond(3),
  company: 0,
  curiosity: 0,
  rest: perSecond(1.5),
};

const WATER_NAMES = new Set<string>(WATER_IDS);

export const isWaterId = (id: string): id is WaterId => WATER_NAMES.has(id);

const USE_NAMES = new Set<string>(CALF_USES);

export const isCalfUse = (kind: string): kind is CalfUse => USE_NAMES.has(kind);

/** Whether the calf is with its mother, and not on its way off from her. */
const isWithMother = (doing: CalfDoing): boolean =>
  doing.water === "mother" && doing.kind !== "swimming";

/** How fast each need is changing, per second, given what the calf is doing. */
export const calfRates = (doing: CalfDoing): Needs => {
  if (doing.kind === "sleeping") {
    return { ...SLEEPING_RATES };
  }

  const rates = { ...CALF_HOURS_TO_EMPTY };

  for (const id of NEED_IDS) {
    rates[id] = -perSecond(CALF_HOURS_TO_EMPTY[id]);
  }

  if (isWithMother(doing)) {
    rates.company = perSecond(MOTHER_FILLS_HOURS);
    rates.comfort *= MOTHER_COMFORT;
  }

  if (doing.kind === "swimming") {
    rates.rest *= SWIM_REST_FACTOR;
  }

  if (isCalfUse(doing.kind)) {
    const use = CALF_USE[doing.kind];

    for (const id of NEED_IDS) {
      const gain = use.gains[id];

      if (gain !== undefined) {
        rates[id] = gain / use.seconds;
      }
    }
  }

  return rates;
};

/** How long the swim between each two waters takes, in seconds. */
const SWIMS: readonly (readonly [WaterId, WaterId, number])[] = [
  ["mother", "edge", 80],
  ["mother", "surface", 60],
  ["mother", "deep", 110],
  ["edge", "surface", 100],
  ["edge", "deep", 60],
  ["surface", "deep", 140],
];

const SWIM_SECONDS = new Map<string, number>(
  SWIMS.flatMap(([one, other, seconds]) => [
    [`${one}>${other}`, seconds],
    [`${other}>${one}`, seconds],
  ])
);

/** How long the calf takes to swim from one water to another, in seconds. */
export const swimSeconds = (from: WaterId, to: WaterId): number =>
  SWIM_SECONDS.get(`${from}>${to}`) ?? 0;

/** How many times a day the calf sleeps, and for how long each time. */
export const CALF_SLEEPS_A_DAY = 4;
export const CALF_SLEEP_MS = HOUR;

/** From one of its sleeps to the next. */
const SLEEP_EVERY_MS = DAY_MS / CALF_SLEEPS_A_DAY;

/**
 * When in each six hours it sleeps: from two o'clock, eight, two and eight,
 * by the reef's clock. Kotako's own sleeps are the half hours before six
 * and twelve, so one of the two is always up.
 */
const SLEEP_OFFSET_MS = 2 * HOUR;

/** A sleep of the calf's. */
export interface CalfSleep {
  from: number;
  until: number;
}

/** The first of the calf's sleeps that is not yet over at a moment. */
export const nextCalfSleep = (at: number): CalfSleep => {
  const since = at - SLEEP_OFFSET_MS;
  const began = Math.floor(since / SLEEP_EVERY_MS) * SLEEP_EVERY_MS;
  const from = began + SLEEP_OFFSET_MS;

  return at < from + CALF_SLEEP_MS
    ? { from, until: from + CALF_SLEEP_MS }
    : {
        from: from + SLEEP_EVERY_MS,
        until: from + SLEEP_EVERY_MS + CALF_SLEEP_MS,
      };
};

/** The sleep the calf should be in at a moment, or null between sleeps. */
export const calfSleepAt = (at: number): CalfSleep | null => {
  const sleep = nextCalfSleep(at);

  return at >= sleep.from ? sleep : null;
};

/** How content the calf starts out on each need. */
const STARTING_NEED = 0.8;

/** A calf at its mother's side, with nothing yet done. */
export const createCalf = (at: number): Calf => ({
  at,
  cooldowns: {},
  doing: { endsAt: null, kind: "idle", startedAt: at, water: "mother" },
  moodBump: 0,
  needs: {
    belly: STARTING_NEED,
    comfort: STARTING_NEED,
    company: STARTING_NEED,
    curiosity: STARTING_NEED,
    rest: STARTING_NEED,
  },
  recent: [],
});

/** Where a thing the calf did leaves it. */
const waterAfter = (doing: CalfDoing): WaterId => doing.to ?? doing.water;

/** What the calf is doing with nothing on, in each water it can be in. */
const IDLING: Readonly<Record<WaterId, string>> = {
  deep: "Drifting out in the deep",
  edge: "Hanging about at the edge of the reef",
  mother: "Swimming at its mother's side",
  surface: "Bobbing at the top of the water",
};

const DOING: Readonly<Record<Exclude<CalfKind, "idle" | "swimming">, string>> =
  {
    dive: "Diving down into the deep",
    nap: "Napping at its mother's side",
    nurse: "Having milk at its mother's side",
    peer: "Peering at the reef from the edge",
    play: "Playing at the top of the water",
    sleeping: "Asleep at its mother's side",
    waiting: "Waiting about",
  };

/** What the calf is doing, in a few words, for anyone watching. */
export const describeCalfDoing = (doing: CalfDoing): string => {
  if (doing.kind === "idle") {
    return IDLING[doing.water];
  }

  if (doing.kind === "swimming") {
    return doing.to === "mother"
      ? "Swimming back to its mother"
      : `Swimming to ${WATERS[waterAfter(doing)].name}`;
  }

  return DOING[doing.kind];
};

const DID: Readonly<Record<CalfUse | "sleeping", string>> = {
  dive: `${CALF_NAME} came back up out of the deep.`,
  nap: `${CALF_NAME} woke from a nap at its mother's side.`,
  nurse: `${CALF_NAME} had its fill of milk.`,
  peer: `${CALF_NAME} had a long look at the reef from the edge.`,
  play: `${CALF_NAME} played at the top of the water.`,
  sleeping: `${CALF_NAME} woke at its mother's side.`,
};

/** What is written down when a thing the calf was doing is over. */
const doneEvent = (doing: CalfDoing, at: number): CalfEvent | null => {
  if (doing.kind === "swimming") {
    const arrived =
      doing.to === "mother"
        ? `${CALF_NAME} got back to its mother's side.`
        : `${CALF_NAME} reached ${WATERS[waterAfter(doing)].name}.`;

    return { at, kind: "arrived", text: arrived };
  }

  if (doing.kind === "sleeping") {
    return { at, kind: "woke", text: DID.sleeping };
  }

  return isCalfUse(doing.kind)
    ? { at, kind: "finished", text: DID[doing.kind] }
    : null;
};

/** Too little of a sleep left to be worth lying down for. */
const SLEEP_WORTH_MS = MINUTE;

/**
 * What the world has the calf do when it is time to sleep and it is doing
 * nothing in particular: swim back to its mother, and sleep at her side
 * until the hour is up. Null when there is nothing for the world to do.
 */
const bedtime = (
  doing: CalfDoing,
  at: number
): { doing: CalfDoing; event: CalfEvent | null } | null => {
  const sleep = calfSleepAt(at);
  const free = doing.kind === "idle" || doing.kind === "waiting";

  if (sleep === null || !free || sleep.until - at < SLEEP_WORTH_MS) {
    return null;
  }

  if (doing.water !== "mother") {
    return {
      doing: {
        endsAt: at + swimSeconds(doing.water, "mother") * SECOND,
        kind: "swimming",
        startedAt: at,
        to: "mother",
        water: doing.water,
      },
      event: null,
    };
  }

  return {
    doing: {
      endsAt: sleep.until,
      kind: "sleeping",
      startedAt: at,
      water: "mother",
    },
    event: {
      at,
      kind: "slept",
      text: `${CALF_NAME} fell asleep at its mother's side.`,
    },
  };
};

/** How much of the mood bump fades each second, as Kotako's does. */
const MOOD_BUMP_FADE = 0.00025;

const fadeMoodBump = (bump: number, ms: number): number => {
  const fade = (MOOD_BUMP_FADE * ms) / SECOND;

  return bump > 0 ? Math.max(0, bump - fade) : Math.min(0, bump + fade);
};

/** The calf a moment later, and what happened in getting there. */
export interface AdvancedCalf {
  calf: Calf;
  events: CalfEvent[];
}

/**
 * The calf as it is at a later moment: needs drifted, mood faded, anything
 * that ended along the way replaced by idling where it ended, and put to
 * bed at its mother's side when it is time.
 */
export const advanceCalf = (calf: Calf, to: number): AdvancedCalf => {
  let { at, doing, needs, moodBump } = calf;
  const events: CalfEvent[] = [];

  for (;;) {
    const ends = doing.endsAt ?? Infinity;

    if (at >= ends) {
      const done = doneEvent(doing, at);

      if (done !== null) {
        events.push(done);
      }

      if (doing.rewarding) {
        moodBump = clampMoodBump(moodBump + SUCCESS_LIFT);
      }

      doing = {
        endsAt: null,
        kind: "idle",
        startedAt: at,
        water: waterAfter(doing),
      };
      continue;
    }

    const bed = bedtime(doing, at);

    if (bed !== null) {
      ({ doing } = bed);

      if (bed.event !== null) {
        events.push(bed.event);
      }

      continue;
    }

    if (at >= to) {
      break;
    }

    // It is stopped as its next sleep begins, to be put to bed if it is free.
    const sleep = nextCalfSleep(at).from;
    const bedAt = sleep > at ? sleep : sleep + SLEEP_EVERY_MS;
    const until = Math.min(to, ends, bedAt);
    needs = driftNeeds(needs, calfRates(doing), until - at);
    moodBump = fadeMoodBump(moodBump, until - at);
    at = until;
  }

  return { calf: { ...calf, at, doing, moodBump, needs }, events };
};

/** One thing the calf's mind can ask for. */
export type CalfAction =
  | { type: "swim_to"; water: WaterId }
  | { type: CalfUse }
  | { type: "sing"; text: string }
  | { type: "wait"; minutes: number }
  | { type: "carry_on" };

/** How it went. A line the calf sang is given back, for whoever is to hear it. */
export type CalfResult =
  | { ok: true; summary: string; sung?: string }
  | { ok: false; reason: string };

export interface CalfActed {
  calf: Calf;
  result: CalfResult;
  events: CalfEvent[];
}

/** The longest line the calf can sing, which is the longest Kotako can write. */
export const SONG_MAX_LENGTH = 140;

/** How long the calf has to catch its breath between two lines. */
export const SONG_COOLDOWN_SECONDS = 2 * MINUTES;

/** The longest it can wait about for, in minutes. */
export const CALF_WAIT_MAX_MINUTES = 10;

const SONG_KEY = "sing";

/** How many of its last things are looked at for going round in circles. */
const RECENT_KEPT = 6;
const REPEATS_ALLOWED = 3;

/** Below this, doing something about a need feels good. */
const REWARD_BELOW = 0.5;

const refuse = (calf: Calf, reason: string): CalfActed => ({
  calf: { ...calf, moodBump: clampMoodBump(calf.moodBump - REFUSAL_HIT) },
  events: [],
  result: { ok: false, reason },
});

/** The calf with something begun, and the key of it kept. */
const begin = (
  calf: Calf,
  doing: CalfDoing,
  key: string,
  restUntil: number | null
): Calf => ({
  ...calf,
  cooldowns:
    restUntil === null
      ? calf.cooldowns
      : { ...calf.cooldowns, [key]: restUntil },
  doing,
  recent: [...calf.recent, key].slice(-RECENT_KEPT),
});

/** A few words for what the calf's mind asked for, for the log. */
export const labelCalfAction = (action: CalfAction): string => {
  if (action.type === "swim_to") {
    return `swim_to ${action.water}`;
  }

  if (action.type === "wait") {
    return `wait ${action.minutes}`;
  }

  return action.type;
};

const startSwim = (calf: Calf, to: WaterId, at: number): CalfActed => {
  const from = calf.doing.water;

  if (from === to) {
    return refuse(calf, "You are there already.");
  }

  const doing: CalfDoing = {
    endsAt: at + swimSeconds(from, to) * SECOND,
    kind: "swimming",
    startedAt: at,
    to,
    water: from,
  };

  return {
    calf: begin(calf, doing, `swim_to ${to}`, null),
    events: [],
    result: { ok: true, summary: `${describeCalfDoing(doing)}.` },
  };
};

/** A water's name as the calf itself is told it. */
export const yourWater = (water: WaterId): string =>
  WATERS[water].name.replace("its ", "your ");

/** Whether something has been done too often lately to be done again yet. */
const isWornOut = ({ recent }: Calf, kind: CalfUse): boolean =>
  recent.filter((key) => key === kind).length >= REPEATS_ALLOWED;

/**
 * Whether one of the things to do could be begun at a moment, were the calf
 * in the water for it: it is rested from the last time, and has not been
 * done over and over.
 */
export const canCalfUse = (calf: Calf, kind: CalfUse, at: number): boolean =>
  (calf.cooldowns[kind] ?? 0) <= at && !isWornOut(calf, kind);

const startUse = (calf: Calf, kind: CalfUse, at: number): CalfActed => {
  const use = CALF_USE[kind];

  if (calf.doing.water !== use.water) {
    return refuse(
      calf,
      `That is something for ${yourWater(use.water)}. You would have to swim there first.`
    );
  }

  const readyAt = calf.cooldowns[kind] ?? 0;

  if (readyAt > at) {
    return refuse(
      calf,
      `You have only just done that. Give it another ${describeSpan(readyAt - at)}.`
    );
  }

  if (isWornOut(calf, kind)) {
    return refuse(
      calf,
      "You keep doing the same thing. Do something else for a bit."
    );
  }

  const endsAt = at + use.seconds * SECOND;

  const doing: CalfDoing = {
    endsAt,
    kind,
    rewarding: calf.needs[use.serves] < REWARD_BELOW,
    startedAt: at,
    water: use.water,
  };

  return {
    calf: begin(calf, doing, kind, endsAt + use.cooldownSeconds * SECOND),
    events: [],
    result: { ok: true, summary: `${describeCalfDoing(doing)}.` },
  };
};

const sing = (calf: Calf, text: string, at: number): CalfActed => {
  const line = text.trim();

  if (line.length === 0 || line.length > SONG_MAX_LENGTH) {
    return refuse(
      calf,
      line.length === 0
        ? "You opened your mouth and nothing came."
        : `That is too much to sing in one breath. Keep it to ${SONG_MAX_LENGTH} characters or fewer.`
    );
  }

  const readyAt = calf.cooldowns[SONG_KEY] ?? 0;

  if (readyAt > at) {
    return refuse(
      calf,
      `You have only just sung. Catch your breath for another ${describeSpan(readyAt - at)}.`
    );
  }

  return {
    calf: {
      ...calf,
      cooldowns: {
        ...calf.cooldowns,
        [SONG_KEY]: at + SONG_COOLDOWN_SECONDS * SECOND,
      },
    },
    events: [
      {
        at,
        kind: "said",
        line,
        text: `${CALF_NAME} sang: \u201C${line}\u201D`,
      },
    ],
    result: { ok: true, summary: "You sang it.", sung: line },
  };
};

const startWait = (calf: Calf, minutes: number, at: number): CalfActed => {
  const whole = Math.round(minutes);

  if (!(whole >= 1 && whole <= CALF_WAIT_MAX_MINUTES)) {
    return refuse(
      calf,
      `You can wait about for 1 to ${CALF_WAIT_MAX_MINUTES} minutes.`
    );
  }

  const doing: CalfDoing = {
    endsAt: at + whole * MINUTE,
    kind: "waiting",
    startedAt: at,
    water: calf.doing.water,
  };

  return {
    calf: begin(calf, doing, "wait", null),
    events: [],
    result: { ok: true, summary: `${describeCalfDoing(doing)}.` },
  };
};

/** Whether the calf is in the middle of something that has to run its course. */
export const isCalfBusy = ({ kind }: CalfDoing): boolean =>
  kind !== "idle" && kind !== "waiting";

/**
 * Has the calf do one thing, as of a moment it has already been brought up
 * to. In the middle of something it can still sing, or carry on: anything
 * else is refused until that is over.
 */
export const calfAct = (
  calf: Calf,
  action: CalfAction,
  at: number
): CalfActed => {
  if (action.type === "carry_on") {
    return {
      calf,
      events: [],
      result: { ok: true, summary: "You carried on." },
    };
  }

  if (action.type === "sing") {
    return sing(calf, action.text, at);
  }

  if (isCalfBusy(calf.doing)) {
    return refuse(
      calf,
      `You are in the middle of something. It is over in ${describeSpan((calf.doing.endsAt ?? at) - at)}.`
    );
  }

  if (action.type === "swim_to") {
    return startSwim(calf, action.water, at);
  }

  if (action.type === "wait") {
    return startWait(calf, action.minutes, at);
  }

  return startUse(calf, action.type, at);
};

/**
 * How long until a sleeping calf wakes, for people watching, such as "Wakes
 * in 40 minutes". The wait is the watcher's own, which is shorter than the
 * reef's where the reef's clock runs fast. Null if it is not asleep.
 */
export const describeCalfWaking = (
  doing: CalfDoing,
  at: number,
  clockScale = 1
): string | null =>
  doing.kind === "sleeping" && doing.endsAt !== null && doing.endsAt > at
    ? `Wakes in ${describeSpan((doing.endsAt - at) / clockScale)}`
    : null;

/** Whether the calf is down at the edge, where Kotako can write to it. */
export const isCalfDown = ({ doing }: Pick<Calf, "doing">): boolean =>
  doing.water === "edge" && doing.kind !== "swimming";

/** How much hearing from Kotako is worth to the calf's need for company. */
const HEARD_GAIN = 0.12;

/** The calf once Kotako has written to it: a little less alone. */
export const heardFromKotako = (calf: Calf): Calf => ({
  ...calf,
  needs: {
    ...calf.needs,
    company: Math.min(1, calf.needs.company + HEARD_GAIN),
  },
});

/** Where the calf is between two waters, for the picture. */
export interface CalfWhere {
  from: WaterId;
  to: WaterId;
  /** How far along from one to the other, from 0 to 1. */
  along: number;
}

/** Where the calf is at a moment during what it is doing. */
export const calfWhereAt = (
  { doing }: Pick<Calf, "doing">,
  at: number
): CalfWhere => {
  const to = waterAfter(doing);

  if (doing.kind !== "swimming" || doing.endsAt === null) {
    return { along: 1, from: to, to };
  }

  const whole = Math.max(1, doing.endsAt - doing.startedAt);

  return {
    along: Math.min(1, Math.max(0, (at - doing.startedAt) / whole)),
    from: doing.water,
    to,
  };
};
