import { useEffect } from "react";

import type { Push } from "../scene/helm.ts";

/**
 * Steering a fish by the keyboard: W, A, S and D, by where they are and not
 * by what is printed on them, or the arrows.
 */

/** Which way each key pushes: to the right, and ahead. */
const PUSHES: ReadonlyMap<string, readonly [number, number]> = new Map([
  ["KeyW", [0, 1]],
  ["KeyA", [-1, 0]],
  ["KeyS", [0, -1]],
  ["KeyD", [1, 0]],
  ["ArrowUp", [0, 1]],
  ["ArrowLeft", [-1, 0]],
  ["ArrowDown", [0, -1]],
  ["ArrowRight", [1, 0]],
]);

/** Which way the keys that are down push, all together. */
export const pushOf = (down: ReadonlySet<string>): Push => {
  const push: Push = { x: 0, y: 0 };

  for (const code of down) {
    const [x, y] = PUSHES.get(code) ?? [0, 0];
    push.x += x;
    push.y += y;
  }

  return {
    x: Math.min(1, Math.max(-1, push.x)),
    y: Math.min(1, Math.max(-1, push.y)),
  };
};

/** Whether what is typed goes into something, and is not for the fish. */
const isTypedInto = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  target.closest("input, textarea, select, [contenteditable], dialog") !== null;

/**
 * Has the keys push a fish while there is one to steer. A key let go of
 * while the page is not looked at is never heard of, so leaving the page
 * lets go of them all.
 */
export const useKeys = (
  active: boolean,
  onPush: (push: Push) => void
): void => {
  useEffect(() => {
    if (!active) {
      return;
    }

    const down = new Set<string>();

    const press = (event: KeyboardEvent): void => {
      const chord = event.ctrlKey || event.metaKey || event.altKey;

      if (!PUSHES.has(event.code) || chord || isTypedInto(event.target)) {
        return;
      }

      event.preventDefault();

      if (!event.repeat) {
        down.add(event.code);
        onPush(pushOf(down));
      }
    };

    const lift = (event: KeyboardEvent): void => {
      if (down.delete(event.code)) {
        onPush(pushOf(down));
      }
    };

    const letGo = (): void => {
      if (down.size > 0) {
        down.clear();
        onPush(pushOf(down));
      }
    };

    window.addEventListener("keydown", press);
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", letGo);

    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", letGo);
      letGo();
    };
  }, [active, onPush]);
};
