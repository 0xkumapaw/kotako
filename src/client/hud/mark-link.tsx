import { SLOT } from "./surface.ts";
import { Tip } from "./tip.tsx";

interface MarkLinkProps {
  label: string;
  href: string;
  /** What stands for the place, most often its own mark, as one path on a square of 24. */
  mark: string;
  /** Whether it is the last thing in the row, where its tip has no room beyond it. */
  last?: boolean;
}

/**
 * A way to somewhere that is not the reef's, in the row along the foot of
 * the screen. It opens in a tab of the browser's. The mark of the place names
 * it, so it has no other name written on it. The icons everywhere else are
 * drawn in line and a mark is printed solid: GitHub's and X's are somebody
 * else's and are left as they drew them, and the envelope is made to match.
 */
export const MarkLink = ({
  label,
  href,
  mark,
  last = false,
}: MarkLinkProps) => (
  <div className="group relative flex min-w-0 flex-1 sm:flex-none">
    <a
      aria-label={`${label}, in a new tab`}
      className={`${SLOT} opacity-80`}
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      <svg
        aria-hidden="true"
        className="fill-foam size-4.5 shrink-0 sm:size-4"
        viewBox="0 0 24 24"
      >
        <path d={mark} />
      </svg>
    </a>
    <Tip edge={last ? "page-end" : "end"} side="above">
      {label}
    </Tip>
  </div>
);
