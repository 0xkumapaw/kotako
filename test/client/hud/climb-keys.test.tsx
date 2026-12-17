import { describe, expect, it } from "bun:test";

import { act } from "react";

import { ClimbKeys } from "../../../src/client/hud/climb-keys.tsx";
import type { Climb } from "../../../src/client/scene/helm.ts";
import { draw, withPage } from "../page.ts";

withPage();

/** Draws the keys, and keeps each word of them. */
const keys = async () => {
  const climbs: Climb[] = [];

  const onClimb = (climb: Climb): void => {
    climbs.push(climb);
  };

  const within = await draw(<ClimbKeys onClimb={onClimb} />);

  /** Sends one of the keys an event, and says whether it was let be. */
  const send = async (name: string, event: Event): Promise<boolean> => {
    let kept = true;

    await act(() => {
      kept =
        within
          .querySelector(`button[aria-label="${name}"]`)
          ?.dispatchEvent(event) ?? false;
    });

    return kept;
  };

  return { climbs, send };
};

const pointer = (type: string): PointerEvent =>
  new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1 });

const typed = (type: string, key: string): KeyboardEvent =>
  new KeyboardEvent(type, { bubbles: true, key });

describe("the keys that have a fish rise and sink", () => {
  it("go on for as long as they are held, and no longer", async () => {
    const { climbs, send } = await keys();
    await send("Swim up", pointer("pointerdown"));
    await send("Swim up", pointer("pointerup"));
    await send("Swim down", pointer("pointerdown"));
    await send("Swim down", pointer("pointercancel"));

    expect(climbs).toStrictEqual([1, 0, -1, 0]);
  });

  it("can be held from a keyboard", async () => {
    const { climbs, send } = await keys();
    await send("Swim down", typed("keydown", "Tab"));
    await send("Swim down", typed("keydown", "Enter"));
    await send("Swim down", typed("keyup", "Enter"));

    expect(climbs).toStrictEqual([-1, 0]);
  });

  it("bring up no menu for being held", async () => {
    const { send } = await keys();

    expect(await send("Swim up", pointer("contextmenu"))).toBeFalsy();
  });
});
