import { describe, expect, it } from "bun:test";

import { act } from "react";

import { useKeys } from "../../../src/client/hud/use-keys.ts";
import type { Climb, Push } from "../../../src/client/scene/helm.ts";
import { draw, withPage } from "../page.ts";

withPage();

interface SteeredProps {
  active: boolean;
  onPush: (push: Push) => void;
  onClimb: (climb: Climb) => void;
}

const Steered = ({ active, onClimb, onPush }: SteeredProps) => {
  useKeys(active, onPush, onClimb);

  return <input aria-label="A note" />;
};

const key = async (
  type: "keydown" | "keyup",
  code: string,
  init: KeyboardEventInit = {},
  target: EventTarget = window
): Promise<KeyboardEvent> => {
  const event = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    code,
    ...init,
  });

  await act(() => {
    target.dispatchEvent(event);
  });

  return event;
};

/** Draws a page whose keys push a fish, and keeps each push. */
const steer = async (active = true) => {
  const pushes: Push[] = [];
  const climbs: Climb[] = [];

  const onClimb = (climb: Climb): void => {
    climbs.push(climb);
  };

  const onPush = (push: Push): void => {
    pushes.push(push);
  };

  const within = await draw(
    <Steered active={active} onClimb={onClimb} onPush={onPush} />
  );

  return { climbs, pushes, within };
};

describe("the keys that steer a fish", () => {
  it("push it by W, A, S and D, and by the arrows, and two at once", async () => {
    const { pushes } = await steer();
    await key("keydown", "KeyW");
    await key("keydown", "ArrowRight");
    await key("keyup", "KeyW");
    await key("keyup", "ArrowRight");
    await key("keydown", "KeyA");
    await key("keydown", "ArrowLeft");
    await key("keydown", "KeyS");

    expect(pushes).toStrictEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 0 },
      { x: 0, y: 0 },
      { x: -1, y: 0 },
      { x: -1, y: 0 },
      { x: -1, y: -1 },
    ]);
  });

  it("have it rise by E and Page Up, and sink by Q and Page Down", async () => {
    const { climbs, pushes } = await steer();
    await key("keydown", "KeyE");
    await key("keydown", "KeyQ");
    await key("keyup", "KeyE");
    await key("keyup", "KeyQ");
    await key("keydown", "PageUp");
    await act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    await key("keydown", "PageDown");

    expect(climbs).toStrictEqual([1, 0, -1, 0, 1, 0, -1]);
    expect(pushes).toStrictEqual([]);
  });

  it("say nothing again while held, and take only what is theirs", async () => {
    const { pushes } = await steer();
    const first = await key("keydown", "KeyD");
    const held = await key("keydown", "KeyD", { repeat: true });
    const other = await key("keydown", "KeyZ");
    await key("keydown", "KeyS", { ctrlKey: true });
    await key("keyup", "KeyS");

    expect(pushes).toStrictEqual([{ x: 1, y: 0 }]);
    expect([
      first.defaultPrevented,
      held.defaultPrevented,
      other.defaultPrevented,
    ]).toStrictEqual([true, true, false]);
  });

  it("are left alone while something is being written", async () => {
    const { pushes, within } = await steer();
    const field = within.querySelector("input");
    await key("keydown", "KeyW", {}, field ?? window);

    expect(pushes).toStrictEqual([]);
  });

  it("are all let go of when the page is left", async () => {
    const { pushes } = await steer();
    await act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    await key("keydown", "KeyW");
    await act(() => {
      window.dispatchEvent(new Event("blur"));
    });

    expect(pushes).toStrictEqual([
      { x: 0, y: 1 },
      { x: 0, y: 0 },
    ]);
  });

  it("do nothing while there is no fish to steer", async () => {
    const { pushes } = await steer(false);
    await key("keydown", "KeyW");

    expect(pushes).toStrictEqual([]);
  });
});
