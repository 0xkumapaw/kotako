import { Wallet } from "lucide-react";

import type { WornHolder } from "../../world/holder.ts";
import { HOLDER_NAMES } from "../../world/holder.ts";
import type { Holding } from "../live/use-holder.ts";
import type { StandardWallet } from "../wallet/standard.ts";
import { FOCUS, ICON, KEY } from "./surface.ts";
import { Tip } from "./tip.tsx";

/**
 * The part of the fish's pane that is for a holder of the reef's coin: the
 * key that brings it out, and what it has to say, with the wallets there are
 * to swim as.
 */

/** A wallet app's own browser, where a phone's wallet can be reached. */
export const appAddress = ({ href, origin }: URL): string =>
  `https://phantom.com/ul/browse/${encodeURIComponent(href)}?ref=${encodeURIComponent(origin)}`;

/** What a holder is told of their fish. */
export const tellHolder = ({ days, kind }: WornHolder): string => {
  const what =
    kind === "reef_fish" ? "a holder's fish" : `a ${HOLDER_NAMES[kind]}`;

  if (days === 0) {
    return `You are ${what}, and new today.`;
  }

  return `You are ${what}, ${days} ${days === 1 ? "day" : "days"} old.`;
};

const SMALL_KEY = `pane-key bg-foam/15 rounded-full px-3 py-1.5 text-sm/5 font-bold disabled:opacity-50 ${FOCUS}`;

interface HolderKeyProps {
  open: boolean;
  onOpen: () => void;
}

/** Brings out what there is for a holder, and puts it away again. */
export const HolderKey = ({ open, onOpen }: HolderKeyProps) => (
  <div className="group relative">
    <button
      aria-expanded={open}
      aria-label="Swim as a holder"
      className={`${KEY} ${FOCUS} aria-expanded:bg-terracotta`}
      onClick={onOpen}
      type="button"
    >
      <Wallet aria-hidden="true" className={`size-5 ${ICON}`} />
    </button>
    <Tip edge="end" side="above">
      Swim as a holder
    </Tip>
  </div>
);

interface ChoiceProps {
  wallets: readonly StandardWallet[];
  busy: boolean;
  wear: (wallet: StandardWallet) => void;
}

/** The wallets to choose from, or what to do where there are none. */
const Choice = ({ wallets, busy, wear }: ChoiceProps) =>
  wallets.length === 0 ? (
    <a
      className={`${SMALL_KEY} pointer-fine:hidden`}
      href={appAddress(new URL(window.location.href))}
      rel="noopener noreferrer"
    >
      Open in Phantom
    </a>
  ) : (
    wallets.map((wallet) => (
      <button
        className={SMALL_KEY}
        disabled={busy}
        key={wallet.name}
        onClick={() => {
          wear(wallet);
        }}
        type="button"
      >
        {wallet.name}
      </button>
    ))
  );

/** What is said over the wallets before anything has come of them. */
const invite = (wallets: readonly StandardWallet[]): string =>
  wallets.length === 0
    ? "There is no Solana wallet in this browser."
    : "Hold Kotako's coin? Swim as your wallet's fish. It signs a message, and moves nothing.";

interface HolderPaneProps {
  holding: Holding;
}

/** What there is for a holder: their fish, or the wallets to swim as. */
export const HolderPane = ({
  holding: { busy, holder, takeOff, wallets, wear, word },
}: HolderPaneProps) => (
  <div className="flex max-w-72 flex-col items-center gap-2">
    <output className="text-center text-sm/5 text-pretty">
      {word ?? (holder === null ? invite(wallets) : tellHolder(holder))}
    </output>
    <div className="flex flex-wrap justify-center gap-2">
      {holder === null ? (
        <Choice busy={busy} wallets={wallets} wear={wear} />
      ) : (
        <button className={SMALL_KEY} onClick={takeOff} type="button">
          Be a plain fish
        </button>
      )}
    </div>
  </div>
);
