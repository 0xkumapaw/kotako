import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PLACES } from "../../world/map.ts";
import { PLANT_MESSAGE, PLANT_NAMES } from "../../world/plants.ts";
import type { PlantAsk, PlantKind } from "../../world/plants.ts";
import { sendFrom } from "../wallet/standard.ts";
import type { SentBy, StandardWallet } from "../wallet/standard.ts";
import type { PlantWord } from "./fish-messages.ts";

/**
 * A holder's side of planting something on the reef: asking for it, having
 * their wallet burn what it takes, and hearing that it has come up. The reef
 * finds the burn on Solana by itself, so nothing is lost if this page is shut
 * in the middle of it.
 */
export interface Planting {
  /** Whether the reef or the wallet is being waited on. */
  busy: boolean;
  /** Word of how it stands, if there is any. */
  word: string | null;
  /** How many things of theirs have come up while this page was open. */
  grown: number;
  /** Asks to plant something. The holder has been told it is a burn. */
  plant: (kind: PlantKind) => void;
}

interface PlantingSide {
  planting: Planting;
  hear: (word: PlantWord) => void;
  lost: () => void;
}

/** How long a burn that was sent is waited on before it is left to itself. */
export const WAITED_MS = 3 * 60 * 1000;

const SAID: Readonly<Record<SentBy, string>> = {
  elsewhere:
    "Pick the account your fish goes by in your wallet, and try again.",
  refused: "Your wallet did not send that. Nothing is planted without a burn.",
  sent: "Sent. It comes up once Solana has settled it, in about half a minute.",
  unable: "That wallet cannot send a burn from here.",
};

const SLOW =
  "Solana has not settled that yet. If it does, your plant comes up by itself.";

/** What a holder is told when something of theirs has come up. */
export const tellPlanted = ({
  kind,
  place,
}: NonNullable<PlantWord["planted"]>): string =>
  `Your ${PLANT_NAMES[kind][0]} is planted, near ${PLACES[place].name}. It is there for good.`;

export const usePlanting = (
  send: (text: string) => void,
  wallets: readonly StandardWallet[]
): PlantingSide => {
  const [busy, setBusy] = useState(false);
  const [word, setWord] = useState<string | null>(null);
  const [grown, setGrown] = useState(0);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopWaiting = useCallback((): void => {
    if (waiting.current !== null) {
      clearTimeout(waiting.current);
      waiting.current = null;
    }
  }, []);

  useEffect(() => stopWaiting, [stopWaiting]);

  const ask = useCallback(
    (asked: PlantAsk): void => {
      send(JSON.stringify({ ...asked, type: PLANT_MESSAGE }));
    },
    [send]
  );

  const end = useCallback(
    (why: string | null): void => {
      stopWaiting();
      setBusy(false);
      setWord(why);
    },
    [stopWaiting]
  );

  const plant = useCallback(
    (kind: PlantKind): void => {
      setBusy(true);
      setWord("Getting it ready. Your wallet will ask you to say yes.");
      ask({ do: "plant", plant: kind });
    },
    [ask]
  );

  const burn = useCallback(
    async ({ wallet, wire }: NonNullable<PlantWord["sign"]>): Promise<void> => {
      const came = await sendFrom(wallets, wallet, wire);

      if (came === "sent") {
        setWord(SAID.sent);
        stopWaiting();
        waiting.current = setTimeout(() => {
          end(SLOW);
        }, WAITED_MS);

        return;
      }

      end(SAID[came]);
    },
    [end, stopWaiting, wallets]
  );

  const hear = useCallback(
    ({ planted, sign, why }: PlantWord): void => {
      if (sign !== null) {
        void burn(sign);

        return;
      }

      if (planted !== null) {
        setGrown((count) => count + 1);
      }

      end(planted === null ? why : tellPlanted(planted));
    },
    [burn, end]
  );

  const lost = useCallback((): void => {
    end(null);
  }, [end]);

  return {
    hear,
    lost,
    planting: useMemo(
      () => ({ busy, grown, plant, word }),
      [busy, grown, plant, word]
    ),
  };
};
