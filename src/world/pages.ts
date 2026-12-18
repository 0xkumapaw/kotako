import type { GiftFate, GiftKind } from "./gifts.ts";
import type { Mount, Piece, Spot } from "./home.ts";
import type { PlaceId } from "./map.ts";
import type { PlantKind, PlantOnReef } from "./plants.ts";
import type { WorldEventKind } from "./world.ts";

/**
 * What the pages beside the map are sent: the diary, what Kotako remembers,
 * what Kotako has made, who Kotako is, and what visitors have left. Each is
 * asked for when its page is opened.
 */

/**
 * Something a thought had Kotako start on: a thing to look up on the old
 * computer, or a thing to make at the workbench.
 */
export interface Errand {
  kind: "browse" | "make";
  /** What it was, in Kotako's own words. */
  words: string;
}

/** Whose diary a page is from: Kotako's, or the whale's calf's. */
export const RESIDENTS = ["kotako", "calf"] as const;

export type Resident = (typeof RESIDENTS)[number];

/**
 * One line of a day: a thought of Kotako's, or something that happened. The
 * calf's diary is made of the same lines, with the water it was in for a
 * place.
 */
export interface DiaryEntry {
  at: number;
  kind: "thought" | WorldEventKind;
  text: string;
  /** Where Kotako was when Kotako thought it. Null for something that happened. */
  place: string | null;
  /** How Kotako felt then, from -1 to 1. Null for something that happened. */
  mood: number | null;
  /**
   * The page it is about: the one read, for something Kotako read on the web,
   * and the gallery, for something Kotako made.
   */
  link: string | null;
  /**
   * What the thought had Kotako sit down to look up, or set to work on. Null
   * for a thought that led to neither, and for something that happened.
   */
  errand: Errand | null;
}

export interface DiaryPage {
  /** The day of Kotako's life these lines are from. */
  day: number;
  /** The day it is now. */
  today: number;
  /** Oldest first. */
  entries: DiaryEntry[];
}

/** A line Kotako has added to who Kotako is, or to what Kotako knows. */
export interface NoteView {
  text: string;
  /** The day Kotako added it. */
  madeOn: number;
}

/** A question Kotako has asked and not settled, and how far along it is. */
export interface WonderView {
  /** The question, as Kotako asked it. */
  text: string;
  /**
   * Asked once, come back to on another day, or come to with a view that is
   * being tried against the days.
   */
  stage: "passing" | "carried" | "leaning";
  /** What Kotako thinks about it so far, once Kotako thinks anything. */
  view: string | null;
  /** The day Kotako first asked it. */
  askedOn: number;
}

/** Something Kotako has come to think, and the question it began as. */
export interface SettledView {
  text: string;
  about: string;
  /** The day Kotako came to think so. */
  heldSince: number;
}

/** Something Kotako has been curious about. */
export interface CuriousView {
  /** A word or two. */
  subject: string;
  /** Whether it is one Kotako keeps coming back to. */
  lasting: boolean;
}

export interface BrainPage {
  /** The persona Kotako began with, which never changes. */
  persona: string;
  /** What Kotako has been curious about, the keenest today first. */
  curious: CuriousView[];
  /** How Kotako has changed since. */
  traits: NoteView[];
  /** What Kotako has worked out. */
  skills: NoteView[];
  /** What Kotako wonders about, the ones furthest along first. */
  wonders: WonderView[];
  /** What Kotako has come to think. */
  views: SettledView[];
}

export interface MemoryView {
  id: string;
  /** A recent memory, which fades in days, or a lasting one. */
  tier: "short" | "long";
  text: string;
  /** How firmly it is held today, from 0 to 1. */
  strength: number;
  madeOn: number;
  /** On how many days it has come to mind. */
  recalls: number;
}

export interface MemoriesPage {
  today: number;
  /** How many memories of each kind there is room for. */
  slots: { short: number; long: number };
  /** Firmest first. */
  memories: MemoryView[];
}

