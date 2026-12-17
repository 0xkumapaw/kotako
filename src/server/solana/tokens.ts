import type { Instruction } from "./transaction.ts";
import { U64_BYTES, littleEndian } from "./transaction.ts";

/**
 * The little of Solana's coins that a burn needs. There are two programs
 * that keep coins, an older and a newer, and both are told to burn in the
 * same way.
 */

/** The programs that keep coins. */
export const COIN_PROGRAMS = [
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
] as const;

/** The program that does nothing but write some words down. */
export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/** What a coin's program is told, to burn some and check how it is counted. */
const BURN_CHECKED = 15;

/** Some of a coin to be burned, out of one account of it. */
export interface Burning {
  /** The program that keeps the coin. */
  program: string;
  mint: string;
  /** The account they are burned out of, and the wallet it is. */
  account: string;
  wallet: string;
  /** How many, in the smallest parts of the coin there are. */
  parts: bigint;
  /** How many places after the point the coin is counted to. */
  decimals: number;
}

/** Burns some of a coin. The wallet that has it signs for it. */
export const burnCoins = ({
  account,
  decimals,
  mint,
  parts,
  program,
  wallet,
}: Burning): Instruction => ({
  accounts: [
    { address: account, changed: true, signs: false },
    { address: mint, changed: true, signs: false },
    { address: wallet, changed: false, signs: true },
  ],
  data: Uint8Array.of(
    BURN_CHECKED,
    ...littleEndian(parts, U64_BYTES),
    decimals
  ),
  program,
});

/** Writes some words down beside whatever else is done. */
export const writeMemo = (words: string): Instruction => ({
  accounts: [],
  data: new TextEncoder().encode(words),
  program: MEMO_PROGRAM,
});
