import type { PlaceId, Point } from "../../world/map.ts";
import { PLACES, PLACE_IDS } from "../../world/map.ts";
import { approach, clamp, mix, smoothstep, turnBetween } from "./maths.ts";

/**
 * Where the camera stands. It keeps close to Kotako and near Kotako's eye
 * level, and at each place it stands where that place looks its best. A
 * visitor can swing it round and pull it back to see the whole island.
 */

const DEGREES = Math.PI / 180;

/**
 * Which side of Kotako the camera likes to stand on at each place, as an
 * angle on the map from Kotako to the camera: 0 is east of Kotako, 90 is
 * south. Each is picked so that what the place is for shows behind Kotako.
 */
const SIDE: Readonly<Record<PlaceId, number>> = {
  shallows: -20 * DEGREES,
  den: 82 * DEGREES,
  pass: 222 * DEGREES,
  dropoff: -125 * DEGREES,
  mooring: 80 * DEGREES,
  clams: 116 * DEGREES,
  wreck: 140 * DEGREES,
  seep: 180 * DEGREES,
};

/**
 * Which side the camera stands on anywhere on the map: each place pulls it
 * towards its own side, the nearer the stronger, so it swings round
 * smoothly as Kotako walks from one place to the next.
 */
const likedSideAt = (point: Point): number => {
  let x = 0;
  let y = 0;

  for (const id of PLACE_IDS) {
    const place = PLACES[id];
    const distance = Math.hypot(point.x - place.x, point.y - place.y);
    const pull = 1 / (distance * distance + 1);
    x += Math.cos(SIDE[id]) * pull;
    y += Math.sin(SIDE[id]) * pull;
  }

  return Math.atan2(y, x);
};

/** How far round from the way Kotako faces the camera stands. */
const BESIDE_STANDING = 106 * DEGREES;
const BESIDE_WALKING = 100 * DEGREES;

/** How far round from the way Kotako faces it stands to look over its shoulder. */
const OVER_THE_SHOULDER = 148 * DEGREES;

/**
 * The side that is so far round from the way Kotako faces. Of the two there
 * are, it is the one nearer to the side the place likes.
 */
const sideRound = (point: Point, heading: number, beside: number): number => {
  const liked = likedSideAt(point);
  const left = heading - beside;
  const right = heading + beside;

  return Math.abs(turnBetween(liked, left)) <
    Math.abs(turnBetween(liked, right))
    ? left
    : right;
};

/**
 * Which side of Kotako the camera stands on: side-on and a little behind, so
 * that Kotako shows in profile and what Kotako is looking at shows beyond. Of
 * the two sides that leaves, it takes the one nearer to the side the place
 * likes.
 */
export const sideAt = (
  point: Point,
  heading: number,
  walking: boolean
): number =>
  sideRound(point, heading, walking ? BESIDE_WALKING : BESIDE_STANDING);

/**
 * Where the camera stands to look past Kotako at something big a little way
 * off that Kotako is turned to, which is the whale's calf: over Kotako's
 * shoulder, so that Kotako is near and what it looks at is beyond it, face
 * on. Side-on, the two would not both fit in the picture.
 */
export const sideOver = (point: Point, heading: number): number =>
  sideRound(point, heading, OVER_THE_SHOULDER);

/** How near and how far the camera can be from Kotako, in metres. */
export const NEAREST = 3.2;
export const FURTHEST = 215;

/** How far from Kotako it stands when nobody has moved it. */
export const USUAL = 6.5;

/** How the camera rides with a visitor's fish: behind it, or in its own eyes. */
export type RideView = "behind" | "eyes";

/** A visitor's fish the camera is riding with. */
export interface Ride {
  view: RideView;
  /** How far back it rides left alone, in metres, which goes by the fish. */
  back: number;
  /** How far ahead of its middle the fish's eyes are, in metres. */
  nose: number;
  /** Whether a hand is steering the fish. */
  steered: boolean;
}

/**
 * How quickly the camera comes round behind a fish as it turns, how quickly
 * it keeps up with it, and how far down it looks on it.
 */
