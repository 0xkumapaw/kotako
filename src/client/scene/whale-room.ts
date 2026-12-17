import type { Framing } from "./camera.ts";
import type { Vec } from "./kit.ts";
import type { Whale } from "./whale.ts";

/**
 * Keeping out of the whale and her calf. A visitor's fish can swim up to
 * where the two of them are, and neither it nor the camera behind it may be
 * inside one: what comes up against a whale is slid round her, and down
 * under her belly where it would have gone through the middle of her.
 *
 * It changes only what is drawn. Where the whales are comes from the reef's
 * clock, so everyone watching sees a fish slide round them alike.
 */

/** How far a whale's body reaches from its middle, as a share of its length. */
const HALF_LONG = 0.5;
const HALF_WIDE = 0.2;

/** How much more it is down than aside, for what is at the middle of her. */
const UNDER = 2;

/** How much room the camera keeps from her, in metres. */
const CAMERA_ROOM = 0.8;

const clearOfOne = (at: Vec, whale: Whale, room: number): Vec => {
  const level = Math.cos(whale.pitch);

  // The way her nose points, and how far along her the point is.
  const nose: Vec = [
    Math.cos(whale.heading) * level,
    Math.sin(whale.pitch),
    Math.sin(whale.heading) * level,
  ];

  const off: Vec = [
    at[0] - whale.at[0],
    at[1] - whale.at[1],
    at[2] - whale.at[2],
  ];

  const along = off[0] * nose[0] + off[1] * nose[1] + off[2] * nose[2];
  const share = along / (whale.long * HALF_LONG + room);

  if (Math.abs(share) >= 1) {
    return at;
  }

  const reach = (whale.long * HALF_WIDE + room) * Math.sqrt(1 - share * share);

  const aside: Vec = [
    off[0] - along * nose[0],
    off[1] - along * nose[1],
    off[2] - along * nose[2],
  ];

  const deep = 1 - Math.hypot(...aside) / reach;

  if (deep <= 0) {
    return at;
  }

  // At her skin it goes straight out, and further in more and more down.
  const way: Vec = [
    aside[0] / reach,
    aside[1] / reach - UNDER * deep,
    aside[2] / reach,
  ];

  const long = Math.hypot(...way) || 1;

  return [
    whale.at[0] + along * nose[0] + (way[0] / long) * reach,
    whale.at[1] + along * nose[1] + (way[1] / long) * reach,
    whale.at[2] + along * nose[2] + (way[2] / long) * reach,
  ];
};

/** A point moved out of any whale it is in, with so much room left, in metres. */
export const clearOf = (
  at: Vec,
  whales: readonly Whale[],
  room: number
): Vec => {
  let clear = at;

  for (const whale of whales) {
    clear = clearOfOne(clear, whale, room);
  }

  return clear;
};

/**
 * What the camera sees with it moved out of any whale. From a fish's own
 * eyes it goes on looking the same way; from behind, at the same fish.
 */
export const keptClear = (
  framing: Framing,
  whales: readonly Whale[],
  eyes: boolean
): Framing => {
  const position = clearOf(framing.position, whales, CAMERA_ROOM);

  if (!eyes) {
    return { ...framing, position };
  }

  const [x, y, z] = framing.target;

  return {
    ...framing,
    position,
    target: [
      x + position[0] - framing.position[0],
      y + position[1] - framing.position[1],
      z + position[2] - framing.position[2],
    ],
  };
};