/** Something a visitor left that Kotako kept, as anyone may see it. */
export interface KeptGift {
  id: string;
  /** The name the visitor goes by. */
  from: string;
  kind: GiftKind;
  /** What a note says. Null for a picture. */
  note: string | null;
  /** What a picture shows, in a line. Null for a note. */
  caption: string | null;
  /** Where Kotako found it. */
  place: PlaceId;
  /** The day of Kotako's life it was found on. */
  day: number;
  at: number;
}

export interface GiftsPage {
  /** Whether anything can be left at the moment. */
  open: boolean;
  /** The public key for the check that a visitor is a person, when open. */
  siteKey: string | null;
  /** How many gifts are on the doorstep, for Kotako to take out. */
  waiting: number;
  /** Newest first. */
  kept: KeptGift[];
  /**
   * How much SOL is sent back for a kept gift, to an address given with
   * it. Null, or left out, on a reef that sends none.
   */
  shell?: number | null;
}

/** One of a visitor's own gifts, as only that visitor is shown it. */
export interface OwnGift {
  id: string;
  kind: GiftKind;
  /**
   * Where the doorstep stands. Null for one that was turned away at the
   * door.
   */
  place: PlaceId | null;
  /** When it was left, in real time. */
  leftAt: number;
  /** What became of it, once Kotako has come across it. Null until then. */
  fate: GiftFate | null;
  /**
   * The shell sent back for it, if one is. It is left out for a gift that
   * has none, and until the visitor has been told what became of the gift.
   */
  shell?: OwnShell;
}

/**
 * A shell sent back for a gift Kotako kept: a little SOL, to the address
 * the visitor gave with it.
 */
export interface OwnShell {
  /** How much, in SOL. */
  sol: number;
  /**
   * Where it has got to: still to be sent, on its way, there, or not sent
   * after all.
   */
  state: "owed" | "sent" | "landed" | "failed";
  /** The name it goes by on Solana, once it has been sent. */
  signature: string | null;
}

export interface OwnGiftsPage {
  /** Newest first. */
  gifts: OwnGift[];
  /** How many more things this visitor may leave today. */
  left: number;
}

/**
 * Why something could not be left: gifts are closed, the visitor has left
 * all they may today, the reef has all it can hold, there was nothing in
 * it, the picture could not be used, it did not pass the check for what is
 * fit, the check that the visitor is a person did not pass, or the
 * address given for a shell is not a wallet's.
 */
export type GiftRefusal =
  | "closed"
  | "limit"
  | "full"
  | "empty"
  | "picture"
  | "unfit"
  | "person"
  | "wallet";

export type GiftAnswer =
  | { ok: true; gift: OwnGift }
  | { ok: false; why: GiftRefusal };

/** One thing Kotako made at the workbench, as it is shown to anyone. */
export interface MadeThing extends Piece {
  /** Where the thing is now. Its picture stays in the gallery either way. */
  spot: Spot | "stored" | "discarded";
  /** How it is set up, while it is out. */
  mount?: Mount;
  /** The day of Kotako's life it was set out, if that is known. */
  since?: number;
  /** How many days it has been out since then. */
  daysHere?: number;
  /** What Kotako set out to make, in Kotako's own words. */
  what: string;
  /** The world time it was finished. */
  at: number;
  day: number;
}

export interface GalleryPage {
  /** The latest things and any older ones still out, newest first. */
  things: MadeThing[];
  /** How many things Kotako has made in all, which may be more than those. */
  total: number;
}

/** One shell the reef sent, for a kept gift or a found pearl, as anyone may see it. */
export interface SentShell {
  /** The name it goes by on Solana, which is the way to look it up. */
  signature: string;
  /** How much it was, in SOL. */
  sol: number;
  /**
   * The day its gift was kept or its pearl was found, in real time: the
   * midnight, UTC, that the day began at. The hour is left out.
   */
  day: number;
  /** Whether it was for a pearl a holder found, and not for a kept gift. */
  pearl: boolean;
}