const RIDING_TURN = 3.2;
const RIDING_TURN_STEERED = 2.1;
const RIDING_KEEPS_UP = 12;
const RIDING_TILT = 15 * DEGREES;

/** How far ahead of the fish it looks, as a share of how far back it is. */
const RIDING_LEAD = 0.45;

/** How much further in and out than left alone a visitor may have it ride. */
const RIDING_NEAREST = 0.6;
const RIDING_FURTHEST = 3.5;

/** How long a swing holds while the fish is steered before it drifts back, in seconds. */
const RIDING_HOLD = 1.2;
const RIDING_DRIFT = 2.5;

/** How much wider than usual the lens is behind a fish and in its eyes, in degrees. */
const RIDING_WIDER: Readonly<Record<RideView, number>> = {
  behind: 12,
  eyes: 28,
};

/** The widest the lens goes, in degrees. */
export const WIDEST = 78;

/** How far up and down a visitor can look from a fish's eyes. */
const LOOK_UP = 35 * DEGREES;

/** How far off what is looked at from a fish's eyes is taken to be, in metres. */
const LOOKS_AT = 6;

/** How far over the sand a fish's eyes keep, in metres. */
const EYES_CLEAR = 0.35;

/** How high the camera looks down from, close in and far out. */
export const TILT_NEAR = 6 * DEGREES;
const TILT_FAR = 50 * DEGREES;

/** How far a visitor can tip it either way from there. */
const TILT_DOWN = -4 * DEGREES;
const TILT_UP = 40 * DEGREES;

/** How far above the ground Kotako is looked at, in metres. */
export const EYE_LEVEL = 0.52;

/**
 * How far ahead of Kotako the camera looks, as a share of how far back it
 * is, so that Kotako has room in the picture to look into. And the most that
 * can come to, in metres.
 */
const LEAD = 0.2;
const LONGEST_LEAD = 2.4;

/**
 * How much of the way to something near that Kotako is looking at the camera
 * looks: a little past half, so that the two of them share the picture.
 */
const SHARED = 0.55;

/** Half Kotako's length and a little room between it and the edge. */
const BESIDE_KOTAKO = 1;

/** How far ahead of Kotako the camera looks from so far back, in metres. */
export const leadFrom = (distance: number): number =>
  Math.min(LONGEST_LEAD, distance * LEAD);

/** How far back along the ground the camera is, left alone, in metres. */
export const USUAL_REACH = USUAL * Math.cos(TILT_NEAR);

/** How wide the camera sees up and down, in degrees, in a wide picture. */
const FIELD_WIDE = 32;

/** A picture narrower than this for its height counts as a tall one. */
const WIDE_FROM = 1.2;

/** How wide the camera sees across in a tall picture, where there is room. */
const FIELD_ACROSS = 38;

/** The least and the most it sees up and down in a tall picture. */
const FIELD_TALL = 44;
const FIELD_TALLEST = 62;

/**
 * How wide the camera sees up and down, in degrees, for a picture so many
 * times wider than it is high. A tall picture, such as a phone held upright,
 * is given more, so that there is still some island either side of Kotako.
 */
export const fieldFor = (aspect: number): number => {
  if (aspect >= WIDE_FROM) {
    return FIELD_WIDE;
  }

  const across = Math.tan((FIELD_ACROSS / 2) * DEGREES) / aspect;

  return clamp((2 * Math.atan(across)) / DEGREES, FIELD_TALL, FIELD_TALLEST);
};

/** How far back the camera is before it looks at the island, not at Kotako. */
const WHOLE_ISLAND_FROM = 45;

/** How far above the ground or the sea the camera keeps. */
const CLEARANCE = 0.4;

/**
 * The steepest the camera looks down, a degree short of straight down. From
 * right overhead there is no way round the island for it to be, so a swing
 * turns the picture in jerks.
 */
const STEEPEST = 89 * DEGREES;

/** How far south of the map's middle the far camera looks, in metres. */
const ISLAND_MIDDLE = 14;

