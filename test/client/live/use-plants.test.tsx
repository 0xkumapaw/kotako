import { describe, expect, it } from "bun:test";

import { usePlants } from "../../../src/client/live/use-plants.ts";
import type { PlantOnReef } from "../../../src/world/plants.ts";
import { asked, draw, serve, settle, withPage } from "../page.ts";

withPage();

const PLANTS: readonly PlantOnReef[] = [{ bed: 3, id: 1, kind: "coral" }];

const seen: (readonly PlantOnReef[])[] = [];

const Watcher = ({ count }: { count?: number }): null => {
  seen.push(usePlants(count));

  return null;
};

describe("what is planted, for the picture", () => {
  it("is asked for only once there is something", async () => {
    serve(() => Response.json({ plants: PLANTS }));
    await draw(<Watcher />);
    await settle();
    const before = [...asked];
    const none = seen.at(-1);
    await draw(<Watcher count={1} />);
    await settle();

    expect(before).toStrictEqual([]);
    expect(none).toStrictEqual([]);
    expect(asked.map(({ url }) => new URL(url).search)).toStrictEqual([
      "?planted=1",
    ]);
    expect(seen.at(-1)).toStrictEqual(PLANTS);
  });
});
