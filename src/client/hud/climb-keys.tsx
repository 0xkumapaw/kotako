import { ChevronDown, ChevronUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

import type { Climb } from "../scene/helm.ts";
import { FOCUS, ICON, PANE } from "./surface.ts";

/**
 * Two round keys that have a visitor's fish rise and sink for as long as one
 * is held. On a screen that is touched they are under the other thumb from
 * the stick.
 */

interface ClimbKeysProps {
  onClimb: (climb: Climb) => void;
}

const KEYS: readonly (readonly [Climb, string, LucideIcon])[] = [
  [1, "Swim up", ChevronUp],
  [-1, "Swim down", ChevronDown],
];

/** The keys of a keyboard that press a button. */
const PRESSES: ReadonlySet<string> = new Set(["Enter", " "]);

export const ClimbKeys = ({ onClimb }: ClimbKeysProps) => {
  const [held, setHeld] = useState<Climb>(0);

  // Taken away while one is held, they let go of it.
  useEffect(() => {
    if (held === 0) {
      return;
    }

    onClimb(held);

    return () => {
      onClimb(0);
    };
  }, [held, onClimb]);

  const letGo = (): void => {
    setHeld(0);
  };

  return (
    <div className="pointer-events-auto flex flex-col gap-2" data-climb="">
      {KEYS.map(([climb, label, Icon]) => (
        <button
          aria-label={label}
          className={`grid size-14 touch-none place-items-center select-none [--pane-round:999px] active:scale-95 pointer-fine:size-11 ${PANE} ${FOCUS}`}
          key={climb}
          onBlur={letGo}
          onContextMenu={(event) => {
            event.preventDefault();
          }}
          onKeyDown={(event) => {
            if (PRESSES.has(event.key)) {
              setHeld(climb);
            }
          }}
          onKeyUp={letGo}
          onPointerCancel={letGo}
          onPointerDown={() => {
            setHeld(climb);
          }}
          onPointerLeave={letGo}
          onPointerUp={letGo}
          type="button"
        >
          <Icon aria-hidden="true" className={`size-6 ${ICON}`} />
        </button>
      ))}
    </div>
  );
};
