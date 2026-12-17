import { encodeBase58 } from "../../server/solana/base58.ts";

/**
 * The wallets in the visitor's browser, found by the Wallet Standard, which
 * is how every wallet for Solana makes itself known to a page: the page says
 * it is ready, and each wallet puts itself forward. It is a few lines, so it
 * is written out here and not brought in.
 *
 * The one thing asked of a wallet is that it sign some words. A page can ask
 * a wallet for a transaction too, and nothing here does.
 */

const CONNECT = "standard:connect";
const SIGN = "solana:signMessage";
const SOLANA = "solana:";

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