/** The side the camera stands on to see the island with north at the top. */
const FROM_SOUTH = 90 * DEGREES;

/** How long a visitor's swing of the camera holds before it drifts back. */
const HOLD_SECONDS = 6;

/**
 * How quickly the camera goes round to where it should be once the short
 * way to the south has changed sides: this much of what is left, a second.
 */
const BACK_ROUND = 0.6;

export interface Framing {
  /** Where the camera is, and what it looks at, in metres. */
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  /** How far the camera is from what it looks at. */
  distance: number;
  /** How much wider than usual the lens is to be, in degrees. */
  wider: number;
  /** Which way round the camera looks, as an angle on the map. */
  looks: number;
}

export interface Subject {
  /** Where Kotako stands, in metres. */
  x: number;
  y: number;
  z: number;
  /** Which side the camera should stand on, from `sideAt`. */
  side: number;
  /** The way Kotako faces, as an angle on the map. Left out, it is ignored. */
  heading?: number;
  /**
   * How far ahead of Kotako what Kotako is looking at is, in metres, where
   * it is something near. The camera looks far enough ahead to take it in.
   */
  ahead?: number;
  /** The whole picture in pixels, and how much the almanac covers. */
  picture?: { width: number; height: number; covered: number };
  /**
   * Whether the camera stays where a visitor swung it and does not drift
   * back by itself, which is the whole picture going round unasked.
   */
  kept?: boolean;
  /**
   * How many times further back than it otherwise would the camera stands,
   * for something a good deal bigger than Kotako, which is the whale's calf.
   */
  back?: number;
  /**
   * The fish the camera is riding with, if it is: close in, and quick to
   * come round behind it, however far back it had been pulled.
   */
  riding?: Ride | null;
}

/** How far round from the way the calf swims the camera stands to see its face. */
const FACE_ON = 38 * DEGREES;

/** How many times further back than from Kotako it stands to take the calf in. */
export const CALF_BACK = 2.1;

/**
 * How far under the top of the reef the calf has to be, in metres, for the
 * camera to have gone all the way round to the far side of it.
 */
const REEF_TOP = 4;

/**
 * Where the camera stands to follow the whale's calf: ahead of it and to
 * one side, looking back, so that its face shows as it comes on. Down off
 * the reef, out over the sand, it goes round to the far side of the calf
 * from the reef, so that what is behind the calf is the reef and not the
 * end of the sea floor. `x`, `y` and `z` are where the calf is, in metres
 * from the middle of the reef.
 */
export const sideFacing = (
  heading: number,
  [x, y, z]: readonly [number, number, number] = [0, REEF_TOP, 0]
): number => {
  const facing = heading + FACE_ON;
  const off = smoothstep((REEF_TOP - y) / REEF_TOP);

  return facing + turnBetween(facing, Math.atan2(z, x)) * off;
};

/** Where the camera stands behind a fish facing so, as `side` wants it. */
export const sideBehind = (heading: number): number => heading + Math.PI;

/**
 * Leave room for what Kotako is looking at only where there is room for
 * Kotako first. The lens is set for the whole picture, even when an open page
 * leaves only a narrow strip of it showing.
 */
const lookAhead = (
  { heading, ahead, picture }: Subject,
  distance: number
): number => {
  if (heading === undefined) {
    return 0;
  }

  const wanted = Math.max(leadFrom(distance), (ahead ?? 0) * SHARED);

  if (!picture || picture.height === 0) {
    return wanted;
  }

  const { width, height, covered } = picture;
  const field = fieldFor(width / height) * DEGREES;
  const half = distance * Math.tan(field / 2) * ((width - covered) / height);

  return clamp(half - BESIDE_KOTAKO, 0, wanted);
};

export interface Rig {
  /** A visitor swings the camera: radians round, and radians up. */
  swing: (round: number, up: number) => void;
  /** A visitor pulls the camera back (above 1) or in (below 1). */
  zoom: (by: number) => void;
  /** Keeps the camera where a visitor swung it, for good. */
  hold: () => void;
  /**
   * Where the camera is now. `heightAt` is how high the ground is at a spot,
   * and `sea` how high the tide has the sea, so the camera never dips under
   * either.
   */
  frame: (
    subject: Subject,
    elapsed: number,
    heightAt: (x: number, z: number) => number,
    sea?: number
  ) => Framing;
}

