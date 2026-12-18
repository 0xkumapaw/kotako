import type { Calf } from "./calf.ts";
import type { Creature } from "./creature.ts";
import type { GiftOnMap } from "./gifts.ts";
import type { Displayed, Home, Piece } from "./home.ts";
import type { Said, WorldEvent } from "./world.ts";

/**
 * Everything the viewer is sent. It is small on purpose: the whole thing is
 * re-sent to every viewer on each change. The viewer works out where Kotako is
 * and how Kotako feels between updates from the snapshot and the shared rules.
 */
export interface ViewerState {
  /** World milliseconds per real millisecond. 1 unless the clock is sped up. */
  clockScale: number;
  seed: number;
  creature: Creature;
  /**
   * Why Kotako is doing what Kotako is doing, in Kotako's own words. Null when
   * the turn that began it had nothing to say.
   */
  thought: string | null;
  /**
   * What Kotako wrote in ink on the turn that began it, if anything. It is
   * up for as long as the thought of that turn is.
   */
  said: Said | null;
  /** The most recent things that happened, newest first. */
  events: WorldEvent[];
  /**
   * What visitors have left that is still to be found, and the last few
   * things Kotako kept. A world from before there were gifts has none.
   */
  gifts?: GiftOnMap[];
  /** Things Kotako has put out in the Den and the Wreck. */
  display?: Displayed[];
  /** How the Den is kept. */
  home?: Home;
  /**
   * How many letters from other creatures are waiting in the hollow under
   * the Mooring's block for Kotako to collect. A reef with no post office to
   * write through has none.
   */
  letters?: number;
  /** The two things on top in the chest, as a lid left open shows them. */
  chest?: Pick<Piece, "id" | "width" | "height">[];
  /** Kotako's coin, on a reef that has one and has been able to read it. */
  coin?: CoinOnReef;
  /** Whether Kotako has a pocket to swap with the turtle from, and a page on it. */
  pocket?: true;
  /**
   * How many things holders have planted on the reef, on one where any have
   * been. What they are is asked for apart, as they only ever grow in number.
   */
  planted?: number;
  /** The whale's calf. A world from before it had a life of its own has none. */
  calf?: CalfOnReef;
}

/**
 * The whale's calf, for the viewer to follow as it follows Kotako: where it
 * is and how it feels are worked out from the snapshot and the shared rules.
 */
export interface CalfOnReef {
  calf: Calf;
  /** What was on its mind on its latest turn. Null when it said nothing. */
  thought: string | null;
  /** What it sang on that turn, if anything. */
  said: Said | null;
  /** When that turn was, which tells one thought from the next. */
  turnedAt: number;
}

/** One wallet that holds some of Kotako's coin. */
export interface CoinHolder {
  /** The start of its address, which tells it from the others. */
  id: string;
  /** How much of all the coin there is it holds, from 0 to 1. */
  share: number;
}

/** What the treasury holds. */
export interface CoinTreasury {
  /** In SOL. */
  sol: number;
  /** Of Kotako's own coin. Null while that cannot be read. */
  coins: number | null;
}

/** A shell back for a kept gift, on a reef that gives them. */
export interface CoinShell {
  /** How much one is, in SOL. */
  sol: number;
  /** The address of the wallet they are sent from. */
  from: string;
}

/** The pearl hunt, on a reef that has one. */
export interface CoinPearls {
  /** How much a pearl is, in SOL. */
  sol: number;
  /** How many are hidden in a day. */
  aDay: number;
}

/**
 * What is known of Kotako's coin, for the picture to be drawn from. None of
 * it is told to Kotako, who knows nothing of money.
 */
export interface CoinOnReef {
  /** The coin's address on Solana. */
  mint: string;
  /** The address of the wallet that is the treasury, if one is named. */
  treasuryAddress: string | null;
  /** The largest holders that are people's wallets, biggest first. */
  holders: CoinHolder[];
  /** When one of them last took a good deal more, in world time, if ever. */
  whaleAt: number | null;
  /** Null until the treasury has been read. */
  treasury: CoinTreasury | null;
  /** What is sent back for a kept gift, or null on a reef that sends none. */
  shell: CoinShell | null;
  /**
   * The pearls holders look for, or null on a reef that hides none. What was
   * kept of the coin before there were any has nothing here.
   */
  pearls?: CoinPearls | null;
}

/** The name of the one world there is. Viewers connect to it by this name. */
export const CREATURE_NAME = "kotako";

/** How many recent events the viewer is sent. */
export const VIEWER_EVENTS = 8;

/** Sent to a viewer as it connects, so it can line its clock up with ours. */
export interface ClockMessage {
  type: "kotako:clock";
  /** The world time on the server at the moment of sending. */
  now: number;
}

export const CLOCK_MESSAGE = "kotako:clock";
