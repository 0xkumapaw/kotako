import type { Activity } from "./activities.ts";
import { offeredAt } from "./activities.ts";
import { animalsAt } from "./animals.ts";
import { placeOf } from "./describe.ts";
import { AT_SPOT, spotsAt } from "./home.ts";
import type { LandmarkId } from "./landmarks.ts";
import { LANDMARKS, landmarksNear } from "./landmarks.ts";
import type { PlaceId } from "./map.ts";
import { PLACES, isPlaceId } from "./map.ts";
import { listed, standingAt, takenIn } from "./surroundings.ts";

type Site = PlaceId | LandmarkId;

/**
 * An entry means Kotako has been there. Its keys are what was there on
 * that first visit, plus anything added since that Kotako has come across.
 * Only the keys matter, so rewording a description changes nothing.
 */
export type Familiar = Partial<Record<Site, readonly string[]>>;

type Detail = [key: string, words: string];

/** What the place is for, who lives there and where things can be put. */
const local = (place: PlaceId): Detail[] => {
  const use = offeredAt(place);
  const animals = animalsAt(place);
  const details: Detail[] = [[`use:${use}`, `a use for this place (${use})`]];

  if (animals !== null) {
    details.push([`animals:${animals}`, animals]);
  }

  for (const spot of spotsAt(place)) {
    details.push([
      `spot:${spot}`,
      `a spot for your things ${AT_SPOT[spot].words}`,
    ]);
  }

  return details;
};

const detailsAt = (site: Site): Detail[] => [
  ...Object.entries(standingAt(site)),
  ...(isPlaceId(site) ? local(site) : []),
];

const offTrack = (id: LandmarkId): string => `off:${id}`;

/** The reef as Kotako first knew it, or as an older diary has it.
 * Keep track of what already stood off the track, without telling Kotako. */
export const familiarWith = (sites: readonly Site[]): Familiar =>
  Object.fromEntries(
    sites.map((site) => {
      const keys = detailsAt(site).map(([key]) => key);

      if (isPlaceId(site)) {
        keys.push(...landmarksNear(site).map(offTrack));
      }

      return [site, keys];
    })
  );

export const addedNear = (familiar: Familiar, landmark: LandmarkId): boolean =>
  familiar[LANDMARKS[landmark].near]?.includes(offTrack(landmark)) === false;

export const changedAt = (familiar: Familiar, site: Site): boolean => {
  const known = familiar[site];

  return (
    known !== undefined && detailsAt(site).some(([key]) => !known.includes(key))
  );
};

const encountered = (
  activity: Activity,
  site: Site,
  seed: number
): Detail[] => {
  if (activity.kind === "inspecting") {
    return detailsAt(site);
  }

  if (activity.kind === "wandering") {
    return takenIn(activity.placeId, activity.startedAt, seed);
  }

  if (!isPlaceId(site)) {
    return [];
  }

  // A visit brings the local activities to light. It takes a look round
  // or a wander to see what has been added to the scenery.
  if (activity.kind === "walking") {
    return local(site);
  }

  return local(site).filter(([key]) =>
    activity.kind === "watching"
      ? key.startsWith("animals:")
      : key === `use:${activity.kind}`
  );
};

interface Noticed {
  familiar: Familiar;
  aside: string | null;
}

/**
 * A walk counts only at its destination, once it ends. Nothing on the
 * way there counts as a visit. The aside travels with the event to Kotako.
 */
export const notice = (
  familiar: Familiar,
  activity: Activity,
  seed: number
): Noticed => {
  const site = activity.landmark ?? placeOf(activity).id;
  const known = familiar[site];

  if (!known) {
    return {
      familiar: { ...familiar, ...familiarWith([site]) },
      aside:
        isPlaceId(site) && activity.kind === "walking"
          ? `This was your first visit to ${PLACES[site].name}.`
          : null,
    };
  }

  const additions = encountered(activity, site, seed).filter(
    ([key]) => !known.includes(key)
  );

  if (additions.length === 0) {
    return { familiar, aside: null };
  }

  const where = isPlaceId(site) ? PLACES[site].name : LANDMARKS[site].name;

  return {
    familiar: {
      ...familiar,
      [site]: [...known, ...additions.map(([key]) => key)],
    },
    aside: `New at ${where}: ${listed(additions.map(([, words]) => words))}.`,
  };
};
