import { AT_SPOT, MOUNTED } from "../../world/home.ts";
import type { MadeThing } from "../../world/pages.ts";

/** A line on the page beside the picture, wherever the thing itself is. */
export const describeSpot = ({ spot, mount }: MadeThing): string => {
  if (spot === "discarded") {
    return "Kotako let this one go.";
  }

  return spot === "stored"
    ? "Put away in the chest for now."
    : `Set out ${AT_SPOT[spot].words}, ${MOUNTED[mount ?? "stand"]}.`;
};

/** When it was made, and how long it has been out, in a line. */
export const describeStay = ({ day, since, daysHere }: MadeThing): string => {
  const made = `Made on day ${day}`;

  if (since === undefined || daysHere === undefined) {
    return made;
  }

  if (daysHere === 0) {
    return `${made} · Out since today`;
  }

  return `${made} · Out since day ${since} (${daysHere} ${daysHere === 1 ? "day" : "days"})`;
};

/** What Kotako set out to make, in a line. */
export const describeMade = (thing: MadeThing): string =>
  `Kotako set out to make “${thing.what}”.`;

/**
 * How many things there are, in a line. Where there are more than the page
 * was sent, it says how many of them are shown.
 */
export const countMade = (count: number, shown: number = count): string => {
  if (count === 1) {
    return "One thing so far.";
  }

  return shown < count
    ? `${count} things so far. ${shown} are shown here.`
    : `${count} things so far.`;
};
