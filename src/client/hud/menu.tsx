import {
  BookOpen,
  Brain,
  FileText,
  Gem,
  Gift,
  History,
  Images,
  Shell,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { DOCS, PANELS } from "../routes.ts";
import type { Panel, PanelId } from "../routes.ts";
import { CodeLink } from "./code-link.tsx";
import { LettersLink } from "./letters-link.tsx";
import { PANE, SLOT, SLOT_ICON, SLOT_NAME } from "./surface.ts";
import { Tip } from "./tip.tsx";
import { isForBrowser } from "./use-panel.ts";
import { XLink } from "./x-link.tsx";

const ICONS: Readonly<Record<PanelId, LucideIcon>> = {
  brain: Brain,
  diary: BookOpen,
  gallery: Images,
  gifts: Gift,
  memories: History,
  pocket: Shell,
  treasure: Gem,
};

/** What holds a way and its tip: each takes an even share of a phone. */
const HOLDER = "group relative flex min-w-0 flex-1 sm:flex-none";

/** Where a way's tip is: only where its name is not written out. */
const UNNAMED = "sm:hidden";

/**
 * How many things are on the doorstep, on a dot at the way's corner. It is
 * the one thing in the row in terracotta, as it is the one that is news.
 */
const COUNT =
  "absolute -top-1.5 -right-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-low px-1 text-[0.6875rem]/4 font-black text-ink tabular-nums";

interface WayProps {
  panel: Panel;
  /** Whether this is the panel that is open. */
  current: boolean;
  /** A number to print at its corner, or nothing for none. */
  count: number;
  onOpen: (panel: PanelId | null) => void;
}

/** The way to one panel: a link to its own address, which opens it here. */
const Way = ({ panel, current, count, onOpen }: WayProps) => {
  const Icon = ICONS[panel.id];

  return (
    <div className={HOLDER}>
      <a
        aria-current={current ? "page" : undefined}
        aria-label={
          count > 0 ? `${panel.label}, ${count} on the doorstep` : panel.label
        }
        className={SLOT}
        href={panel.href}
        onClick={(event) => {
          if (isForBrowser(event)) {
            return;
          }

          event.preventDefault();
          onOpen(current ? null : panel.id);
        }}
      >
        <Icon aria-hidden="true" className={SLOT_ICON} />
        <span aria-hidden="true" className={SLOT_NAME}>
          {panel.label}
        </span>
        {count > 0 ? (
          <span aria-hidden="true" className={COUNT}>
            {count}
          </span>
        ) : null}
      </a>
      <div className={UNNAMED}>
        <Tip side="above">
          {count > 0 ? `${panel.label}: ${count} on the doorstep` : panel.label}
        </Tip>
      </div>
    </div>
  );
};

/**
 * The panels a reef has a slot for: all of them, but the one on the
 * treasure where there is no coin, and the one on Kotako's pocket where
 * Kotako has none.
 */
const shownOn = (coin: boolean, pocket: boolean): readonly Panel[] =>
  PANELS.filter(
    (panel) =>
      (coin || panel.id !== "treasure") && (pocket || panel.id !== "pocket")
  );

interface MenuProps {
  /** The panel that is open, if one is. */
  open: PanelId | null;
  /** Asks for a panel to be opened, or for the open one to be shut. */
  onOpen: (panel: PanelId | null) => void;
  /** How many gifts are on the doorstep, for Kotako to take out. */
  waiting: number;
  /** Whether the reef has a coin, and so a page on it to go to. */
  coin: boolean;
  /** Whether Kotako has a pocket, and so a page on it to go to. */
  pocket?: boolean;
}

/**
 * The way to everything else there is to see about Kotako: one small pane
 * along the foot of the screen, with the name of each page written on it,
 * or on a phone its picture. Each is a link to its own address, which opens
 * it over the reef, and the one whose page is open stays marked. The way to
 * the gifts has how many are on the doorstep at its corner, the one to the
 * treasure is there only on a reef with a coin, and the one to the pocket
 * only where Kotako has one. After a fine line come
 * the four that are apart from the reef and open in a tab of the browser's:
 * the docs, the post office that has Kotako's letters, Kotako's code on
 * GitHub and its account on X.
 */
export const Menu = ({
  open,
  onOpen,
  waiting,
  coin,
  pocket = false,
}: MenuProps) => (
  <nav
    aria-label="More about Kotako"
    className={`${PANE} flex w-full max-w-sm items-center gap-0.5 p-1 [--pane-round:999px] sm:w-auto sm:max-w-none sm:px-1.5`}
  >
    {shownOn(coin, pocket).map((panel) => (
      <Way
        count={panel.id === "gifts" ? waiting : 0}
        current={panel.id === open}
        key={panel.id}
        onOpen={onOpen}
        panel={panel}
      />
    ))}
    <span aria-hidden="true" className="bg-foam/25 mx-1 h-4 w-px" />
    <div className={HOLDER}>
      <a
        aria-label={`${DOCS.label}, in a new tab`}
        className={`${SLOT} opacity-80`}
        href={DOCS.href}
        rel="noopener noreferrer"
        target="_blank"
      >
        <FileText aria-hidden="true" className={SLOT_ICON} />
        <span aria-hidden="true" className={SLOT_NAME}>
          {DOCS.label}
        </span>
      </a>
      <div className={UNNAMED}>
        <Tip side="above">{DOCS.label}</Tip>
      </div>
    </div>
    <LettersLink />
    <CodeLink />
    <XLink />
  </nav>
);
