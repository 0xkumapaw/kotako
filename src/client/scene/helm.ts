import {
  FISH_SPEED,
  HIGHEST,
  fishAt,
  highAt,
  onMap,
  risingTo,
} from "../../world/fish.ts";
import type { FishAsk, Rise, VisitorFish } from "../../world/fish.ts";
import type { Point } from "../../world/map.ts";
import { clamp, turnBetween } from "./maths.ts";

/**
 * Steering the viewer's own fish, by the keys, or by a stick and two keys
 * under the thumbs: over the map, and up and down in the water.
 *
 * The reef is asked for a turn a few times a second at most, and hears of it
 * a moment late, so the viewer's own fish is not drawn from what the reef
 * says while it is steered: it answers the hand at once, here, and the reef
 * is told which way it is headed. It swims as fast here as there, so the two
 * stay together, and once the hand lets go both come to rest at one spot.
 */

/** Which way the hand is pushing: `x` to the right, `y` ahead, 1 at the most. */
export interface Push {
  x: number;
  y: number;
}

/** Whether the hand has the fish rise, sink, or stay as high as it is. */
export type Climb = -1 | 0 | 1;

/** How hard a push has to be to count as one. */
const LEAST_PUSH = 0.18;

/** How quickly a fish comes round, as an angle a second, seen from behind and from within. */
const TURNS = 3;
const TURNS_WITHIN = 1.7;

/** How far ahead a fish that is being steered is sent, in map units. */
const AHEAD = 70;

/** How far behind it its way is drawn from, so that which way it goes shows. */
const BEHIND = FISH_SPEED / 4;

/** How often the reef may be told of a turn, in seconds, and of how big a one. */
const TELLS_EVERY = 0.22;
const TELLS_FROM = 0.06;

/** How long a fish goes on one way before the reef is told of it again, in seconds. */
const TELLS_AGAIN = 2.5;

/** How near to where it was let go the reef's own fish has to be, in map units. */
const TOGETHER = 0.6;

/** How near to that height it has to be, in metres. */
const TOGETHER_HIGH = 0.15;

/** How long the reef is given to bring it there, in seconds. */
const GIVES_UP = 3;

/** What there is to steer by, in one frame. */
export interface Steering {
  /** The viewer's fish as the reef last said it was. */
  fish: VisitorFish;
  /** The world time now, and where Kotako is. */
  now: number;
  kotako: Point;
  /** The way the fish faces, and the way the camera looks, as angles on the map. */
  heading: number;
  looks: number;
  /** Whether the camera is in the fish's own eyes. */
  within: boolean;
  /** The frame's own time and how long since the last, in seconds. */
  seconds: number;
  elapsed: number;
}

export interface Helm {
  /** Says which way the hand is pushing now. */
  push: (push: Push) => void;
  /** Says whether the hand has the fish rise or sink now. */
  climb: (climb: Climb) => void;
  /** Lets go of the fish, to have it do as the reef says. */
  release: () => void;
  /** Whether the hand is pushing. */
  steering: () => boolean;
  /** The viewer's fish as it is to be drawn this frame. */
  frame: (steering: Steering) => VisitorFish;
}

/** A fish at rest at a point, whatever else it is doing. */
const restingAt = (
  fish: VisitorFish,
  at: Point,
  now: number,
  rise: Rise
): VisitorFish => ({
  ...fish,
  follows: false,
  from: at,
  rise,
  setOff: now,
  to: at,
});

/** A fish on its way through a point, headed so, and rising or sinking as it is. */
const headed = (
  fish: VisitorFish,
  here: Point,
  heading: number,
  now: number
): VisitorFish => {
  const to = onMap({
    x: here.x + Math.cos(heading) * AHEAD,
    y: here.y + Math.sin(heading) * AHEAD,
  });

  const length = Math.hypot(to.x - here.x, to.y - here.y);

  // At a corner of the map there is nowhere further that way to go.
  if (length < 1) {
    return restingAt(fish, here, now, fish.rise);
  }

  return {
    ...fish,
    follows: false,
    from: {
      x: here.x - ((to.x - here.x) / length) * BEHIND,
      y: here.y - ((to.y - here.y) / length) * BEHIND,
    },
    setOff: now - (BEHIND / FISH_SPEED) * 1000,
    to,
  };
};

/** Whether a push is hard enough to swim by. */
const isPush = (push: Push): boolean =>
  Math.hypot(push.x, push.y) >= LEAST_PUSH;

