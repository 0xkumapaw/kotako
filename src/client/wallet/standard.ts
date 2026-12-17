import { encodeBase58 } from "../../server/solana/base58.ts";
import { keep, kept } from "../kept.ts";

/**
 * The wallets in the visitor's browser, found by the Wallet Standard, which
 * is how every wallet for Solana makes itself known to a page: the page says
 * it is ready, and each wallet puts itself forward. It is a few lines, so it
 * is written out here and not brought in.
 *
 * Two things are asked of a wallet. One is that it sign some words, which
 * shows whose it is and moves nothing. The other is asked only of a holder
 * who has said they want to plant something: that it sign and send a burn
 * the reef made ready, which the wallet shows its owner first.
 */

const CONNECT = "standard:connect";
const SIGN = "solana:signMessage";
const SEND = "solana:signAndSendTransaction";
const SOLANA = "solana:";

/** The one Solana the reef's coin is on. */
const CHAIN = "solana:mainnet";

const REGISTER = "wallet-standard:register-wallet";
const READY = "wallet-standard:app-ready";

/** One account of a wallet, which the wallet is handed back to sign with. */
export interface WalletAccount {
  readonly address: string;
}

/** A wallet as it puts itself forward, as far as it is used here. */
export interface StandardWallet {
  readonly name: string;
  readonly chains: readonly string[];
  readonly features: {
    readonly [CONNECT]?: {
      connect: () => Promise<{ accounts: readonly WalletAccount[] }>;
    };
    readonly [SIGN]?: {
      signMessage: (asked: {
        account: WalletAccount;
        message: Uint8Array;
      }) => Promise<readonly { signature: Uint8Array }[]>;
    };
    readonly [SEND]?: {
      signAndSendTransaction: (asked: {
        account: WalletAccount;
        chain: string;
        transaction: Uint8Array;
      }) => Promise<readonly { signature: Uint8Array }[]>;
    };
  };
}

/** What a wallet is given to put itself forward with. */
interface Desk {
  register: (...wallets: StandardWallet[]) => () => void;
}

/** Whether a wallet is one for Solana that can sign words. */
const canSign = ({ chains, features }: StandardWallet): boolean =>
  features[CONNECT] !== undefined &&
  features[SIGN] !== undefined &&
  chains.some((chain) => chain.startsWith(SOLANA));

/**
 * Asks the browser's wallets to put themselves forward, and says which there
 * are each time one does. Gives back a way to stop listening.
 */
export const listenForWallets = (
  tell: (wallets: readonly StandardWallet[]) => void
): (() => void) => {
  const found = new Set<StandardWallet>();

  const desk: Desk = {
    register: (...wallets) => {
      for (const wallet of wallets.filter(canSign)) {
        found.add(wallet);
      }

      tell([...found]);

      return () => {
        for (const wallet of wallets) {
          found.delete(wallet);
        }

        tell([...found]);
      };
    },
  };

  const onRegister = (event: Event): void => {
    // SAFETY: the standard has each wallet send this event with a function
    // that takes the desk, and nothing but a wallet sends it.
    const { detail } = event as CustomEvent<((to: Desk) => void) | null>;
    detail?.(desk);
  };

  window.addEventListener(REGISTER, onRegister);
  window.dispatchEvent(new CustomEvent(READY, { detail: desk }));

  return () => {
    window.removeEventListener(REGISTER, onRegister);
  };
};

/** The account a wallet lets the page see, which the wallet asks its owner about. */
export const openWallet = async (
  wallet: StandardWallet
): Promise<WalletAccount | null> => {
  const opened = await wallet.features[CONNECT]?.connect();

  return opened?.accounts[0] ?? null;
};

/** Has a wallet sign some words, and gives the signature in base 58. */
export const signWords = async (
  wallet: StandardWallet,
  account: WalletAccount,
  words: string
): Promise<string | null> => {
  const signed = await wallet.features[SIGN]?.signMessage({
    account,
    message: new TextEncoder().encode(words),
  });

  const signature = signed?.[0]?.signature;

  return signature === undefined ? null : encodeBase58(signature);
};

/** What the name of the wallet a holder last signed with is kept as. */
const KEPT_AS = "kotako.wallet";

/** Keeps which wallet a holder signs with, so that it is the one asked to burn. */
export const keepWallet = ({ name }: StandardWallet): void => {
  keep(KEPT_AS, name);
};

/** What came of asking a wallet to send something. */
export type SentBy = "sent" | "refused" | "elsewhere" | "unable";

/** Bytes written in base 64. */
const bytesIn = (wire: string): Uint8Array =>
  Uint8Array.from(atob(wire), (letter) => letter.codePointAt(0) ?? 0);

/**
 * Has a holder's wallet sign and send a transaction, given whole in base 64.
 * It is asked of the wallet they signed with, and of the very account the
 * transaction is for: where the wallet does not show that one, nothing is.
 */
export const sendFrom = async (
  wallets: readonly StandardWallet[],
  address: string,
  wire: string
): Promise<SentBy> => {
  const name = kept(KEPT_AS);
  const wallet = wallets.find((each) => each.name === name) ?? wallets[0];
  const send = wallet?.features[SEND];

  if (wallet === undefined || send === undefined) {
    return "unable";
  }

  try {
    const opened = await wallet.features[CONNECT]?.connect();

    const account = opened?.accounts.find((each) => each.address === address);

    if (account === undefined) {
      return "elsewhere";
    }

    const sent = await send.signAndSendTransaction({
      account,
      chain: CHAIN,
      transaction: bytesIn(wire),
    });

    return sent.length > 0 ? "sent" : "refused";
  } catch {
    return "refused";
  }
};
