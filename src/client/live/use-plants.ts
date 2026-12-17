import type { PlantsPage } from "../../world/pages.ts";
import type { PlantOnReef } from "../../world/plants.ts";
import { usePage } from "./use-page.ts";

const NOTHING: readonly PlantOnReef[] = [];

/**
 * Everything holders have planted on the reef, for the picture. The world's
 * state says only how many things there are, and the list is asked for when
 * that changes, as it may be long and changes a few times a day at most.
 */
export const usePlants = (
  count: number | undefined
): readonly PlantOnReef[] => {
  const loaded = usePage<PlantsPage>(
    count === undefined ? null : `/api/plants?planted=${count}`,
    null,
    "/api/plants"
  );

  return loaded.status === "ready" ? loaded.data.plants : NOTHING;
};
