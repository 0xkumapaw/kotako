import { useCallback, useRef } from "react";

import type { Push } from "../scene/helm.ts";
import { PANE } from "./surface.ts";

/**
 * A stick to steer a fish by, for a screen that is touched: a round pane
 * with a knob on it that follows the thumb. It is not there for a mouse,
 * which comes with a keyboard.
 */

/** How far from the middle the knob goes, as a share of the pane's width. */
const REACH = 0.34;

/** Which way a thumb pushes that is so far from the middle of a pane so wide. */
export const pushFrom = (right: number, down: number, width: number): Push => {
  const most = Math.max(1, width * REACH);
  const far = Math.hypot(right, down);
  const eased = far > most ? most / far : 1;

  return { x: (right * eased) / most, y: (-down * eased) / most };
};

interface StickProps {
  onPush: (push: Push) => void;
}

export const Stick = ({ onPush }: StickProps) => {
  const knob = useRef<HTMLSpanElement>(null);

  const pane = useCallback(
    (element: HTMLDivElement) => {
      let thumb: number | null = null;

      const push = (to: Push): void => {
        const { width } = element.getBoundingClientRect();
        const out = width * REACH;

        if (knob.current) {
          knob.current.style.transform = `translate(${to.x * out}px, ${-to.y * out}px)`;
        }

        onPush(to);
      };

      const follow = (event: PointerEvent): void => {
        const box = element.getBoundingClientRect();
        push(
          pushFrom(
            event.clientX - (box.left + box.width / 2),
            event.clientY - (box.top + box.height / 2),
            box.width
          )
        );
      };

      const down = (event: PointerEvent): void => {
        if (thumb === null) {
          thumb = event.pointerId;
          element.setPointerCapture(event.pointerId);
          follow(event);
        }
      };

      const move = (event: PointerEvent): void => {
        if (event.pointerId === thumb) {
          follow(event);
        }
      };

      const up = (event: PointerEvent): void => {
        if (event.pointerId === thumb) {
          thumb = null;
          push({ x: 0, y: 0 });
        }
      };

      element.addEventListener("pointerdown", down);
      element.addEventListener("pointermove", move);
      element.addEventListener("pointerup", up);
      element.addEventListener("pointercancel", up);

      return () => {
        element.removeEventListener("pointerdown", down);
        element.removeEventListener("pointermove", move);
        element.removeEventListener("pointerup", up);
        element.removeEventListener("pointercancel", up);

        if (thumb !== null) {
          onPush({ x: 0, y: 0 });
        }
      };
    },
    [onPush]
  );

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-auto relative grid size-32 touch-none place-items-center select-none [--pane-round:999px] pointer-fine:hidden ${PANE}`}
      data-stick=""
      ref={pane}
    >
      <span
        className="bg-foam/85 size-13 rounded-full shadow-[0_4px_10px_-4px_rgb(15_35_22/0.6)]"
        ref={knob}
      />
    </div>
  );
};
