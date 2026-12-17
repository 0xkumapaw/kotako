import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { WALLET_MESSAGE, wordsToSign } from "../../world/holder.ts";
import type { WalletAsk, WornHolder } from "../../world/holder.ts";
import { keep, kept } from "../kept.ts";
import {
  keepWallet,
  listenForWallets,
  openWallet,
  signWords,
} from "../wallet/standard.ts";
import type { StandardWallet, WalletAccount } from "../wallet/standard.ts";
import type { PlantWord, WalletWord } from "./fish-messages.ts";
import { usePlanting } from "./use-planting.ts";
import type { Planting } from "./use-planting.ts";

/**
 * A holder's side of swimming as their wallet's fish: the wallets there are
 * in the browser, having one sign what the reef gives it, and what the reef
 * made of it.
 */

/** What a visitor sees of it, and can do. */
export interface Holding {
  /** The wallets in this browser that can sign. */
  wallets: readonly StandardWallet[];
  /** The holder they swim as, if they do. */
  holder: WornHolder | null;
  /** Whether a wallet is being waited on. */
  busy: boolean;
  /** Word of how it went, if there is any. */
  word: string | null;
  /** Asks a wallet to show that it is theirs. */
  wear: (wallet: StandardWallet) => void;
  /** Goes back to the fish they were. */
  takeOff: () => void;
  /** Burning some of the coin to plant something. */
  planting: Planting;
}

/** What the connection to the reef has to tell it. */
export interface HolderEar {
  /** What the reef said about a wallet. */
  hear: (word: WalletWord) => void;
  /** What the reef said about planting something. */
  hearPlant: (word: PlantWord) => void;
  /** The reef has a seat for this viewer, so a pass can be shown. */
  seated: () => void;
  /** Touch with the reef was lost. */
  lost: () => void;
}

/** Both sides of it: what is seen, and what hears the reef. */
interface HolderSide {
  holding: Holding;
  ear: HolderEar;
}

/** The wallet that is to sign, and the account it is to sign with. */
interface Signing {
  wallet: StandardWallet;
  account: WalletAccount;
}

/**
 * What the reef's pass for a wallet is kept as, so that the wallet need not
 * sign each time its holder comes. It is good for nothing but a fish.
 */
const KEPT_AS = "kotako.holder";

const TURNED_DOWN = "Your wallet turned that down.";

export const useHolder = (send: (text: string) => void): HolderSide => {
  const [wallets, setWallets] = useState<readonly StandardWallet[]>([]);
  const [holder, setHolder] = useState<WornHolder | null>(null);
  const [busy, setBusy] = useState(false);
  const [word, setWord] = useState<string | null>(null);
  const signing = useRef<Signing | null>(null);

  const {
    hear: hearPlant,
    lost: lostPlant,
    planting,
  } = usePlanting(send, wallets);

  // Whether the pass has been shown since the reef was last found.
  const shown = useRef(false);

  useEffect(() => listenForWallets(setWallets), []);

  const ask = useCallback(
    (asked: WalletAsk): void => {
      send(JSON.stringify({ ...asked, type: WALLET_MESSAGE }));
    },
    [send]
  );

  const giveUp = useCallback((why: string | null): void => {
    signing.current = null;
    setBusy(false);
    setWord(why);
  }, []);

  const wear = useCallback(
    (wallet: StandardWallet): void => {
      const open = async (): Promise<void> => {
        try {
          const account = await openWallet(wallet);

          if (account === null) {
            giveUp(TURNED_DOWN);

            return;
          }

          keepWallet(wallet);
          signing.current = { account, wallet };
          ask({ do: "begin" });
        } catch {
          giveUp(TURNED_DOWN);
        }
      };

      setBusy(true);
      setWord("Say yes in your wallet. It only signs a message.");
      void open();
    },
    [ask, giveUp]
  );

  const takeOff = useCallback((): void => {
    keep(KEPT_AS, null);
    ask({ do: "forget" });
  }, [ask]);

  const sign = useCallback(
    async (once: string): Promise<void> => {
      const { current } = signing;

      if (current === null) {
        return;
      }

      const { account, wallet } = current;

      try {
        const signature = await signWords(
          wallet,
          account,
          wordsToSign(account.address, once)
        );

        if (signature === null) {
          giveUp(TURNED_DOWN);
        } else {
          ask({ address: account.address, do: "prove", signature });
        }
      } catch {
        giveUp(TURNED_DOWN);
      }
    },
    [ask, giveUp]
  );

  const hear = useCallback(
    (heard: WalletWord): void => {
      if (heard.once !== null) {
        void sign(heard.once);

        return;
      }

      giveUp(heard.why);
      setHolder(heard.holder);

      // A pass that led to nothing is let go of, unless the reef says why:
      // a wallet that could not be read just now is no less theirs.
      if (heard.pass !== null) {
        keep(KEPT_AS, heard.pass);
      } else if (heard.why === null && heard.holder === null) {
        keep(KEPT_AS, null);
      }
    },
    [giveUp, sign]
  );

  const seated = useCallback((): void => {
    const pass = shown.current ? null : kept(KEPT_AS);
    shown.current = true;

    if (pass !== null) {
      ask({ do: "again", pass });
    }
  }, [ask]);

  const lost = useCallback((): void => {
    shown.current = false;
    setHolder(null);
    giveUp(null);
    lostPlant();
  }, [giveUp, lostPlant]);

  return {
    ear: useMemo(
      () => ({ hear, hearPlant, lost, seated }),
      [hear, hearPlant, lost, seated]
    ),
    holding: useMemo(
      () => ({ busy, holder, planting, takeOff, wallets, wear, word }),
      [busy, holder, planting, takeOff, wallets, wear, word]
    ),
  };
};
