import { Wallet } from "lucide-react";

import type { WornHolder } from "../../world/holder.ts";
import { HOLDER_NAMES } from "../../world/holder.ts";
import type { PearlWord } from "../live/fish-messages.ts";
import type { Holding } from "../live/use-holder.ts";
import type { StandardWallet } from "../wallet/standard.ts";
import { tellWaiting } from "./pearl-line.tsx";
import { PlantPane } from "./plant-pane.tsx";
import { FOCUS, ICON, KEY, SMALL_KEY } from "./surface.ts";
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

/** How word of what came of a wallet is set, so that it is not missed. */
const CAME_OF_IT =
  "bg-terracotta text-foam rounded-xl px-3 py-2 text-center text-sm/5 font-bold text-pretty";

interface HolderPaneProps {
  holding: Holding;
  /** How they stand with the pearl hunt, if the reef has said. */
  pearl: PearlWord | null;
}

/** What there is for a holder: their fish, or the wallets to swim as. */
export const HolderPane = ({
  holding: { busy, holder, planting, takeOff, wallets, wear, word },
  pearl,
}: HolderPaneProps) => {
  const waiting =
    pearl === null || holder === null ? null : tellWaiting(pearl, holder);

  // Whoever burned the last of their coins is a plain fish by the time what
  // they planted comes up, and hears of it here.
  const plain = planting.word ?? invite(wallets);

  return (
    <div className="flex max-w-72 flex-col items-center gap-2">
      <output
        className={
          word === null || busy
            ? "text-center text-sm/5 text-pretty"
            : CAME_OF_IT
        }
      >
        {word ?? (holder === null ? plain : tellHolder(holder))}
      </output>
      {waiting === null ? null : (
        <p className="text-center text-sm/5 text-pretty">{waiting}</p>
      )}
      {holder === null ? null : (
        <PlantPane holder={holder} planting={planting} />
      )}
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
};