/** How high the hand would have the fish, or null for as high as it is. */
const highFor = (climb: Climb): number | null => {
  if (climb === 0) {
    return null;
  }

  return climb > 0 ? HIGHEST : 0;
};

/** What the reef was last told: when, and what the hand was doing. */
interface Told {
  at: number;
  climb: Climb;
  heading: number;
  swims: boolean;
}

/** Makes a helm, given the way to ask things of the viewer's fish. */
export const createHelm = (ask: (ask: FishAsk) => void): Helm => {
  let pushed: Push = { x: 0, y: 0 };
  // The fish as it is drawn here, while that is not as the reef says it is.
  let track: VisitorFish | null = null;
  let heading: number | null = null;
  let climbing: Climb = 0;

  let told: Told = {
    at: Number.NEGATIVE_INFINITY,
    climb: 0,
    heading: 0,
    swims: false,
  };

  let letGo: { at: Point; high: number; seconds: number } | null = null;

  const release = (): void => {
    track = null;
    heading = null;
    letGo = null;
  };

  const isHeld = (): boolean => isPush(pushed) || climbing !== 0;

  /** The fish once the hand has let go: at rest, until the reef's is there too. */
  const settle = (
    drawn: VisitorFish,
    { fish, kotako, now, seconds }: Steering
  ): VisitorFish => {
    if (letGo === null) {
      const at = fishAt(drawn, now, kotako);
      const rise = risingTo(drawn, now, kotako, null);
      letGo = { at, high: rise.to, seconds };
      heading = null;
      track = restingAt(fish, at, now, rise);
      ask({ do: "steer", high: rise.to, to: at });

      return track;
    }

    const theirs = fishAt(fish, now, kotako);
    const off = Math.hypot(theirs.x - letGo.at.x, theirs.y - letGo.at.y);

    const over = Math.abs(highAt(fish, now, kotako) - letGo.high);
    const together = off <= TOGETHER && over <= TOGETHER_HIGH;

    if (together || seconds - letGo.seconds > GIVES_UP) {
      release();

      return fish;
    }

    return { ...drawn, gesture: fish.gesture };
  };

  const steer = (steering: Steering, push: Push): VisitorFish => {
    const { elapsed, fish, kotako, looks, now, seconds, within } = steering;
    const was = track ?? fish;
    const here = fishAt(was, now, kotako);
    const facing = heading ?? steering.heading;
    const swims = isPush(push);

    // Rising goes on as it was until the hand says otherwise.
    const goesOn = track !== null && letGo === null && told.climb === climbing;

    const rise = goesOn
      ? was.rise
      : risingTo(was, now, kotako, highFor(climbing));

    // Ahead is the way the camera looks, and from within, the way it faces.
    const wanted =
      (within ? facing : looks) + Math.atan2(push.x, within ? 0.6 : push.y);

    // From within, how far over the stick is says how quickly it comes round.
    const rate = within ? TURNS_WITHIN * Math.abs(push.x) : TURNS;
    const most = swims ? rate * elapsed : 0;
    const turned = facing + clamp(turnBetween(facing, wanted), -most, most);

    const drawn = swims
      ? headed({ ...fish, rise }, here, turned, now)
      : restingAt(fish, here, now, rise);

    const since = seconds - told.at;

    const changed = told.climb !== climbing || told.swims !== swims;

    const due =
      changed ||
      (Math.abs(turnBetween(told.heading, turned)) >= TELLS_FROM &&
        since >= TELLS_EVERY) ||
      since >= TELLS_AGAIN;

    if (track === null || letGo !== null || due) {
      told = { at: seconds, climb: climbing, heading: turned, swims };
      ask({ do: "steer", high: rise.to, to: drawn.to });
    }

    letGo = null;
    heading = turned;
    track = drawn;

    return drawn;
  };

  return {
    climb: (climb) => {
      climbing = climb;
    },
    frame: (steering) => {
      // A fish that went and came back is another fish, and begins afresh.
      if (track !== null && track.id !== steering.fish.id) {
        release();
      }

      // From within, there is no swimming backwards.
      const push =
        steering.within && pushed.y < 0 ? { x: pushed.x, y: 0 } : pushed;

      if (isPush(push) || climbing !== 0) {
        return steer(steering, push);
      }

      return track === null ? steering.fish : settle(track, steering);
    },
    push: (push) => {
      pushed = push;
    },
    release,
    steering: isHeld,
  };
};
