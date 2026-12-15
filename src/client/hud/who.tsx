import { CALF_NAME } from "../../world/calf.ts";
import { RESIDENTS } from "../../world/pages.ts";
import type { Resident } from "../../world/pages.ts";
import { FOCUS } from "./surface.ts";

/** What each of the two that live on the reef is called. */
export const RESIDENT_NAMES: Readonly<Record<Resident, string>> = {
  calf: CALF_NAME,
  kotako: "Kotako",
};

interface WhoProps {
  /** Whose card it is, and whom the camera follows. */
  follows: Resident;
  onFollow: (who: Resident) => void;
}

/**
 * The names at the head of the card, side by side: Kotako's and the whale
 * calf's. The one that is followed is written in full and underlined, the
 * other is fainter, and pressing a name follows whoever it is: the card,
 * the thoughts in the water and the camera all go over to them.
 */
export const Who = ({ follows, onFollow }: WhoProps) => (
  <div className="flex items-baseline gap-3.5">
    {RESIDENTS.map((who) => (
      <button
        aria-label={`Follow ${RESIDENT_NAMES[who]}`}
        aria-pressed={who === follows}
        className={`font-display decoration-foam/70 rounded-sm text-[1.3125rem]/6 font-bold opacity-55 hover:opacity-85 aria-pressed:underline aria-pressed:decoration-2 aria-pressed:underline-offset-[5px] aria-pressed:opacity-100 max-sm:text-[1.0625rem]/5 ${FOCUS}`}
        key={who}
        onClick={() => {
          onFollow(who);
        }}
        type="button"
      >
        {RESIDENT_NAMES[who]}
      </button>
    ))}
  </div>
);