export const createRig = (initial = USUAL): Rig => {
  let swung = 0;
  let tipped = 0;
  let wanted = initial;
  let idle = HOLD_SECONDS;
  let held = false;

  let side: number | null = null;
  let distance = initial;
  let wider = 0;
  // How many times further back than left alone it rides with a fish.
  let pulled = 1;
  let ridden = false;
  let focus: [number, number, number] | null = null;

  // The shortest way round to the south as it last was, and how far the
  // camera is still off where that way would put it (see `frame`).
  let southward: number | null = null;
  let astray = 0;

  /** Lets what a visitor swung the camera by drift back, once it has been let be. */
  const driftBack = (kept: boolean, hand: boolean, elapsed: number): void => {
    idle += elapsed;

    if (idle > (hand ? RIDING_HOLD : HOLD_SECONDS) && !held && !kept) {
      const drift = approach(hand ? RIDING_DRIFT : 0.7, elapsed);
      swung = mix(swung, 0, drift);
      tipped = mix(tipped, 0, drift);
    }
  };

  /** The camera in a fish's own eyes, looking the way it faces. */
  const within = (
    { heading = 0, x, y, z }: Subject,
    { nose }: Ride,
    heightAt: (x: number, z: number) => number
  ): Framing => {
    const round = heading + swung;
    const up = clamp(-tipped, -LOOK_UP, LOOK_UP);
    const at = [x + Math.cos(heading) * nose, z + Math.sin(heading) * nose];
    const [eyeX = x, eyeZ = z] = at;
    const eyeY = Math.max(y, heightAt(eyeX, eyeZ) + EYES_CLEAR);

    // Behind it again, the camera begins from where the fish now is.
    side = sideBehind(heading);
    focus = [x, y, z];

    return {
      distance: LOOKS_AT,
      looks: round,
      position: [eyeX, eyeY, eyeZ],
      target: [
        eyeX + Math.cos(up) * Math.cos(round) * LOOKS_AT,
        eyeY + Math.sin(up) * LOOKS_AT,
        eyeZ + Math.cos(up) * Math.sin(round) * LOOKS_AT,
      ],
      wider,
    };
  };

  /** The camera behind a fish and a little over it, looking where it is going. */
  const behind = (
    { heading = 0, kept, side: stood, x, y, z }: Subject,
    { back, steered }: Ride,
    elapsed: number,
    heightAt: (x: number, z: number) => number
  ): Framing => {
    const lead = distance * RIDING_LEAD;

    const aim: [number, number, number] = [
      x + Math.cos(heading) * lead,
      y + distance * 0.08,
      z + Math.sin(heading) * lead,
    ];

    const keeps = approach(RIDING_KEEPS_UP, elapsed);
    const last = focus ?? aim;
    focus = [
      mix(last[0], aim[0], keeps),
      mix(last[1], aim[1], keeps),
      mix(last[2], aim[2], keeps),
    ];

    // Steered back towards the camera, the fish is let come: a camera that
    // hurried round behind it would turn the way back round with it.
    const was = side ?? stood;
    const off = turnBetween(was, stood);

    const turns = steered
      ? (RIDING_TURN_STEERED * (1 + Math.cos(off))) / 2
      : RIDING_TURN;

    // For someone who would have less moving, it comes round more gently.
    side = was + off * approach(turns * (kept === true ? 0.6 : 1), elapsed);
    distance = mix(distance, back * pulled, approach(5, elapsed));

    const round = side + swung;
    const tilt = clamp(RIDING_TILT + tipped, TILT_DOWN, STEEPEST);
    // How far back it is from the fish, which is nearer than what it looks at.
    const flat = Math.cos(tilt) * distance;
    const stands = [x + Math.cos(round) * flat, z + Math.sin(round) * flat];
    const [standsX = x, standsZ = z] = stands;

    return {
      distance,
      looks: round + Math.PI,
      position: [
        standsX,
        Math.max(
          y + Math.sin(tilt) * distance,
          heightAt(standsX, standsZ) + CLEARANCE
        ),
        standsZ,
      ],
      target: focus,
      wider,
    };
  };

  return {
    frame: (subject, elapsed, heightAt, sea = 0) => {
      const ride = subject.riding ?? null;
      driftBack(subject.kept === true, ride?.steered === true, elapsed);
      ridden = ride !== null;
      wider = mix(
        wider,
        ride === null ? 0 : RIDING_WIDER[ride.view],
        approach(6, elapsed)
      );

      if (ride !== null) {
        return ride.view === "eyes"
          ? within(subject, ride, heightAt)
          : behind(subject, ride, elapsed, heightAt);
      }

      const far = smoothstep(
        (distance - WHOLE_ISLAND_FROM) / (FURTHEST - WHOLE_ISLAND_FROM)
      );

      const lead = lookAhead(subject, distance);
      const facing = subject.heading ?? 0;

      const aim: [number, number, number] = [
        mix(subject.x + Math.cos(facing) * lead, 0, far),
        mix(subject.y + EYE_LEVEL, 2, far),
        mix(subject.z + Math.sin(facing) * lead, ISLAND_MIDDLE, far),
      ];

      const settle = focus === null ? 1 : approach(5, elapsed);
      focus ??= aim;
      focus = [
        mix(focus[0], aim[0], settle),
        mix(focus[1], aim[1], settle),
        mix(focus[2], aim[2], settle),
      ];

      side =
        side === null
          ? subject.side
          : side + turnBetween(side, subject.side) * approach(1.1, elapsed);
      distance = mix(
        distance,
        Math.min(FURTHEST, wanted * (subject.back ?? 1)),
        approach(subject.back === undefined ? 6 : 2.2, elapsed)
      );

      // Pulled right back, the camera goes round to the south, so that the
      // island is seen the way a map of it would be drawn.
      const share = smoothstep(far * 1.4);
      const shortest = turnBetween(side, FROM_SOUTH);

      // The shortest way round changes sides as the camera's own side passes
      // due north. Part of the way back, that would throw the camera across
      // the island in one frame. So what the change of sides would move it
      // by is kept, and let go little by little: the camera stays where it
      // was and goes round to where it should be the short way.
      const crossed =
        southward === null
          ? 0
          : shortest - southward - turnBetween(southward, shortest);

      southward = shortest;
      astray =
        turnBetween(0, astray - crossed * share) *
        (1 - approach(BACK_ROUND, elapsed));

      const round = side + shortest * share + astray + swung;

      const tilt = clamp(
        mix(TILT_NEAR, TILT_FAR, smoothstep((distance - 5) / 170)) + tipped,
        TILT_DOWN,
        STEEPEST
      );

      const x = focus[0] + Math.cos(tilt) * Math.cos(round) * distance;
      const z = focus[2] + Math.cos(tilt) * Math.sin(round) * distance;

      const y = Math.max(
        focus[1] + Math.sin(tilt) * distance,
        Math.max(heightAt(x, z), sea) + CLEARANCE
      );

      return {
        distance,
        looks: round + Math.PI,
        position: [x, y, z],
        target: focus,
        wider,
      };
    },
    hold: () => {
      held = true;
    },
    swing: (round, up) => {
      // Kept to within half a turn. Once round is where it began, so the
      // drift back never unwinds the turns it was spun: it goes the short way.
      swung = turnBetween(0, swung + round);
      tipped = clamp(tipped + up, TILT_DOWN - TILT_NEAR, TILT_UP);
      idle = 0;
    },
    zoom: (by) => {
      if (ridden) {
        pulled = clamp(pulled * by, RIDING_NEAREST, RIDING_FURTHEST);
      } else {
        wanted = clamp(wanted * by, NEAREST, FURTHEST);
      }

      idle = 0;
    },
  };
};