/** The reef's own record of the shells it has sent. */
export interface ShellsPage {
  /** The latest shells that landed, newest first. */
  shells: SentShell[];
  /** How many have landed in all, which may be more than those. */
  total: number;
  /** How much SOL they come to, all together. */
  sol: number;
}

/** One burn, with what it planted, as anyone may see it. */
export interface Burn extends PlantOnReef {
  /** The name it goes by on Solana, which is the way to look it up. */
  signature: string;
  /** How many coins were burned. */
  coins: number;
  /** The midnight, UTC, that its day began at, in real time. */
  day: number;
}

/** What holders have planted on the reef, and what may be planted now. */
export interface PlantsPage {
  /** Whether anything can be planted on this reef just now. */
  open: boolean;
  /** Everything planted, oldest first. */
  plants: PlantOnReef[];
  /** How many more of each kind there is room for. */
  left: Record<PlantKind, number>;
  /** The latest burns, newest first. */
  burns: Burn[];
  /** How many coins have been burned for what is planted, in all. */
  burned: number;
}

/** A shell of the turtle's as anyone may see it: what Kotako calls it, and what it is. */
export interface ShellNamed {
  /** What Kotako knows it as. Its own name is never told to Kotako. */
  shell: string;
  /** Its ticker, where that is plain enough to show. */
  symbol: string | null;
  /** The coin's address on Solana, which is the way to look it up. */
  mint: string;
}

/** A shell Kotako holds. */
export interface HeldShell extends ShellNamed {
  /** What was given for it in all, in SOL. */
  cost: number;
  /** What it was worth when it was last priced, in SOL. */
  worth: number;
  /** How far under what was given the turtle takes it back, in percent. */
  floor: number;
  /** How far over what was given is enough, in percent. */
  target: number;
  /** When it was first bought, in real time. */
  boughtAt: number;
}

/** One swap with the turtle that is over, whichever way it went. */
export interface PocketTrade extends ShellNamed {
  id: number;
  side: "buy" | "sell";
  /** Whether Kotako asked for it, or a floor or a target was reached. */
  cause: "asked" | "floor" | "target";
  /** Why, in Kotako's own words. Null for one the turtle made unasked. */
  why: string | null;
  /** When it was over, in real time. */
  at: number;
  /** Whether anything changed hands. */
  made: boolean;
  /** The SOL given for a buy or got for a sale. Null if it was not made. */
  sol: number | null;
  /** How many of the coin changed hands. */
  coins: number | null;
  /** For a sale, what the shell had cost, in SOL. */
  cost: number | null;
  /** For a buy, the floor and the target Kotako set, in percent. */
  floor: number | null;
  target: number | null;
  /** Whether it was made for practice, with nothing really swapped. */
  practice: boolean;
  /** The name a real swap goes by on Solana. */
  signature: string | null;
}

/** Kotako's pocket, and every swap it has made, for anyone to read. */
export interface PocketPage {
  /** Whether the swaps are for practice, with nothing really swapped. */
  practice: boolean;
  /** What the pocket began with, in SOL. */
  seed: number;
  /** The SOL that is in no shell. */
  sol: number;
  /** Everything the pocket comes to now, in SOL. */
  worth: number;
  /** What every shell sold came to over what it cost, in SOL. */
  realised: number;
  /** What the shells held are worth over what they cost, in SOL. */
  open: number;
  /** How many shells were sold for more than they cost, and for less. */
  wins: number;
  losses: number;
  /** How many swaps have been made in all. */
  made: number;
  held: HeldShell[];
  /** What the turtle carries just now. */
  carried: ShellNamed[];
  /** The latest swaps, newest first. */
  trades: PocketTrade[];
  /** What the pocket has come to over time, in SOL, oldest first. */
  line: { at: number; worth: number }[];
}
