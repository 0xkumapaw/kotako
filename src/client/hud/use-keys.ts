import { useEffect } from "react";

import type { Climb, Push } from "../scene/helm.ts";

/**
 * Steering a fish by the keyboard: W, A, S and D, by where they are and not
 * by what is printed on them, or the arrows, with E and Q beside the one and
 * Page Up and Page Down beside the other to rise and to sink.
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

/** The keys that have a fish rise, and sink. */
const CLIMBS: ReadonlyMap<string, Climb> = new Map<string, Climb>([
  ["KeyE", 1],
  ["KeyQ", -1],
  ["PageUp", 1],
  ["PageDown", -1],
]);

/** Whether the keys that are down have a fish rise or sink, all together. */
export const climbOf = (down: ReadonlySet<string>): Climb => {
  const ways = new Set([...down].map((code) => CLIMBS.get(code) ?? 0));

  if (ways.has(1) === ways.has(-1)) {
    return 0;
  }

  return ways.has(1) ? 1 : -1;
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
  onPush: (push: Push) => void,
  onClimb: (climb: Climb) => void
): void => {
  useEffect(() => {
    if (!active) {
      return;
    }

    const down = new Set<string>();

    // Each is told only of its own keys, as a thumb may have the other.
    const tell = (code: string): void => {
      if (PUSHES.has(code)) {
        onPush(pushOf(down));
      } else {
        onClimb(climbOf(down));
      }
    };

    const press = (event: KeyboardEvent): void => {
      const chord = event.ctrlKey || event.metaKey || event.altKey;

      const ours = PUSHES.has(event.code) || CLIMBS.has(event.code);

      if (!ours || chord || isTypedInto(event.target)) {
        return;
      }

      event.preventDefault();

      if (!event.repeat) {
        down.add(event.code);
        tell(event.code);
      }
    };

    const lift = (event: KeyboardEvent): void => {
      if (down.delete(event.code)) {
        tell(event.code);
      }
    };

    const letGo = (): void => {
      const held = [...down];
      down.clear();

      for (const code of held) {
        tell(code);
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
  }, [active, onClimb, onPush]);
};
