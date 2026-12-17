import { describe, expect, it } from "bun:test";

import { act, useState } from "react";

import { Stick, pushFrom } from "../../../src/client/hud/stick.tsx";
import type { Push } from "../../../src/client/scene/helm.ts";
import { draw, withPage } from "../page.ts";

withPage();

const WIDE = 100;

interface HeldProps {
  onPush: (push: Push) => void;
}

/** A stick that goes when a page is opened over the reef. */
const Held = ({ onPush }: HeldProps) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      {open ? null : <Stick onPush={onPush} />}
      <button onClick={() => setOpen(true)} type="button">
        Open a page
      </button>
    </>
  );
};

/** Draws a stick a hundred pixels wide, and keeps each push. */
const hold = async () => {
  const pushes: Push[] = [];

  const onPush = (push: Push): void => {
    pushes.push(push);
  };

  const within = await draw(<Stick onPush={onPush} />);
  const pane = within.querySelector<HTMLElement>("[data-stick]");

  if (!pane) {
    throw new Error("There is no stick.");
  }

  pane.getBoundingClientRect = () => new DOMRect(0, 0, WIDE, WIDE);
  pane.setPointerCapture = () => {};

  const touch = async (
    type: string,
    clientX: number,
    clientY: number,
    pointerId = 1
  ): Promise<void> => {
    await act(() => {
      pane.dispatchEvent(
        new PointerEvent(type, { clientX, clientY, pointerId })
      );
    });
  };

  return { knob: pane.querySelector("span"), pushes, touch };
};

describe("the stick that steers a fish", () => {
  it("pushes the way the thumb is from its middle, and no harder than all the way", () => {
    expect(pushFrom(17, 0, WIDE)).toStrictEqual({ x: 0.5, y: -0 });
    expect(pushFrom(0, -34, WIDE).y).toBeCloseTo(1);
    const far = pushFrom(300, 300, WIDE);

    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
  });

  it("follows the thumb that took it, and comes back once it is let go", async () => {
    const { knob, pushes, touch } = await hold();
    await touch("pointermove", 90, 50);
    await touch("pointerdown", 50, 16);
    await touch("pointerdown", 10, 10, 2);
    await touch("pointermove", 84, 50);
    await touch("pointermove", 10, 10, 2);
    const moved = knob?.style.transform;
    await touch("pointerup", 10, 10, 2);
    await touch("pointerup", 84, 50);

    expect(pushes).toHaveLength(3);
    expect(pushes[0]?.y).toBeCloseTo(1);
    expect(pushes[1]?.x).toBeCloseTo(1);
    expect(pushes[2]).toStrictEqual({ x: 0, y: 0 });
    expect(moved).toStartWith("translate(34px");
  });

  it("lets go when it is taken away under a thumb", async () => {
    const pushes: Push[] = [];

    const onPush = (push: Push): void => {
      pushes.push(push);
    };

    const within = await draw(<Held onPush={onPush} />);
    const pane = within.querySelector<HTMLElement>("[data-stick]");

    if (!pane) {
      throw new Error("There is no stick.");
    }

    pane.setPointerCapture = () => {};

    pane.getBoundingClientRect = () => new DOMRect(0, 0, WIDE, WIDE);
    await act(() => {
      pane.dispatchEvent(
        new PointerEvent("pointerdown", {
          clientX: 50,
          clientY: 16,
          pointerId: 1,
        })
      );
    });
    await act(() => {
      within.querySelector("button")?.click();
    });

    expect(pushes).toHaveLength(2);
    expect(pushes[1]).toStrictEqual({ x: 0, y: 0 });
  });
});
