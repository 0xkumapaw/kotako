import { X } from "lucide-react";

import { FOCUS } from "./surface.ts";

interface CrossProps {
  onClose: () => void;
  /** Where it sits, for a sheet that has no head to set it in. */
  className?: string;
}

/**
 * The cross that shuts a sheet of the paper: a ring of ink that fills when
 * pointed at, with more room round it for a finger than it shows.
 */
export const Cross = ({ onClose, className = "" }: CrossProps) => (
  <button
    aria-label="Close"
    className={`border-ink/60 hover:bg-ink group/close relative grid size-9.5 shrink-0 place-items-center rounded-full border-[1.5px] active:scale-95 ${FOCUS} ${className}`}
    onClick={onClose}
    type="button"
  >
    <span
      aria-hidden="true"
      className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden"
    />
    <X
      aria-hidden="true"
      className="stroke-ink group-hover/close:stroke-foam size-4 shrink-0 stroke-[2.4]"
    />
  </button>
);
