import { act } from "react";

import type { StandardWallet } from "../../../src/client/wallet/standard.ts";

/** Wallets made up for the tests, which put themselves forward as real ones do. */

const SIGNATURE = new Uint8Array(64).fill(1);

/** What a wallet made up for a test was given to sign, oldest first. */
export interface PretendWallet {
  wallet: StandardWallet;
  signed: string[];
  /** What it was given to sign and send, in base 64, oldest first. */
  sent: string[];
}

interface Manner {
  /** The accounts it lets a page see. */
  accounts?: readonly { address: string }[];
  /** Whether its owner turns down being asked to sign. */
  refuses?: boolean;
  /** Whether it says yes and then gives nothing. */
  silent?: boolean;
  /** Whether it can send anything for a page, or only sign. */
  sends?: boolean;
}

export const pretendWallet = (
  name = "Pretend",
  {
    accounts = [{ address: "a-wallet" }],
    refuses = false,
    sends = true,
    silent = false,
  }: Manner = {}
): PretendWallet => {
  const signed: string[] = [];
  const sent: string[] = [];

  const send: StandardWallet["features"]["solana:signAndSendTransaction"] = {
    signAndSendTransaction: ({ chain, transaction }) => {
      if (refuses || chain !== "solana:mainnet") {
        return Promise.reject(new Error("No."));
      }

      sent.push(btoa(String.fromCodePoint(...transaction)));

      return Promise.resolve(silent ? [] : [{ signature: SIGNATURE }]);
    },
  };

  const features: StandardWallet["features"] = {
    "solana:signMessage": {
      signMessage: ({ message }) => {
        if (refuses) {
          return Promise.reject(new Error("No."));
        }

        signed.push(new TextDecoder().decode(message));

        return Promise.resolve(silent ? [] : [{ signature: SIGNATURE }]);
      },
    },
    "standard:connect": { connect: () => Promise.resolve({ accounts }) },
  };

  return {
    sent,
    signed,
    wallet: {
      chains: ["solana:mainnet"],
      features: sends
        ? { ...features, "solana:signAndSendTransaction": send }
        : features,
      name,
    },
  };
};

/** What a wallet puts itself forward to. */
interface Desk {
  register: (...wallets: StandardWallet[]) => () => void;
}

/** Has a wallet put itself forward, and gives the way for it to go again. */
export const putForward = async (
  wallet: StandardWallet
): Promise<() => void> => {
  const ways: (() => void)[] = [];

  await act(() => {
    window.dispatchEvent(
      new CustomEvent("wallet-standard:register-wallet", {
        detail: (desk: Desk) => {
          ways.push(desk.register(wallet));
        },
      })
    );
  });

  return () => {
    for (const leave of ways) {
      leave();
    }
  };
};
