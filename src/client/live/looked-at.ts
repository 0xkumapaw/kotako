import type { Room } from "../../world/home.ts";
import type { PlaceId } from "../../world/map.ts";
import { PLACES } from "../../world/map.ts";
import { PLANT_NAMES, bedAt, placeNear } from "../../world/plants.ts";
import type { PlantOnReef } from "../../world/plants.ts";

/**
 * What a visitor has gone to look at in Kotako's place: the Den, the Wreck,
 * or something a holder planted. The camera stays on it until they go back.
 */
export type LookedAt = Room | PlantOnReef;

/** The names of the rooms a visitor can look round. */
const ROOM_NAMES: Readonly<Record<Room, string>> = {
  den: "The Den",
  wreck: "The Wreck",
};

/** Whether it is a room, and not something planted. */
export const isRoom = (looked: LookedAt): looked is Room =>
  looked === "den" || looked === "wreck";

/** The place something planted is nearest to, or null if its bed is not known of. */
export const placeOfPlant = ({
  bed,
  kind,
}: Pick<PlantOnReef, "bed" | "kind">): PlaceId | null => {
  const at = bedAt(kind, bed);

  return at === null ? null : placeNear(at);
};

/** What was planted and where, as "a coral, near the Wreck". */
export const namePlant = (plant: Pick<PlantOnReef, "bed" | "kind">): string => {
  const place = placeOfPlant(plant);
  const what = `a ${PLANT_NAMES[plant.kind][0]}`;

  return place === null ? what : `${what}, near ${PLACES[place].name}`;
};

/** The place that is picked out by name while something is looked at. */
export const placeLookedAt = (looked: LookedAt): PlaceId | null =>
  isRoom(looked) ? looked : placeOfPlant(looked);

/** What is looked at, as the key that leaves it says it. */
export const nameLookedAt = (looked: LookedAt): string => {
  if (isRoom(looked)) {
    return ROOM_NAMES[looked];
  }

  const name = namePlant(looked);

  return `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`;
};
