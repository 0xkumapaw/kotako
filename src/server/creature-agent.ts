import Anthropic from "@anthropic-ai/sdk";
import { Agent } from "agents";
import type { Connection, ConnectionContext, WSMessage } from "agents";

import type { Action } from "../world/actions.ts";
import { TRADE_KEY, rouse, writtenFor } from "../world/actions.ts";
import { WRITE_SECONDS } from "../world/activities.ts";
import type {
  AdminGifts,
  AdminPage,
  Busy,
  GiftRemoval,
  HappeningAnswer,
  LookBack,
  MailSeen,
  TestTold,
  XConnect,
  XOutcome,
  Unsent,
  XSeen,
} from "../world/admin.ts";
import {
  FAILURES_SHOWN,
  SPEND_DAYS_SHOWN,
  X_CALLBACK,
} from "../world/admin.ts";
import { CALF_NAME, isCalfDown } from "../world/calf.ts";
import {
  DAY_MS,
  MINUTE,
  SECOND,
  dayPhase,
  dayStartAt,
  describeSpan,
  formatClock,
  isLastSleep,
  isSleepTime,
  nextDayAt,
} from "../world/clock.ts";
import {
  advanceCreature,
  dayBeganAt,
  dayNumber,
  poseAt,
} from "../world/creature.ts";
import { describeArrival, describeDoing } from "../world/describe.ts";
import { energyOf, moodOf } from "../world/feelings.ts";
import {
  FISH_MESSAGE,
  GLASS_PER_DAY,
  YOU_MESSAGE,
  fishAt,
  isNearKotako,
  lookOf,
  nameOfFish,
} from "../world/fish.ts";
import type {
  FishLook,
  FishMessage,
  VisitorFish,
  YouMessage,
} from "../world/fish.ts";
import type { GiftKind } from "../world/gifts.ts";
import {
  GIFTS_PER_ADDRESS,
  GIFTS_PER_VISITOR,
  TRIES_PER_ADDRESS,
  TRIES_PER_VISITOR,
  GIFTS_SHOWN,
  GIFTS_WAITING,
  DOORSTEP_PLACE,
  PICTURE_TYPE,
  atDoorstep,
  isAwake,
  tidyName,
  tidyNote,
} from "../world/gifts.ts";
import { WALLET_MESSAGE, seenOf } from "../world/holder.ts";
import type { WalletAsk, WalletMessage, WornHolder } from "../world/holder.ts";
import { spotsAt } from "../world/home.ts";
import { LETTERS_PER_DAY, atPost } from "../world/letters.ts";
import { MADE_RECALLED, MADE_TYPE } from "../world/made.ts";
import type { Point } from "../world/map.ts";
import type {
  BrainPage,
  DiaryPage,
  GalleryPage,
  GiftAnswer,
  GiftRefusal,
  GiftsPage,
  MemoriesPage,
  OwnGiftsPage,
  Resident,
  PlantsPage,
  PocketPage,
  ShellsPage,
} from "../world/pages.ts";
import type { Standing } from "../world/pearl.ts";
import { BURNS, PLANT_MESSAGE, bedAt, placeNear } from "../world/plants.ts";
import type { PlantAsk, PlantKind, PlantMessage } from "../world/plants.ts";
import {
  POSTS_PER_DAY,
  postReadyAt,
  REPLIES_PER_DAY,
  sameHandle,
  tidyHandle,
} from "../world/posts.ts";
import type { ClockMessage, ViewerState } from "../world/viewer.ts";
import { CLOCK_MESSAGE, VIEWER_EVENTS } from "../world/viewer.ts";
import { FLOOR_MOST, TARGET_MOST, TRADE_PLACE } from "../world/wares.ts";
import { weatherAt } from "../world/weather.ts";
import type { World, WorldEvent } from "../world/world.ts";
import { advanceWorld, createWorld } from "../world/world.ts";
import { happening, spendDays, tidyHappening } from "./admin.ts";
import {
  REAL_DAY_MS,
  readBudget,
  restUntil,
  spendingDayStart,
} from "./budget.ts";
import type { CalfMade, CalfState, CalfTurned } from "./calf-loop.ts";
import {
  applyCalfTurn,
  calfTurnDue,
  createCalfState,
  hearKotako,
  standInCalfAction,
  takeCalfNews,
  tendCalf,
} from "./calf-loop.ts";
import type { ClockAnchor } from "./clock-anchor.ts";
import { anchorFor, readClock } from "./clock-anchor.ts";
import {
  clearPaused,
  latestTurns,
  pausedSince,
  pruneTurns,
  saveTold,
  setPaused,
  spendSince,
  spentEver,
  toldOf,
} from "./db/admin.ts";
import type { Song } from "./db/calf.ts";
import {
  appendCalfEvents,
  calfEventsBetween,
  calfLinesOn,
  calfTalk,
  calfThoughtsOn,
  calfTurnsOn,
  endCalfLine,
  lastCalfThoughts,
  logCalfTurn,
  markSongTold,
  queueCalfLine,
  untoldSongs,
  waitingCalfLines,
} from "./db/calf.ts";
import {
  glassLeftBy,
  markDoingsTold,
  noteDoing,
  pruneDoings,
  untoldDoings,
} from "./db/fish.ts";
import {
  abandonJudging,
  addGift,
  addRefused,
  beginJudging,
  emptyDoorstep,
  endJudging,
  forgetPicture,
  forgetSources,
  giftById,
  giftCount,
  giftsOf,
  giftsOnMap,
  inDoorstep,
  keptGifts,
  latestGifts,
  leftBy,
  leftFrom,
  markGiftTold,
  toldBefore,
  triedBy,
  triedFrom,
  nextToLookAt,
  removeGift,
  wasTurnedAway,
  shownPicture,
  toldOfGift,
  turnAway,
  unseenCount,
  unshownPictures,
  untoldGifts,
} from "./db/gifts.ts";
import {
  forgetHeld,
  loadHeld,
  markHeldAsked,
  markHeldSeen,
  nextHeld,
  saveHeld,
} from "./db/holders.ts";
import type { Arrived, Queued as QueuedLetter } from "./db/mail.ts";
import {
  abandonLooking,
  abandonPosting,
  beginLooking,
  beginPosting,
  endLooking,
  endPosting,
  forgetLetters,
  lapseLetters,
  lastWrittenTo,
  lettersHeld,
  lettersLookedAtFrom,
  lettersLookedAtSince,
  lettersTakenSince,
  lettersWaiting,
  lettersWrittenOn,
  markLetterRead,
  markPostedTold,
  nextLetter,
  nextLetterOut,
  queueLetter,
  takeLetter,
  unansweredLetters,
  untoldPosted,
  waitingLetters,
} from "./db/mail.ts";
import type { MakeEnd } from "./db/makes.ts";
import {
  beginMake,
  endMake,
  chestLid,
  inBox,
  madeCount,
  madeThings,
  madeTitles,
  markMakeTold,
  nextMake,
  putAway,
  queueMake,
  shownMade,
  thingMadeOn,
  untoldMakes,
} from "./db/makes.ts";
import {
  hadBy,
  keepHidden,
  pearlsOut,
  prunePearls,
  takePearl,
} from "./db/pearls.ts";
import {
  coinsBurned,
  countPlants,
  endOrder,
  forgetUnready,
  isPlanted,
  latestBurns,
  mayHaveBurned,
  nextOrder,
  ordersOf,
  plantsOn,
  readyOrder,
  roomOn,
  savePlant,
  takeOrder,
} from "./db/plants.ts";
import type { OrderRow } from "./db/plants.ts";
import {
  dropTrade,
  endTrade,
  latestTrades,
  markTradeTold,
  noteWorth,
  queueTrade,
  tradeTotals,
  tradesAskedOn,
  untoldTrades,
  waitingTrades,
  worthLine,
} from "./db/pocket.ts";
import {
  endShell,
  forgetWallet,
  landedShells,
  lamportsOwed,
  landedTotals,
  lapseShells,
  markShellSent,
  nextShell,
  noteShellTrouble,
  oweShell,
  takeBackShell,
  walletOfGift,
} from "./db/shells.ts";
import type { ShellRow } from "./db/shells.ts";
import {
  abandonReads,
  abandonSleeps,
  appendEvents,
  beginRead,
  beginSleep,
  countCheck,
  endRead,
  endSleep,
  eventsBetween,
  findAction,
  loadClock,
  loadLoop,
  loadMemory,
  loadQuestions,
  loadFixtures,
  loadMind,
  loadPocket,
  loadSeal,
  loadWorld,
  loadCoin,
  loadMail,
  loadX,
  logThought,
  logTurn,
  migrate,
  missedDay,
  recentEvents,
  recordAction,
  saveClock,
  saveLoop,
  saveMemory,
  saveQuestions,
  saveFixtures,
  saveMind,
  savePocket,
  saveSeal,
  saveWorld,
  saveCoin,
  saveMail,
  saveX,
  loadInterests,
  markTold,
  nextRead,
  queueRead,
  saveInterests,
  settleTurn,
  snapshotMemory,
  spentSince,
  loadCalf,
  saveCalf,
  thoughtsOn,
  untoldReads,
} from "./db/store.ts";
import type { Looked } from "./db/store.ts";
import type { Mention, Queued } from "./db/x.ts";
import {
  KEPT_BACK,
  abandonPosts,
  abandonWeighing,
  beginPost,
  canAnswer,
  beginWeighing,
  endPost,
  endWeighing,
  forgetMentions,
  hush,
  isQuiet,
  lapseMentions,
  markMentionTold,
  markPostTold,
  mentionFrom,
  mentionsHeld,
  mentionsReadSince,
  nextMention,
  nextPost,
  queuePost,
  takeMention,
  takenInFrom,
  untoldMentions,
  untoldPosts,
  waitingMentions,
  unsentSince,
  writtenOn,
} from "./db/x.ts";
import { DEEPSEEK_PRICES } from "./deepseek.ts";
import { diaryOf } from "./diary.ts";
import type { Reef, Seat } from "./fishes.ts";
import {
  answerAsk,
  describeDoings,
  isWords,
  newsOfGlass,
  readAsk,
} from "./fishes.ts";
import type { Found } from "./gifts.ts";
import {
  adminView,
  keptView,
  newsOfGifts,
  ownView,
  pictureKey,
  pictureUrl,
  withoutNews,
} from "./gifts.ts";
import type { LoopState, Step } from "./heartbeat.ts";
import { beat, createLoop, isGiftNews } from "./heartbeat.ts";
import {
  HELD_FRESH_MS,
  HELD_KEPT_MS,
  HELD_SIGNED_MS,
  SWEEP_REST_MS,
  WALLET_REST_MS,
  colouredBy,
  hasSigned,
  heldAfterBurn,
  holderFrom,
  openPass,
  passFor,
  readWalletAsk,
  settleHeld,
  tellEmpty,
} from "./holders.ts";
import { findBurn, prepareBurn } from "./jobs/burn.ts";
import type { BurnReady } from "./jobs/burn.ts";
import type { CalfMind, CalfSeen } from "./jobs/calf.ts";
import {
  CALF_TALK_SHOWN,
  CALF_THOUGHTS_SHOWN,
  checkCalfTurn,
  createCalfMind,
} from "./jobs/calf.ts";
import {
  COIN_EVERY_MS,
  createRpc,
  coinsHeldBy,
  lookAtCoin,
  readCoinSettings,
} from "./jobs/coin.ts";
import type { CoinSettings, Send } from "./jobs/coin.ts";
import type { Judge, Judged } from "./jobs/gifts.ts";
import { createJudge, fitJudged } from "./jobs/gifts.ts";
import type { Checked, Maker } from "./jobs/maker.ts";
import { createMaker, fitMade } from "./jobs/maker.ts";
import type { AskMarket } from "./jobs/market.ts";
import {
  MARKET_GAP_MS,
  SOL_MINT,
  createMarket,
  readPrices,
} from "./jobs/market.ts";
import type { Reader } from "./jobs/reader.ts";
import { createReader, fitReading } from "./jobs/reader.ts";
import { scan } from "./jobs/scan.ts";
import {
  LAMPORTS_A_SOL,
  LAMPORTS_KEPT,
  SHELLS_EVERY_MS,
  SHELLS_SHOWN,
  SHELL_KEPT_MS,
  SHELL_TRIES,
  fateOfShell,
  lamportsOf,
  ledgerOf,
  prepareShell,
  purseHolds,
  purseFor,
  readShellSettings,
  sendShell,
} from "./jobs/shell.ts";
import type { Purse, ShellSettings } from "./jobs/shell.ts";
import type { Sleeper } from "./jobs/sleep.ts";
import { composeDay, createSleeper, fitOnly } from "./jobs/sleep.ts";
import type { Fill } from "./jobs/swap.ts";
import { practiseBuy, practiseSale } from "./jobs/swap.ts";
import { networkFrom } from "./limits.ts";
import type { Dropped as DroppedLetter, MailSettings } from "./mail.ts";
import {
  LETTERS_HELD,
  LETTERS_KEPT_DAYS,
  LETTERS_PER_WRITER,
  LETTERS_READ_PER_DAY,
  LETTER_ATTEMPTS,
  LETTER_RETRY_MS,
  LETTER_WAITS_MS,
  MAIL_EVERY_MS,
  findCreature,
  isListed,
  nameOf,
  newsOfLetter,
  newsOfPosted,
  othersOn,
  readMailSettings,
  setOutLetter,
  sift as siftLetter,
  threadLink,
} from "./mail.ts";
import type { Making } from "./makes.ts";
import { madeKey, madeView, newsOfMake } from "./makes.ts";
import { remember, wonder } from "./memory/cue.ts";
import {
  feed,
  isLasting,
  keenest,
  lastingOf,
  takenFrom,
} from "./memory/interests.ts";
import { SLOTS, consolidate, strengthOn } from "./memory/memory.ts";
import {
  NO_MUSING,
  carriedOf,
  reflect,
  settledOf,
} from "./memory/questions.ts";
import { PERSONA } from "./mind/brief.ts";
import { PRICES } from "./mind/cost.ts";
import type { Mind, Spend } from "./mind/mind.ts";
import { TurnError } from "./mind/mind.ts";
import type { CheckOptions, Moderate } from "./mind/moderation.ts";
import {
  createModerator,
  createPictureModerator,
  isFitToShow,
} from "./mind/moderation.ts";
import type { Observation } from "./mind/observation.ts";
import { calfSeenFrom } from "./mind/observation.ts";
import { createSessionMind } from "./mind/session-mind.ts";
import type { Fixed } from "./mind/sessions.ts";
import { createFixtures } from "./mind/sessions.ts";
import { createWanderer } from "./mind/wanderer.ts";
import {
  PEARL_KEPT_MS,
  PEARL_LOG_DAYS,
  PURSE_EVERY_MS,
  hidePearls,
  reached,
  readPearlSettings,
  standingOf,
  tellHunt,
  tellStanding,
} from "./pearls.ts";
import type { Chance, Pearl, PearlSettings } from "./pearls.ts";
import { cleanDrawing, cleanPicture } from "./pictures.ts";
import {
  BURNS_SHOWN,
  LOOKED_FOR_MS,
  ORDERS_AT_ONCE,
  PLANT_REFUSALS,
  bedFor,
  burnSeen,
  isPlanting,
  leftIn,
  leftOf,
  readPlantAsk,
  tellFull,
} from "./planting.ts";
import type { PocketSettings, PocketState, TradeRow } from "./pocket.ts";
import {
  PRICES_EVERY_MS,
  SCAN_EVERY_MS,
  TRADES_SHOWN,
  TRADE_KEPT_MS,
  WORTH_EVERY_MS,
  WORTH_SHOWN,
  afterBuy,
  afterSale,
  buyLamports,
  carriedAs,
  exitsDue,
  heldAs,
  nameWares,
  newPocket,
  newsOfTrade,
  pageOf,
  pocketSeen,
  priced,
  readPocketSettings,
  sandDollars,
  tradeToldOf,
  whyNotBuy,
  whyNotSell,
  worthOf,
} from "./pocket.ts";
import type { Ask as AskOffice, Door, Letter, Listed } from "./post/door.ts";
import { collectMail, postLetter, readCreatures } from "./post/door.ts";
import { privateKeyFrom } from "./post/tokens.ts";
import { isWalletAddress } from "./solana/address.ts";
import { clip } from "./text.ts";
import {
  cookieOf,
  markOf,
  newVisitorId,
  openVisitor,
  visitorOf,
} from "./visitors.ts";
import type { Teller, Vitals } from "./watch.ts";
import {
  TEST_LINE,
  WELL,
  describeTrouble,
  tellerFor,
  troubleOf,
} from "./watch.ts";
import type { Ask, Mentioned, Tokens, XAccount, XApp } from "./x-api.ts";
import {
  XError,
  authorizeUrl,
  challengeFor,
  describePicture,
  exchangeCode,
  randomWord,
  readMentions,
  refreshTokens,
  revokeToken,
  sendPost,
  uploadPicture,
  whoAmI,
} from "./x-api.ts";
import type { Dropped, XSettings, XState } from "./x.ts";
import {
  MENTIONS_AFTER_TROUBLE_MS,
  MENTIONS_ASKED,
  MENTIONS_EVERY_MS,
  MENTIONS_KEPT_DAYS,
  MENTIONS_MINIMUM,
  MENTIONS_PER_AUTHOR,
  MENTIONS_READ_PER_DAY,
  MENTIONS_WAITING,
  MENTION_ATTEMPTS,
  MENTION_RETRY_MS,
  MENTION_WAITS_MS,
  SIGN_IN_MS,
  lookBackFrom,
  needsRenewing,
  newsOfMention,
  newsOfPost,
  readXSettings,
  sift,
} from "./x.ts";

/** How often the loop checks whether a heartbeat is due, in seconds. */
/** What is written down when Kotako comes to where the turtle swaps. */
const AT_THE_TURTLE = describeArrival(TRADE_PLACE);

const TICK_SECONDS = 2;

/** How long a fish's id is. */
const FISH_ID_LENGTH = 12;

/** How long after a fish is steered everyone is shown it, in real time. */
const STEERING_SHOWN_MS = 120;

/** How many numbers chance is drawn from. */
const CHANCES = 2 ** 32;

/** How long what a fish did by Kotako is news for, in real time. */
const FISH_NEWS_MS = 30 * 60 * 1000;

/** With the clock sped up for development, check as often as allowed. */
const FAST_TICK_SECONDS = 1;

/** A turn that runs longer than this is given up on. */
const TURN_LIMIT_MS = 25_000;

/** No single request to the model's API may take longer than this. */
const REQUEST_LIMIT_MS = 20_000;

/** How hard the model thinks: the least that was found to behave. */
const MIND_EFFORT = "low";

/** Going over a day is given up on if it takes longer than this. */
const SLEEP_LIMIT_MS = 120_000;
const SLEEP_EFFORT = "low";

/** Looking something up is given up on if it takes longer than this. */
const READ_LIMIT_MS = 30_000;
const READER_EFFORT = "low";

/** A turn of the calf's is given up on if it takes longer than this. */
const CALF_LIMIT_MS = 20_000;

/**
 * How many turns the calf's own mind may be given in one of Kotako's days.
 * A day of its own comes to some three hundred. Past this the calf goes on
 * by the stand-in, which costs nothing.
 */
export const CALF_TURNS_A_DAY = 400;

/**
 * How many lines Kotako may write for the calf in a day of its own. The calf
 * is down for two hours of it, and a line and the wait after it take seven
 * minutes, so this is more than a day can hold: it is there to be a limit
 * that does not rest on the clock.
 */
export const CALF_LINES_A_DAY = 30;

/** How many of the things Kotako has been curious about the mind is told. */
const CURIOUS_SHOWN = 3;

/** How many of the things Kotako keeps coming back to a new session is told. */
const LASTING_SHOWN = 3;

/** How many of the things Kotako is curious about the page of its mind shows. */
const CURIOUS_LISTED = 8;

/** Looking at a gift is given up on if it takes longer than this. */
const JUDGE_LIMIT_MS = 30_000;
const JUDGE_EFFORT = "low";

/** A gift that could not be looked at is tried this many times in all. */
const JUDGE_ATTEMPTS = 3;

/** How long a gift that could not be looked at is left alone, in world time. */
const JUDGE_RETRY_MS = 10 * MINUTE;
const MAKER_EFFORT = "low";

/** Starting on a thing is given up on if it takes longer than this. */
const MAKE_BEGIN_LIMIT_MS = 20_000;

/** How often a thing that is being made is looked in on, in real time. */
const MAKE_CHECK_MS = 5000;

/** One look in on it is given up on if it takes longer than this. */
const MAKE_CHECK_LIMIT_MS = 30_000;

/** A thing that is not made within this long, in real time, is given up on. */
const MAKE_LIMIT_MS = 5 * 60_000;

/**
 * How long a paused Kotako is sent to bed for, in Kotako's time. Resuming ends
 * it sooner, and a pause that outlasts it sends Kotako back to bed.
 */
const PAUSE_REST_MS = 30 * DAY_MS;

/** How many real days of turns the log keeps. */
const TURN_LOG_DAYS = 7;

/** How many of the things Kotako has made the gallery shows. */
const MADE_SHOWN = 60;

/** How many of the things Kotako has kept the gifts page shows. */
const KEPT_SHOWN = 48;

/** How many of their own gifts a visitor is shown. */
const OWN_SHOWN = 12;

/** What is kept of a thing a session made: its words and its picture. */
type Kept = Pick<MakeEnd, "error" | "made" | "picture">;

const nothingMade = (error: string | null): Kept => ({
  error,
  made: null,
  picture: null,
});

/** The checks a gift has to pass before anything of it is stored. */
export interface GiftChecks {
  /** For a note, and the name a visitor goes by. */
  words: Moderate;
  /** For a picture, given as a data URL. */
  picture: Moderate;
}

/** What a visitor is asking to leave, as it came from their browser. */
export interface Offer {
  /** The request's `Cookie` header, which says who the visitor is. */
  cookie: string | null;
  /**
   * The network the request came from, or null where nothing said. It is
   * counted by and never kept: see `#sourceOf`.
   */
  from: string | null;
  name: string;
  kind: GiftKind;
  note: string | null;
  picture: Uint8Array | null;
  /**
   * The address on Solana to send a shell back to, as the visitor wrote
   * it. Empty or left out for none. It is never shown to the judge or to
   * Kotako.
   */
  wallet?: string;
}

/** Who something is left by, as far as the counting of it goes. */
interface Giver {
  /** The visitor's ID from their cookie. */
  visitor: string;
  /** The mark for where it is sent from today, or null where nothing said. */
  source: string | null;
}

/** How many more of a day's gifts may be left, once its tries are counted. */
const stillToLeave = (
  tried: number,
  tries: number,
  left: number,
  gifts: number
): number => (tried >= tries ? 0 : Math.max(0, gifts - left));

/** A visitor's cookie, for a visitor who has not been given one yet. */
interface Sealed {
  /** The value to keep in the cookie, or null if they have one already. */
  sealed: string | null;
}

const refuse = (why: GiftRefusal): GiftAnswer => ({ ok: false, why });

/** What a visitor offered, made tidy and safe to keep. */
interface Tidy {
  kind: GiftKind;
  name: string;
  note: string | null;
  /** A picture with everything but the picture itself taken out. */
  bytes: Uint8Array | null;
}

/** Whether tidying an offer gave the reason it cannot be taken. */
const isRefusal = (tidy: Tidy | GiftRefusal): tidy is GiftRefusal =>
  typeof tidy === "string";

/** Tidies what was offered, or says why it cannot be taken. */
const tidyOffer = (offer: Offer): Tidy | GiftRefusal => {
  const name = tidyName(offer.name);

  if (offer.kind === "note") {
    const note = tidyNote(offer.note ?? "");

    return note === null ? "empty" : { bytes: null, kind: "note", name, note };
  }

  const cleaned = cleanPicture(offer.picture ?? new Uint8Array());

  return cleaned.ok
    ? { bytes: cleaned.bytes, kind: "picture", name, note: null }
    : "picture";
};

/** What Kotako is told, and viewers are shown, when a look is over. */
const newsOf = (looked: Looked, at: number): WorldEvent => {
  const { reading } = looked;

  if (reading !== null) {
    return {
      at,
      kind: "read",
      link: reading.url,
      text: `Kotako read \u201C${reading.title}\u201D on ${reading.site}: ${reading.summary}`,
    };
  }

  return {
    at,
    kind: "read",
    text: looked.ok
      ? `Kotako looked up \u201C${looked.topic}\u201D and found nothing worth reading.`
      : "The panel went dark before Kotako could read anything.",
  };
};

/** A turn of the calf's taken by the stand-in, which thinks nothing. */
const standInTurn = (state: CalfState, at: number): CalfTurned =>
  applyCalfTurn(
    takeCalfNews(state, at),
    {
      action: standInCalfAction(state.calf, at),
      problem: null,
      thought: null,
    },
    at
  );

/** What Kotako is told, and viewers are shown, of a line the calf sang. */
const newsOfCalf = ({ line }: Song, at: number): WorldEvent => ({
  at,
  kind: "calf",
  text: `${CALF_NAME} sang: \u201C${line}\u201D`,
});

/** A day that could not be gone over is tried once more, after a pause. */
const SLEEP_ATTEMPTS = 2;
const SLEEP_RETRY_MS = 60_000;

/**
 * With this little of the day's last sleep left, the day is gone over even
 * if Kotako has not got to bed. The sleep is only half an hour, and something
 * long begun just before it can take the whole of it.
 */
const LAST_CALL_MS = 5 * MINUTE;

/** A day to go over, and the stretch of the reef's time it took up. */
interface Due {
  day: number;
  from: number;
  until: number;
}

const UINT32_RANGE = 4_294_967_296;

/**
 * The header in which the Agents SDK names a child for a connection to be
 * passed to. It sets it itself, after asking `onBeforeSubAgent`, and does not
 * ask again when it finds it already there.
 */
const CHILD_HEADER = "x-cf-agents-subagent-url";

/** Where the jobs beside the mind put a line worth noticing: the logs. */
const warn = (line: string): void => {
  console.warn(line);
};

/** Why something went wrong, in a line. */
const whyOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

/** X turning something down is final. Not being reached at all may pass. */
const isRefused = (cause: unknown): boolean =>
  cause instanceof XError && cause.status >= 400 && cause.status < 500;

/** What stands between the world and X: the real thing, unless a test says. */
const askX: Ask = async (url, init) => await fetch(url, init);

/** The most that is kept of a domain the post office names, in characters. */
const DOMAIN_KEPT = 253;

/** The most that is kept of the post office's reason for turning a letter away. */
const WHY_KEPT = 80;

/** What stands between the world and the post office: the same, unless a test says. */
const askOffice: AskOffice = async (address, asked) =>
  await fetch(address, asked);

/** A swap that was not made, with nothing asked of the market. */
const UNMADE: Fill = { ok: false, trouble: "unmade" };

/**
 * What a swap that was waiting would come to, asked of the market, or why
 * it is not made. A buy of a shell the turtle no longer carries is not
 * made, nor a sale of one Kotako no longer holds, nor any swap that has
 * waited too long. This is practice: nothing is signed or sent.
 */
const fillFor = async (
  ask: AskMarket,
  state: PocketState,
  trade: TradeRow
): Promise<Fill> => {
  const held = state.holdings.find(({ mint }) => mint === trade.mint);
  const carried = state.wares.some(({ mint }) => mint === trade.mint);

  if (Date.now() - trade.real_at > TRADE_KEPT_MS) {
    return UNMADE;
  }

  if (trade.side === "buy") {
    return carried && trade.size !== null
      ? await practiseBuy(
          ask,
          trade.mint,
          Math.min(buyLamports(state, trade.size), state.lamports)
        )
      : UNMADE;
  }

  return held === undefined
    ? UNMADE
    : await practiseSale(ask, trade.mint, held.raw);
};

/** The page of this site that shows Kotako's pocket and its swaps. */
const POCKET_PAGE = "/pocket";

/** Waits a while between one question to the market and the next. */
const pause = async (ms: number): Promise<void> => {
  // oxlint-disable-next-line promise/avoid-new -- a timer has no promise form here.
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

/** A few names as they are said in a sentence. */
const namesIn = (names: readonly string[]): string =>
  new Intl.ListFormat("en", { type: "disjunction" }).format(names);

/**
 * Waits for work that was begun without being waited on, a heartbeat or one
 * of the jobs beside it, then makes room for the next of its kind.
 */
const settle = async (
  work: Promise<void>,
  failed: string,
  makeRoom: () => void
): Promise<void> => {
  try {
    await work;
  } catch (error) {
    // The loop carries on at the next tick. This is here to be noticed.
    console.error(failed, error);
  } finally {
    makeRoom();
  }
};

/**
 * The whole of Kotako: the world, the loop that keeps it moving, and the state
 * viewers watch. There is one instance, and everything it knows is in its
 * own SQLite database, so it picks up where it left off after a restart.
 */
/** A viewer's seat on the reef, kept on its own connection. */
const seatOf = (connection: Connection): Seat | null => {
  // SAFETY: a viewer's connection is only ever given a seat, in `onConnect`
  // and `onMessage`, or nothing at all.
  const seated = connection as Connection<Seat | null>;

  return seated.state ?? null;
};

/** What a wallet was found to make of its visitor: a holder, or nobody. */
interface HeldRead {
  holder: WornHolder | null;
}

/** The seat of a viewer who is a fish, and swims as a holder. */
type HoldersSeat = Seat & {
  fish: VisitorFish;
  holder: WornHolder;
  wallet: string;
};

const isHolders = (seat: Seat | null): seat is HoldersSeat =>
  seat !== null &&
  seat.fish !== null &&
  seat.holder !== null &&
  seat.wallet !== null;

/** A moment the pearl hunt is seen to, in world time and in real, with where Kotako is. */
interface Moment {
  at: number;
  kotako: Point;
  real: number;
}

/**
 * Chance that nobody can work out, from 0 up to 1. The world's own comes
 * from its seed, which is sent to every viewer.
 */
const chance: Chance = () => {
  const [drawn = 0] = crypto.getRandomValues(new Uint32Array(1));

  return drawn / CHANCES;
};

/** The wallet that signed what it was given, or null if it did not. */
const signerOf = async (
  address: string,
  signature: string,
  once: string | null
): Promise<string | null> =>
  once !== null && (await hasSigned(address, signature, once)) ? address : null;

/**
 * Tells a viewer how their asking about a wallet stands, and always what they
 * swim as now, if they are still there.
 */
const tellOfWallet = (
  viewer: Connection,
  said: Partial<WalletMessage>
): void => {
  const message: WalletMessage = {
    holder: seatOf(viewer)?.holder ?? null,
    once: null,
    pass: null,
    type: WALLET_MESSAGE,
    why: null,
    ...said,
  };

  if (viewer.readyState === WebSocket.OPEN) {
    viewer.send(JSON.stringify(message));
  }
};

/** Tells a viewer how their planting stands, if they are still there. */
const tellOfPlant = (viewer: Connection, said: Partial<PlantMessage>): void => {
  const message: PlantMessage = {
    planted: null,
    sign: null,
    type: PLANT_MESSAGE,
    why: null,
    ...said,
  };

  if (viewer.readyState === WebSocket.OPEN) {
    viewer.send(JSON.stringify(message));
  }
};

export class CreatureAgent extends Agent<Env, ViewerState | null> {
  initialState: ViewerState | null = null;

  /** Created on first use, because it needs the world's seed. */
  #mind: Mind | null = null;

  /** Read from storage on first use, then kept for as long as we're awake. */
  #anchor: ClockAnchor | null = null;

  /** The heartbeat that is running now, if one is. There is only ever one. */
  #beating: Promise<void> | null = null;

  /** What goes over each day while Kotako sleeps, once it is known if anything does. */
  #sleeper: Sleeper | null | undefined;

  /** The going-over that is under way now, if one is. */
  #sleeping: Promise<void> | null = null;

  /** A client for Claude's API, once it is known if there is a key for one. */
  #client: Anthropic | null | undefined;

  /** The agent and environment this world's sessions are opened with. */
  #fixed: Fixed | undefined;

  /** What looks things up on the web, once it is known if anything does. */
  #reader: Reader | null | undefined;

  /** The look that is under way now, if one is. */
  #reading: Promise<void> | null = null;

  /** The mind of the whale's calf, once it is known if it has one. */
  #calf: CalfMind | null | undefined;

  /** The turn of the calf's that is under way now, if one is. */
  #singing: Promise<void> | null = null;

  /**
   * How DeepSeek is asked for things: with a plain request, as X is. Only
   * tests swap it for something else.
   */
  #deepSeekAsk: Ask = askX;

  /** What looks at gifts, once it is known if anything does. */
  #judge: Judge | null | undefined;

  /** The checks on gifts as they arrive, once it is known if there are any. */
  #checks: GiftChecks | null | undefined;

  /** The gift that is being looked at now, if one is. */
  #judging: Promise<void> | null = null;

  /** How many gifts' pictures are on their way to the bucket at this moment. */
  #storing = 0;

  /** What makes things at the workbench, once it is known if anything does. */
  #maker: Maker | null | undefined;

  /** The start on a thing, or the look in on one, that is under way now. */
  #making: Promise<void> | null = null;

  /** When the thing being made was last looked in on, in real time. */
  #madeCheckedAt = 0;

  /** How X is asked for things. Only tests swap it for something else. */
  #xAsk: Ask = askX;

  /** The post that is being sent to X, if one is. */
  #posting: Promise<void> | null = null;

  /** The look at what has been written to Kotako on X, if one is under way. */
  #asking: Promise<void> | null = null;

  /** Looking for a burn that was to plant something, while that is going on. */
  #digging: Promise<void> | null = null;

  /** Reading a holder's wallet again, while that is going on. */
  #holding: Promise<void> | null = null;

  /** When a holder's wallet was last read again, in real milliseconds. */
  #heldAt = 0;

  /** When each visitor last had a wallet read, by who they are. */
  readonly #readFor = new Map<string, number>();

  /** Whether fish that were steered are waiting to be shown to everyone. */
  #showing = false;

  /** The pearls that are out to be found, as they last were. */
  #pearls: readonly Pearl[] = [];

  /** When the fish were last looked at for a pearl, in world time. */
  #soughtAt = 0;

  /** What each viewer was last told of the hunt, by the id of its connection. */
  readonly #toldOfPearls = new Map<string, string>();

  /** How many lamports pearls and shells may be sent out of, once it is known. */
  #inPurse: number | null = null;

  /** When that was last asked, in real milliseconds. */
  #purseAt = 0;

  /** Looking in the wallet they are sent from, while that is going on. */
  #lookingIn: Promise<void> | null = null;

  /** Reading Kotako's coin, while that is going on. */
  #counting: Promise<void> | null = null;

  /** How the market is reached. Null for the network itself. */
  #market: Send | null = null;

  /** What a pocket the tests gave the reef began with, in SOL, if they gave one. */
  #pocketSol: string | null = null;

  /** The round of the pocket's errands that is under way, if one is. */
  #trading: Promise<void> | null = null;

  /** How Solana is reached. Null for the network itself. */
  #solana: Send | null = null;

  /** The secret of a wallet to send shells from, in place of the reef's own. */
  #shellSecret: string | null = null;

  /** Seeing to a shell, while that is going on. */
  #paying: Promise<void> | null = null;

  /** When the shells were last seen to, in real milliseconds. */
  #paidAt = 0;

  /** What shells are sent with, once it has been made, and from what secret. */
  #purse: { secret: string; purse: Purse | null } | null = null;

  /** The thing written to Kotako that is being looked at, if one is. */
  #weighing: Promise<void> | null = null;

  /** How the post office is asked for things. Only tests swap it. */
  #officeAsk: AskOffice = askOffice;

  /**
   * Kotako's key as it signs a letter, once it has been read from the text
   * it is kept as. Null if that text is no key.
   */
  #mailKey: Promise<CryptoKey | null> | null = null;

  /** The letter of Kotako's that is being posted, if one is. */
  #mailing: Promise<void> | null = null;

  /** The asking of the post office for Kotako's mail, if it is under way. */
  #collecting: Promise<void> | null = null;

  /** The letter to Kotako that is being looked at, if one is. */
  #looking: Promise<void> | null = null;

  /** The renewal of the sign-in to X that is under way, if one is. */
  #renewing: Promise<string | null> | null = null;

  // A new attempt supersedes an unfinished sign-in. Only a completed
  // sign-in or a sign-out replaces the session already in use.
  #xAttempt = 0;
  #xSession = 0;

  /** The real time of the last tick, if there has been one since a restart. */
  #tickedAt: number | null = null;

  /** The real day the turn log was last pruned on, by when it began. */
  #prunedOn: number | null = null;

  /** What sends word of trouble, if the tests have swapped one in. */
  #teller: Teller | null = null;

  /** The look over the world that is under way now, if one is. */
  #watching: Promise<void> | null = null;

  get #sql(): SqlStorage {
    return this.ctx.storage.sql;
  }

  /** How many world milliseconds pass for each real one. */
  get #clockScale(): number {
    const scale = Number(this.env.CLOCK_SCALE);

    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  }

  /** The clock's anchor, read from storage the first time it is needed. */
  #clock(real: number): ClockAnchor {
    if (this.#anchor === null) {
      const stored = loadClock(this.#sql);
      this.#anchor = anchorFor(stored, this.#clockScale, real);

      if (this.#anchor !== stored) {
        saveClock(this.#sql, this.#anchor);
      }
    }

    return this.#anchor;
  }

  /** The world time right now. */
  #now(): number {
    const real = Date.now();

    return readClock(this.#clock(real), real);
  }

  /**
   * The world time until which Kotako must stay in bed because the mind has
   * spent its money for the day, or null if it has not.
   */
  #spentUntil(real: number): number | null {
    const budget = readBudget(this.env.DAILY_BUDGET_DOLLARS);
    const spent = spentSince(this.#sql, spendingDayStart(real));

    return restUntil(budget, spent, real, this.#clock(real));
  }

  /**
   * The world time until which Kotako must stay in bed, or null if Kotako
   * need not. A paused Kotako is kept there just as one out of money is, and
   * for the same reason nothing that costs money is started.
   */
  #restUntil(real: number): number | null {
    return pausedSince(this.#sql) === null
      ? this.#spentUntil(real)
      : readClock(this.#clock(real), real) + PAUSE_REST_MS;
  }

  async onStart(): Promise<void> {
    // There is one Kotako, and it is nobody's child. The Agents SDK can start
    // an object inside another, with storage of its own, and a copy of the
    // world begun that way would have a mind and a day's money of its own.
    // Nothing here asks for one, so one that is asked to start does not.
    if (this.parentPath.length > 0) {
      throw new Error("There is one Kotako, and it has no children.");
    }

    migrate(this.#sql);
    // Whatever was going over a day, looking something up or looking at a
    // gift when the server stopped has gone with it.
    abandonSleeps(this.#sql);
    abandonReads(this.#sql);
    abandonJudging(this.#sql);
    // A post that was on its way to X is never sent again, and what was
    // being looked at from there is looked at afresh.
    abandonPosts(this.#sql);
    abandonWeighing(this.#sql);
    // The same goes for a letter on its way to the post office, and for
    // one that was being looked at.
    abandonPosting(this.#sql);
    abandonLooking(this.#sql);

    if (loadWorld(this.#sql) === null) {
      const at = this.#now();
      const seed = Math.floor(Math.random() * UINT32_RANGE);
      this.ctx.storage.transactionSync(() => {
        saveWorld(this.#sql, createWorld(seed, at));
        saveLoop(this.#sql, createLoop(at));
      });
    }

    // Viewers are sent the world as this version of the code describes it.
    this.#publish();

    // A recurring tick drives the loop, so it can't quietly stop the way a
    // chain of one-off schedules would if one of them failed.
    const seconds = this.#clockScale > 1 ? FAST_TICK_SECONDS : TICK_SECONDS;
    const schedules = await this.listSchedules({ type: "interval" });

    const stale = schedules.filter(
      (schedule) =>
        schedule.callback === "tick" &&
        schedule.type === "interval" &&
        schedule.intervalSeconds !== seconds
    );

    await Promise.all(
      stale.map((schedule) => this.cancelSchedule(schedule.id))
    );
    await this.scheduleEvery(seconds, "tick");
    await this.#removeCopies();
    await this.#clearPictures();
  }

  /**
   * Takes away any copy of the world that was started inside this one, and
   * all it kept. None can be started now. Before that was so, a request
   * could start one, so a world that began then is looked over as it wakes.
   */
  async #removeCopies(): Promise<void> {
    const copies = this.listSubAgents(CreatureAgent);

    if (copies.length === 0) {
      return;
    }

    await Promise.all(
      copies.map(({ name }) => this.deleteSubAgent(CreatureAgent, name))
    );
    warn(
      `${copies.length} copies of the world had been started inside this one, by requests that should not have been answered. They have been removed.`
    );
  }

  /**
   * A request that carries the SDK's own word for a child to start. The
   * Worker lets none through, and this refuses any that reached the object
   * some other way.
   */
  async fetch(request: Request): Promise<Response> {
    return request.headers.has(CHILD_HEADER)
      ? new Response("Not found", { status: 404 })
      : await super.fetch(request);
  }

  /** Nothing is let through to a child, because there are none. */
  // oxlint-disable-next-line class-methods-use-this -- overrides an Agent hook.
  onBeforeSubAgent(): Promise<Response> {
    return Promise.resolve(new Response("Not found", { status: 404 }));
  }

  /**
   * Viewers watch. Nothing a viewer sends can change the world: the one
   * thing listened to is what a visitor asks of the fish they swim as,
   * which `onMessage` reads, and a fish is not part of the world.
   */
  // oxlint-disable-next-line class-methods-use-this -- overrides an Agent hook.
  shouldConnectionBeReadonly(): boolean {
    return true;
  }

  /**
   * A viewer comes: it is sent the clock and the fish, and given a seat, so
   * that it can be a fish if its visitor wants to.
   */
  async onConnect(
    connection: Connection,
    context: ConnectionContext
  ): Promise<void> {
    const message: ClockMessage = { now: this.#now(), type: CLOCK_MESSAGE };
    connection.send(JSON.stringify(message));

    const { look, who } = await this.#whoIs(context.request);

    const plain = lookOf(look);

    const seat: Seat = {
      ...plain,
      fish: null,
      gesturedAt: 0,
      holder: null,
      once: null,
      plain,
      steered: { count: 0, since: 0 },
      swamAt: 0,
      wallet: null,
      who,
    };

    connection.setState(seat);
    // A page that has found the reef again has the id it had, and has
    // forgotten what it was told of the hunt.
    this.#toldOfPearls.delete(connection.id);
    connection.send(this.#fishMessage());
  }

  /**
   * What a viewer asks of its fish, or about the wallet its fish goes by.
   * Nothing else a viewer sends is listened to, and nothing it sends changes
   * the world: a fish is not part of it.
   */
  onMessage(connection: Connection, message: WSMessage): void {
    const about = isWords(message) ? readWalletAsk(message) : null;

    if (about !== null) {
      this.ctx.waitUntil(this.#answerWallet(connection, about));

      return;
    }

    const planting = isWords(message) ? readPlantAsk(message) : null;

    if (planting !== null) {
      this.ctx.waitUntil(this.#answerPlanting(connection, planting));

      return;
    }

    const ask = isWords(message) ? readAsk(message) : null;
    const seat = seatOf(connection);
    const world = loadWorld(this.#sql);

    if (ask === null || seat === null || world === null) {
      return;
    }

    const real = Date.now();
    const at = this.#now();

    // The way it has come is gone over for a pearl before it is turned off it.
    this.#seek(connection, { at, kotako: poseAt(world.creature, at), real });

    const others = this.#seats(connection);

    const glass = (): number =>
      Math.max(
        0,
        GLASS_PER_DAY - glassLeftBy(this.#sql, seat.who, real - REAL_DAY_MS)
      );

    const reef: Reef = {
      at,
      fish: others.filter((other) => other.fish !== null).length,
      // Steering is asked for many times a second, and has no use for it.
      glass: ask.do === "steer" ? 0 : glass(),
      kotako: poseAt(world.creature, at),
      newId: newVisitorId().slice(0, FISH_ID_LENGTH),
      own: others.filter(
        (other) => other.fish !== null && other.who === seat.who
      ).length,
      real,
    };

    const answered = answerAsk(seat, ask, reef);

    connection.setState(answered.seat);

    if (ask.do === "steer") {
      this.#showSteering();

      return;
    }

    if (answered.done !== null) {
      noteDoing(this.#sql, {
        at,
        hue: seat.hue,
        kind: answered.done,
        name: nameOfFish(seat.hue, seat.holder),
        realAt: real,
        who: seat.who,
      });
    }

    const you: YouMessage = {
      glass: answered.seat.fish === null ? null : glass(),
      id: answered.seat.fish?.id ?? null,
      type: YOU_MESSAGE,
      why: answered.why,
    };

    connection.send(JSON.stringify(you));

    if (answered.why === null) {
      this.broadcast(this.#fishMessage());
    }
  }

  /**
   * Has everyone watching shown the fish that are being steered, a few times
   * a second at the most however many of them there are.
   */
  #showSteering(): void {
    if (this.#showing) {
      return;
    }

    this.#showing = true;
    setTimeout(() => {
      this.#showing = false;
      this.broadcast(this.#fishMessage());
    }, STEERING_SHOWN_MS);
  }

  /** A viewer goes, and its fish with it. */
  onClose(connection: Connection): void {
    const gone = seatOf(connection)?.fish ?? null;

    if (gone === null) {
      return;
    }

    // A page that has found the reef again has the same id as the one that
    // went, so the one that went is told apart by being itself, and its fish
    // by its own id.
    const message = this.#fishMessage(gone.id);

    for (const other of this.getConnections()) {
      if (other !== connection && other.readyState === WebSocket.OPEN) {
        other.send(message);
      }
    }
  }

  /**
   * Who a viewer is, for the fish: where they are coming from, by the day's
   * mark for it, which holds them to their share, and who they are by their
   * cookie, if they have one, which gives their fish its colour.
   */
  async #whoIs(request: Request): Promise<{ look: string; who: string }> {
    const real = Date.now();
    const network = networkFrom(request);
    const held = cookieOf(request.headers.get("Cookie"));

    const visitor =
      held === null ? null : await openVisitor(this.#seal(), held);

    const who =
      network === null
        ? `one:${visitor ?? newVisitorId()}`
        : `from:${await markOf(this.#seal(), network, spendingDayStart(real))}`;

    return { look: visitor ?? who, who };
  }

  /** The seats of everyone watching, but one. */
  #seats(except: Connection | null = null): Seat[] {
    const seats: Seat[] = [];

    for (const connection of this.getConnections<Seat | null>()) {
      if (connection !== except && connection.state) {
        seats.push(connection.state);
      }
    }

    return seats;
  }

  /** The fish on the reef. */
  #fish(): VisitorFish[] {
    return this.#seats().flatMap((seat) =>
      seat.fish === null ? [] : [seat.fish]
    );
  }

  /** The fish, as every viewer is sent them, but one that has gone. */
  #fishMessage(gone: string | null = null): string {
    const message: FishMessage = {
      fish: this.#fish().filter((fish) => fish.id !== gone),
      type: FISH_MESSAGE,
    };

    return JSON.stringify(message);
  }

  /**
   * The fish about Kotako, for a turn: how many are close by, and what they
   * did by Kotako since the last turn, which is then told.
   */
  #fishFor(world: World, at: number): Observation["fish"] {
    const kotako = poseAt(world.creature, at);

    const near = this.#fish().filter((fish) =>
      isNearKotako(fish, at, kotako)
    ).length;

    const untold = untoldDoings(
      this.#sql,
      ["bubbles", "loop", "nudge"],
      Date.now() - FISH_NEWS_MS
    );

    markDoingsTold(
      this.#sql,
      untold.map(({ id }) => id)
    );

    return { did: describeDoings(untold), near };
  }

  /**
   * Tells Kotako of the sea glass the fish have left, as news, and writes it
   * in the diary.
   */
  tellFish(at: number, real: number): boolean {
    const loop = loadLoop(this.#sql);

    const glass =
      this.#beating === null
        ? untoldDoings(this.#sql, ["glass"], real - REAL_DAY_MS)
        : [];

    if (loop === null || glass.length === 0) {
      return false;
    }

    const news = glass.map(({ name }) => newsOfGlass(name, at));
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });
      markDoingsTold(
        this.#sql,
        glass.map(({ id }) => id)
      );
    });
    this.#publish();

    return true;
  }

  /** Starts whatever is due. Called by the recurring schedule. */
  tick(): void {
    const real = Date.now();
    this.#tickedAt = real;
    this.prune(real);
    const at = readClock(this.#clock(real), real);
    this.tellReads(at);
    this.tellGifts(at);
    this.tellMakes(at);
    this.tellPosts(at);
    this.tellMentions(at, real);
    this.tellMailed(at);
    this.tellLetters(at, real);
    this.tellFish(at, real);
    this.tellCalf(at);
    this.tellTrades(at);
    this.startRead();
    this.tendCalf(at, real);
    this.startJudging(at);
    this.tendMake();
    this.startPost();
    this.checkMentions(real);
    this.checkCoin(real);
    this.checkHolders(real);
    this.checkBurns(real);
    this.checkShells(real);
    this.tendPearls(real);
    this.tendPocket(real);
    this.startWeighing(real);
    this.startMail(at);
    this.checkMail(real);
    this.startLooking(real);
    this.startSleep(at);
    this.startBeat(at);
  }

  /**
   * Starts looking up the next thing Kotako asked the panel for, if
   * anything is waiting, and returns without waiting for it.
   */
  startRead(): boolean {
    const world = loadWorld(this.#sql);
    const next = this.#reading === null ? nextRead(this.#sql) : null;

    if (world === null || next === null) {
      return false;
    }

    const reader = this.#readerFor();

    // It costs money, so nothing is looked up once the day's is spent.
    if (reader === null || this.#restUntil(Date.now()) !== null) {
      endRead(this.#sql, next.id, {
        error: "There was nothing to look it up with.",
        ms: 0,
        ok: false,
        reading: null,
        spend: null,
      });

      return false;
    }

    beginRead(this.#sql, next.id);
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#reading = settle(
      this.runFiber("read", () =>
        this.#look(reader, moderate, next.id, next.topic)
      ),
      "Looking something up failed.",
      () => {
        this.#reading = null;
      }
    );

    return true;
  }

  /** Waits for the look that is under way, if one is. */
  async whenRead(): Promise<void> {
    await this.#reading;
  }

  /** Looks one thing up, checks what was found, and keeps it for Kotako. */
  async #look(
    reader: Reader,
    moderate: Moderate,
    id: number,
    topic: string
  ): Promise<void> {
    const startedAt = Date.now();
    // What looking cost is kept even if what follows the looking fails.
    let spend: Spend | null = null;

    try {
      const read = await reader(topic, AbortSignal.timeout(READ_LIMIT_MS));
      ({ spend } = read);

      const reading =
        read.reading === null ? null : await fitReading(read.reading, moderate);

      endRead(this.#sql, id, {
        error: null,
        ms: Date.now() - startedAt,
        ok: true,
        reading,
        spend,
      });
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`Looking up "${topic}" failed: ${why}`);
      endRead(this.#sql, id, {
        error: why,
        ms: Date.now() - startedAt,
        ok: false,
        reading: null,
        spend: error instanceof TurnError ? error.spend : spend,
      });
    }
  }

  /**
   * Tells Kotako, and viewers, how any look that is over went. It is told as
   * news, so the mind hears of it at its next turn. Nothing is told while a
   * heartbeat is running, which keeps its own copy of the news.
   */
  tellReads(at: number): boolean {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);
    const over = this.#beating === null ? untoldReads(this.#sql) : [];

    if (world === null || loop === null || over.length === 0) {
      return false;
    }

    const news = over.map((looked) => newsOf(looked, at));
    const subjects = over.flatMap((looked) => looked.reading?.subjects ?? []);
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });

      for (const looked of over) {
        markTold(this.#sql, looked.id, at);
      }

      // What Kotako reads about is what Kotako is taken to be curious about.
      saveInterests(
        this.#sql,
        feed(loadInterests(this.#sql), subjects, dayNumber(world.creature, at))
      );
    });
    this.#publish();

    return true;
  }

  /**
   * Looks after the whale's calf: brings it up to the moment, hands it what
   * Kotako has written for it, and gives it a turn when one is due. Its own
   * mind is asked where it has one and there is money for it, without
   * waiting for the answer, and otherwise the stand-in chooses on the spot.
   * It returns whether anything about the calf changed.
   */
  tendCalf(at: number, real: number): boolean {
    const world = loadWorld(this.#sql);

    if (world === null) {
      return false;
    }

    const lines = waitingCalfLines(this.#sql);
    const tended = tendCalf(loadCalf(this.#sql) ?? createCalfState(at), at);
    let { state } = tended;
    const events = [...tended.events];

    for (const line of lines) {
      const heard = hearKotako(state, line.said, at);
      ({ state } = heard);
      events.push(...heard.events);
    }

    const due = this.#singing === null && calfTurnDue(state, at);

    if (!due && events.length === 0) {
      return false;
    }

    const day = dayNumber(world.creature, at);
    const mind = due ? this.#calfMindFor(real, day) : null;
    const turned = due && mind === null ? standInTurn(state, at) : null;

    this.ctx.storage.transactionSync(() => {
      saveCalf(this.#sql, turned?.state ?? state);
      appendCalfEvents(this.#sql, [...events, ...(turned?.events ?? [])]);

      for (const line of lines) {
        endCalfLine(this.#sql, line.id, at);
      }
    });

    if (mind !== null) {
      this.#startCalfTurn(mind, world, state, day);
    }

    this.#publish();

    return true;
  }

  /**
   * The calf's mind, if it may be asked just now: it has one, Kotako is not
   * paused or out of money, and the calf has turns left today.
   */
  #calfMindFor(real: number, day: number): CalfMind | null {
    const mind = this.#calfFor();

    return mind !== null &&
      this.#restUntil(real) === null &&
      calfTurnsOn(this.#sql, day) < CALF_TURNS_A_DAY
      ? mind
      : null;
  }

  /**
   * Begins a turn of the calf's: what it is about to be told is taken off
   * what is kept for it, and its mind is asked in a fiber.
   */
  #startCalfTurn(
    mind: CalfMind,
    world: World,
    state: CalfState,
    day: number
  ): void {
    const { at } = state.calf;
    const { creature } = advanceCreature(world.creature, at, world.seed);
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;

    const seen: CalfSeen = {
      at,
      calf: state.calf,
      clock: formatClock(at),
      day,
      // It can see the top of the reef only from down at the edge of it.
      kotako: isCalfDown(state.calf) ? describeDoing(creature.activity) : null,
      last: state.last,
      news: state.inbox,
      phase: dayPhase(at),
      talk: calfTalk(this.#sql, CALF_TALK_SHOWN),
      thoughts: lastCalfThoughts(this.#sql, CALF_THOUGHTS_SHOWN),
      weather: weatherAt(at, world.seed),
    };

    saveCalf(this.#sql, takeCalfNews(state, at));

    this.#singing = settle(
      this.runFiber("calf", () => this.#calfTurn(mind, moderate, seen)),
      "A turn of the whale's calf failed.",
      () => {
        this.#singing = null;
      }
    );
  }

  /** Waits for the calf's turn that is under way, if one is. */
  async whenSung(): Promise<void> {
    await this.#singing;
  }

  /**
   * Gives the calf's mind its turn, checks what it thought and sang, and has
   * the calf do what it chose. A turn that fails is written down with what
   * it cost, and the calf is asked again in a while.
   */
  async #calfTurn(
    mind: CalfMind,
    moderate: Moderate,
    seen: CalfSeen
  ): Promise<void> {
    const startedAt = Date.now();
    // What asking cost is kept even if what follows the asking fails.
    let spend: Spend | null = null;

    try {
      const turn = await mind(seen, AbortSignal.timeout(CALF_LIMIT_MS));
      ({ spend } = turn);
      const made = await checkCalfTurn(turn, moderate);
      this.#endCalfTurn(made, seen.day, { spend, startedAt });
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`A turn of the whale's calf failed: ${why}`);
      logCalfTurn(this.#sql, {
        accepted: null,
        action: null,
        at: seen.at,
        day: seen.day,
        energy: energyOf(seen.calf),
        error: why,
        mood: moodOf(seen.calf),
        ms: Date.now() - startedAt,
        ok: false,
        realAt: startedAt,
        spend: error instanceof TurnError ? error.spend : spend,
        thought: null,
        water: seen.calf.doing.water,
      });
    }
  }

  /**
   * Has the calf do what its mind chose, as of now, and writes the turn
   * down. What it sang is marked for Kotako only if it was down at the edge
   * to be heard.
   */
  #endCalfTurn(
    made: CalfMade,
    day: number,
    { spend, startedAt }: { spend: Spend | null; startedAt: number }
  ): void {
    const real = Date.now();
    const at = readClock(this.#clock(real), real);
    const tended = tendCalf(loadCalf(this.#sql) ?? createCalfState(at), at);
    const turned = applyCalfTurn(tended.state, made, at);
    const { calf } = turned.state;

    this.ctx.storage.transactionSync(() => {
      saveCalf(this.#sql, turned.state);
      appendCalfEvents(this.#sql, tended.events);
      appendCalfEvents(this.#sql, turned.events, isCalfDown(calf));
      logCalfTurn(this.#sql, {
        accepted: turned.accepted,
        action: turned.label,
        at,
        day,
        energy: energyOf(calf),
        error: null,
        mood: moodOf(calf),
        ms: real - startedAt,
        ok: true,
        realAt: startedAt,
        spend,
        thought: made.thought,
        water: calf.doing.water,
      });
    });
    this.#publish();
  }

  /**
   * Tells Kotako, and viewers, what the calf has sung down at the edge. It
   * is told as news, so the mind hears of it at its next turn. Nothing is
   * told while a heartbeat is running, which keeps its own copy of the news.
   */
  tellCalf(at: number): boolean {
    const loop = loadLoop(this.#sql);
    const sung = this.#beating === null ? untoldSongs(this.#sql) : [];

    if (loop === null || sung.length === 0) {
      return false;
    }

    const news = sung.map((song) => newsOfCalf(song, at));
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });

      for (const song of sung) {
        markSongTold(this.#sql, song.id, at);
      }
    });
    this.#publish();

    return true;
  }

  /**
   * The app at X that Kotako posts through, and the one name Kotako may have
   * there, if the settings for them are all given. Null means Kotako has no
   * name on X, and nothing here ever asks X for anything.
   */
  #x(): (XApp & XSettings) | null {
    const handle: string = this.env.X_HANDLE;

    const settings = readXSettings(
      this.env.X_CLIENT_ID,
      this.env.X_CLIENT_SECRET,
      handle
    );

    return settings === null ? null : { ...settings, ask: this.#xAsk };
  }

  /** Swaps how Solana is reached. Only tests do this. */
  useSolana(send: Send): void {
    this.#solana = send;
    // What shells are sent with keeps the way to Solana it was made with.
    this.#purse = null;
  }

  /**
   * Starts reading Kotako's coin, if the reef has one and it is time to, and
   * returns without waiting for the answer. It reads what anyone may read,
   * sends nothing and costs nothing, so it goes on while Kotako is paused or
   * asleep. What it finds is for the picture, and none of it is told to
   * Kotako.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  checkCoin(real: number = Date.now()): boolean {
    const settings = this.#coinSettings();
    const kept = loadCoin(this.#sql);

    if (
      settings === null ||
      this.#counting !== null ||
      real - kept.askedAt < COIN_EVERY_MS
    ) {
      return false;
    }

    // It has been asked now, whatever comes of the asking.
    saveCoin(this.#sql, { ...kept, askedAt: real });

    const count = async (): Promise<void> => {
      const rpc = createRpc(settings.rpcUrl, this.#solana ?? fetch);
      const at = readClock(this.#clock(real), real);
      const purse = await this.#purseFor(settings);
      const shells = this.#shellSettings();
      const hunt = this.#pearlSettings();

      const { coin, problems } = await lookAtCoin(
        settings,
        rpc,
        kept.seen,
        at,
        {
          pearls: purse === null ? null : hunt,
          shell:
            purse === null || shells === null
              ? null
              : { from: purse.wallet.address, sol: shells.sol },
        }
      );

      for (const problem of problems) {
        console.warn(`Kotako's coin could not be read: ${problem}`);
      }

      saveCoin(this.#sql, { askedAt: real, seen: coin });
      this.#publish();
    };

    this.#counting = settle(count(), "Reading Kotako's coin failed.", () => {
      this.#counting = null;
    });

    return true;
  }

  /**
   * Answers what a page asked about a wallet: gives it something to sign,
   * takes in what was signed, or takes the wallet's pass in its place. A
   * wallet that is the visitor's makes their fish the one its coins make it.
   *
   * Nothing is asked of a wallet but that it sign some words, and Kotako is
   * never told of one: only, as of any fish, what it looks like.
   */
  async #answerWallet(connection: Connection, ask: WalletAsk): Promise<void> {
    const seat = seatOf(connection);
    const settings = this.#coinSettings();

    if (seat === null || settings === null) {
      return;
    }

    if (ask.do === "begin") {
      const once = newVisitorId();
      connection.setState({ ...seat, once });
      tellOfWallet(connection, { once });

      return;
    }

    if (ask.do === "forget") {
      this.#wear(connection, null, null, seat.plain);
      tellOfWallet(connection, {});

      return;
    }

    const real = Date.now();
    const signed = ask.do === "prove";

    // What was given to be signed is good for one try, however that goes.
    connection.setState({ ...seat, once: null });

    const address = signed
      ? await signerOf(ask.address, ask.signature, seat.once)
      : await openPass(this.#seal(), ask.pass, real);

    if (address === null) {
      tellOfWallet(connection, {
        why: signed ? "That did not check out. Try again." : null,
      });

      return;
    }

    const read = await this.#heldBy(settings, address, seat.who, {
      fresh: signed ? HELD_SIGNED_MS : HELD_FRESH_MS,
      real,
    });

    if (read === null) {
      tellOfWallet(connection, {
        why: "The reef could not read that wallet just now. Try again soon.",
      });

      return;
    }

    if (read.holder === null) {
      tellOfWallet(connection, {
        why: signed ? tellEmpty(address) : null,
      });

      return;
    }

    const look = lookOf(await colouredBy(this.#seal(), address));
    const pass = await passFor(this.#seal(), address, real);
    markHeldSeen(this.#sql, address, real);
    this.#takeOffOthers(connection, address);
    this.#wear(connection, address, read.holder, look);
    tellOfWallet(connection, { pass });
  }

  /**
   * The holder a wallet makes of its visitor: from what is kept of it, if it
   * was read lately enough, or by asking Solana. Null if it could not be
   * read, or if this visitor has only just had one read.
   */
  async #heldBy(
    settings: CoinSettings,
    address: string,
    who: string,
    { fresh, real }: { fresh: number; real: number }
  ): Promise<HeldRead | null> {
    const kept = loadHeld(this.#sql, address);

    if (kept !== null && real - kept.askedAt < fresh) {
      return { holder: holderFrom(kept, real) };
    }

    if (real - (this.#readFor.get(who) ?? 0) < WALLET_REST_MS) {
      return null;
    }

    this.#readFor.set(who, real);

    return await this.#readHeld(settings, address, real);
  }

  /** Asks Solana what a wallet holds, and keeps account of it. Null if it would not say. */
  async #readHeld(
    settings: CoinSettings,
    address: string,
    real: number
  ): Promise<HeldRead | null> {
    const rpc = createRpc(settings.rpcUrl, this.#solana ?? fetch);
    const coins = await coinsHeldBy(rpc, address, settings.mint);

    if (coins === null) {
      markHeldAsked(this.#sql, address, real);

      return null;
    }

    const held = settleHeld(
      loadHeld(this.#sql, address),
      coins,
      real,
      mayHaveBurned(this.#sql, address)
    );

    saveHeld(this.#sql, address, held, real);

    return { holder: holderFrom(held, real) };
  }

  /** Has a viewer swim as what a wallet makes of them, or as they were. */
  #wear(
    connection: Connection,
    wallet: string | null,
    holder: WornHolder | null,
    look: FishLook
  ): void {
    const seat = seatOf(connection);
    const fish = seat?.fish ?? null;

    if (seat !== null) {
      connection.setState({
        ...seat,
        ...look,
        fish:
          fish === null ? null : { ...fish, ...look, holder: seenOf(holder) },
        holder,
        wallet,
      });
    }

    if (fish !== null) {
      this.broadcast(this.#fishMessage());
    }
  }

  /** The viewers who swim as a wallet's fish, each with its seat. */
  #wearing(address: string): { viewer: Connection; seat: Seat }[] {
    return [...this.getConnections()].flatMap((viewer) => {
      const seat = seatOf(viewer);

      return seat?.wallet === address ? [{ seat, viewer }] : [];
    });
  }

  /** Has whoever swims as a wallet's fish swim as what it now makes of them. */
  #wearAgain(address: string, holder: WornHolder | null): void {
    for (const { seat, viewer } of this.#wearing(address)) {
      if (holder === null) {
        this.#wear(viewer, null, null, seat.plain);
      } else {
        const { hue, pattern } = seat;
        this.#wear(viewer, address, holder, { hue, pattern });
      }

      tellOfWallet(viewer, {});
    }
  }

  /** Takes a wallet's fish off every other page, as there is only one of it. */
  #takeOffOthers(connection: Connection, address: string): void {
    for (const { seat, viewer } of this.#wearing(address)) {
      if (viewer !== connection) {
        this.#wear(viewer, null, null, seat.plain);
        tellOfWallet(viewer, {
          why: "Your wallet's fish is swimming from another page now.",
        });
      }
    }
  }

  /**
   * Starts reading again the wallet that has waited longest, if one is due,
   * and returns without waiting. It is how a fish gets older, and how one
   * whose holder has sold becomes what it now is.
   */
  checkHolders(real: number = Date.now()): boolean {
    const settings = this.#coinSettings();

    if (
      settings === null ||
      this.#holding !== null ||
      real - this.#heldAt < SWEEP_REST_MS
    ) {
      return false;
    }

    const here = this.#seats().flatMap(({ wallet }) => wallet ?? []);
    const address = nextHeld(this.#sql, here, real);

    if (address === null) {
      return false;
    }

    this.#heldAt = real;

    const look = async (): Promise<void> => {
      const read = await this.#readHeld(settings, address, real);

      if (read === null) {
        return;
      }

      this.#wearAgain(address, read.holder);
    };

    this.#holding = settle(look(), "Reading a holder's wallet failed.", () => {
      this.#holding = null;
    });

    return true;
  }

  /** Waits for the wallet that is being read again, if one is. */
  async readHolders(): Promise<void> {
    await this.#holding;
  }

  /** The coin holders may burn to plant something, on a reef that lets them. */
  #plantingCoin(): CoinSettings | null {
    return isPlanting(this.env.PLANTING) ? this.#coinSettings() : null;
  }

  /**
   * Answers what a page asked about planting. Only a holder who is a fish
   * may plant, and it goes by where their fish is.
   *
   * What comes of it is a burn for the holder's own wallet to sign and send.
   * The reef sends nothing, and takes no word of the page's for whether it
   * was sent: it goes and looks, in `checkBurns`.
   */
  async #answerPlanting(connection: Connection, ask: PlantAsk): Promise<void> {
    const seat = seatOf(connection);
    const coin = this.#plantingCoin();
    const world = loadWorld(this.#sql);

    if (!isHolders(seat) || coin === null || world === null) {
      return;
    }

    const real = Date.now();
    const at = this.#now();
    const why = this.#whyNotPlant(seat, ask.plant, real);

    if (why !== null) {
      tellOfPlant(connection, { why });

      return;
    }

    // It is taken down before anything is waited for, so that two who ask in
    // the same moment for the last bed of a kind are not both given it.
    const id = crypto.randomUUID();
    const near = fishAt(seat.fish, at, poseAt(world.creature, at));
    const { wallet } = seat;
    this.#readFor.set(seat.who, real);
    takeOrder(this.#sql, { id, kind: ask.plant, near, wallet }, real);

    const ready = await this.#readyBurn(coin, {
      id,
      kind: ask.plant,
      wallet,
    });

    if (!ready.ok) {
      endOrder(this.#sql, id);
      tellOfPlant(connection, { why: PLANT_REFUSALS[ready.why] });

      return;
    }

    readyOrder(this.#sql, id, ready.account);
    tellOfPlant(connection, { sign: { wallet, wire: ready.wire } });
  }

  /** Why a holder may not plant something just now, or null if they may. */
  #whyNotPlant(
    { holder, wallet, who }: HoldersSeat,
    kind: PlantKind,
    real: number
  ): string | null {
    if (holder.coins < BURNS[kind]) {
      return PLANT_REFUSALS.few;
    }

    if (leftOf(kind, roomOn(this.#sql)) === 0) {
      return tellFull(kind);
    }

    if (ordersOf(this.#sql, wallet) >= ORDERS_AT_ONCE) {
      return PLANT_REFUSALS.often;
    }

    return real - (this.#readFor.get(who) ?? 0) < WALLET_REST_MS
      ? PLANT_REFUSALS.soon
      : null;
  }

  /** Makes a burn ready to be signed, or says why it could not be. */
  async #readyBurn(
    { mint, rpcUrl }: CoinSettings,
    order: Pick<OrderRow, "id" | "kind" | "wallet">
  ): Promise<BurnReady> {
    try {
      return await prepareBurn(createRpc(rpcUrl, this.#solana ?? fetch), {
        ...order,
        mint,
      });
    } catch (error) {
      console.warn(`A burn could not be made ready: ${whyOf(error)}`);

      return { ok: false, why: "unread" };
    }
  }

  /**
   * Starts looking for a burn that was to plant something, if one is due to
   * be looked for, and returns without waiting. It goes on while Kotako is
   * asleep or paused, and where planting has been turned off since: coins
   * that were burned for something are always given it.
   */
  checkBurns(real: number = Date.now()): boolean {
    const coin = this.#coinSettings();

    if (coin === null || this.#digging !== null) {
      return false;
    }

    const order = nextOrder(this.#sql, real);

    if (order === null) {
      return false;
    }

    const dig = async (): Promise<void> => {
      const signature = await findBurn(
        createRpc(coin.rpcUrl, this.#solana ?? fetch),
        { ...order, mint: coin.mint }
      );

      if (signature !== null) {
        this.#plant(order, signature, real);
      } else if (real - order.madeAt > LOOKED_FOR_MS) {
        endOrder(this.#sql, order.id);
      }
    };

    this.#digging = settle(dig(), "Looking for a burn failed.", () => {
      this.#digging = null;
    });

    return true;
  }

  /** Waits for the burn that is being looked for, if one is. */
  async findBurns(): Promise<void> {
    await this.#digging;
  }

  /** Plants what a burn was for, in the free bed nearest to where its holder's fish was. */
  #plant(order: OrderRow, signature: string, real: number): void {
    const { id, kind, near, wallet } = order;
    const bed = bedFor(kind, plantsOn(this.#sql), near);
    const coins = BURNS[kind];
    const held = loadHeld(this.#sql, wallet);
    endOrder(this.#sql, id);

    // One burn plants one thing. And a bed is always kept for an order, so
    // there is one unless the beds were changed while it was being looked for.
    if (bed === null || isPlanted(this.#sql, signature)) {
      console.warn(`The burn ${signature} could not be planted.`);

      return;
    }

    savePlant(this.#sql, { bed, coins, kind, real_at: real, signature });
    // Whoever burned the last of their coins is a plain fish from here on,
    // and is to hear of their plant all the same.
    const planters = this.#wearing(wallet);

    if (held !== null) {
      // Burning is not selling, so the fish is as old as it was.
      const left = heldAfterBurn(held, coins);
      saveHeld(this.#sql, wallet, left, real);
      this.#wearAgain(wallet, holderFrom(left, real));
    }

    const place = placeNear(bedAt(kind, bed) ?? near);

    for (const { viewer } of planters) {
      tellOfPlant(viewer, { planted: { kind, place } });
    }

    this.#publish();
  }

  /** What is planted on the reef, what may be, and the burns it took. */
  readPlants(): PlantsPage {
    return {
      burned: coinsBurned(this.#sql),
      burns: latestBurns(this.#sql, BURNS_SHOWN).map(burnSeen),
      left: leftIn(roomOn(this.#sql)),
      open: this.#plantingCoin() !== null,
      plants: plantsOn(this.#sql),
    };
  }

  /** Swaps the wallet shells are sent from, by its secret. Only tests do this. */
  useShellWallet(secret: string): void {
    this.#shellSecret = secret;
  }

  /** The reef's coin, if it has one. */
  #coinSettings(): CoinSettings | null {
    return readCoinSettings(
      this.env.COIN_MINT,
      this.env.COIN_TREASURY,
      this.env.SOLANA_RPC_URL
    );
  }

  /** What is sent back for a kept gift, on a reef with a coin that sends any. */
  #shellSettings(): ShellSettings | null {
    return this.#coinSettings() === null
      ? null
      : readShellSettings(
          this.env.SHELL_SOL,
          this.env.SHELLS_A_DAY,
          this.#shellSecret ?? this.env.SHELL_WALLET_SECRET_KEY
        );
  }

  /**
   * The pearl hunt, on a reef that has one: one with a coin, and a wallet to
   * send what is found from.
   */
  #pearlSettings(): PearlSettings | null {
    return this.#shellSettings() === null
      ? null
      : readPearlSettings(this.env.PEARL_SOL, this.env.PEARLS_A_DAY);
  }

  /**
   * Sees to the pearl hunt: hides the day's pearls, looks at whether a
   * holder's fish has come up to one, and tells each holder who is a fish
   * how near they are. It answers with how many pearls are out.
   *
   * No pearl is out that the wallet could not pay for, so the hunt rests by
   * itself while there is too little in it. Kotako is told none of this.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  tendPearls(real: number = Date.now()): number {
    const hunt = this.#pearlSettings();
    const world = loadWorld(this.#sql);

    if (hunt === null || world === null) {
      this.#pearls = [];

      return 0;
    }

    this.#lookInPurse(real);

    const day = spendingDayStart(real);
    const each = lamportsOf(hunt.sol);

    keepHidden(this.#sql, day, () => hidePearls(hunt.aDay, day, chance));

    const spare =
      (this.#inPurse ?? 0) - lamportsOwed(this.#sql) - each - LAMPORTS_KEPT;

    this.#pearls = spare < 0 ? [] : pearlsOut(this.#sql, day, real);

    const at = readClock(this.#clock(real), real);
    const kotako = poseAt(world.creature, at);

    for (const viewer of this.getConnections()) {
      this.#seek(viewer, { at, kotako, real });
      this.#tellOfPearls(viewer, { at, kotako, real });
    }

    this.#soughtAt = at;

    return this.#pearls.length;
  }

  /** Looks at how much is in the wallet pearls are sent from, now and then. */
  #lookInPurse(real: number): void {
    const coin = this.#coinSettings();

    if (
      coin === null ||
      this.#lookingIn !== null ||
      real - this.#purseAt < PURSE_EVERY_MS
    ) {
      return;
    }

    this.#purseAt = real;

    const look = async (): Promise<void> => {
      const purse = await this.#purseFor(coin);
      let held: number | null = null;

      try {
        held = purse === null ? null : await purseHolds(purse);
      } finally {
        // If Solana will not say, there is taken to be nothing in it.
        this.#inPurse = held;
      }
    };

    this.#lookingIn = settle(
      look(),
      "Looking in the wallet pearls are sent from failed.",
      () => {
        this.#lookingIn = null;
      }
    );
  }

  /** Waits for the wallet pearls are sent from to be looked in, if it is being. */
  async whenLookedIn(): Promise<void> {
    await this.#lookingIn;
  }

  /**
   * Looks at whether a holder's fish has come up to a pearl since the fish
   * were last looked at, and gives it to them if they may have one: it is
   * then owed to the wallet their fish goes by, and nobody else finds it.
   */
  #seek(viewer: Connection, { at, kotako, real }: Moment): void {
    const seat = seatOf(viewer);
    const hunt = this.#pearlSettings();

    if (!isHolders(seat) || hunt === null) {
      return;
    }

    const pearl = reached(this.#pearls, seat.fish, {
      at,
      kotako,
      since: this.#soughtAt,
    });

    if (
      pearl === null ||
      this.#standing(seat, real, this.#pearls.length) !== "hunting"
    ) {
      return;
    }

    const taken = this.ctx.storage.transactionSync(() =>
      takePearl(
        this.#sql,
        pearl.id,
        { place: seat.who, wallet: seat.wallet },
        { lamports: lamportsOf(hunt.sol), real }
      )
    );

    this.#pearls = this.#pearls.filter(({ id }) => id !== pearl.id);

    if (taken) {
      viewer.send(JSON.stringify(tellStanding("had", hunt.sol)));
      // That is the last word of it until how they stand has changed.
      this.#toldOfPearls.set(viewer.id, JSON.stringify(tellStanding("had")));
    }
  }

  /** How a holder stands with the hunt. */
  #standing(seat: HoldersSeat, real: number, out: number): Standing {
    const had = hadBy(
      this.#sql,
      { place: seat.who, wallet: seat.wallet },
      spendingDayStart(real),
      real
    );

    return standingOf(seat.holder, had, out);
  }

  /** Tells a holder who is a fish how their hunt is going, if it has changed. */
  #tellOfPearls(viewer: Connection, { at, kotako, real }: Moment): void {
    const seat = seatOf(viewer);

    if (!isHolders(seat)) {
      this.#toldOfPearls.delete(viewer.id);

      return;
    }

    const standing = this.#standing(seat, real, this.#pearls.length);

    const word = JSON.stringify(
      standing === "hunting"
        ? tellHunt(this.#pearls, seat.fish, at, kotako)
        : tellStanding(standing)
    );

    if (
      word !== this.#toldOfPearls.get(viewer.id) &&
      viewer.readyState === WebSocket.OPEN
    ) {
      this.#toldOfPearls.set(viewer.id, word);
      viewer.send(word);
    }
  }

  /**
   * What shells are sent with, or null on a reef that sends none. The
   * wallet is made from its secret once and kept, as making it takes a
   * moment. A secret that is not one sends nothing.
   */
  async #purseFor(coin: CoinSettings): Promise<Purse | null> {
    const settings = this.#shellSettings();

    if (settings === null) {
      return null;
    }

    if (this.#purse?.secret !== settings.secret) {
      const rpc = createRpc(coin.rpcUrl, this.#solana ?? fetch);
      this.#purse = {
        purse: await purseFor(settings, rpc),
        secret: settings.secret,
      };
    }

    return this.#purse.purse;
  }

  /**
   * The address a visitor gave for a shell, as it is kept with a gift: null
   * if they gave none or the reef sends none, and `false` if what they gave
   * is not a wallet's address.
   */
  #walletGiven(written: string): string | false | null {
    const address = written.trim();

    if (address === "" || this.#shellSettings() === null) {
      return null;
    }

    return isWalletAddress(address) && address;
  }

  /**
   * Settles what was given with a gift for a shell, once the gift has been
   * looked at. If Kotako kept it and an address came with it, a shell is
   * owed, while the day has one left and the address has had none today.
   * Either way the address is then forgotten from the gift.
   */
  #settleWallet(gift: string, kept: boolean, real: number): void {
    const wallet = walletOfGift(this.#sql, gift);
    const settings = this.#shellSettings();

    if (kept && wallet !== null && settings !== null) {
      oweShell(this.#sql, {
        aDay: settings.aDay,
        dayStart: spendingDayStart(real),
        gift,
        lamports: lamportsOf(settings.sol),
        realAt: real,
        wallet,
      });
    }

    forgetWallet(this.#sql, gift);
  }

  /**
   * Starts seeing to the next shell, if the reef sends any and it is time
   * to, and returns without waiting. One shell is seen to at a time: one
   * that was sent is asked after until Solana says what became of it, and
   * only then is the next one sent.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  checkShells(real: number = Date.now()): boolean {
    const coin = this.#coinSettings();

    if (
      coin === null ||
      this.#shellSettings() === null ||
      this.#paying !== null ||
      real - this.#paidAt < SHELLS_EVERY_MS
    ) {
      return false;
    }

    this.#paidAt = real;
    lapseShells(this.#sql, real - SHELL_KEPT_MS, real - PEARL_KEPT_MS);
    const shell = nextShell(this.#sql);

    if (shell === null) {
      return false;
    }

    this.#paying = settle(
      this.#seeTo(coin, shell),
      "Seeing to a shell failed.",
      () => {
        this.#paying = null;
      }
    );

    return true;
  }

  /** Sends a shell that is owed, or asks after one that was sent. */
  async #seeTo(coin: CoinSettings, shell: ShellRow): Promise<void> {
    const purse = await this.#purseFor(coin);

    if (purse === null) {
      return;
    }

    if (shell.signature !== null && shell.last_valid !== null) {
      const fate = await fateOfShell(
        purse.rpc,
        shell.signature,
        shell.last_valid
      );

      if (fate === "landed" || fate === "failed") {
        endShell(this.#sql, shell.gift, fate);
        // There is less in the wallet now, so it is looked in again.
        this.#purseAt = 0;
      }

      if (fate === "expired") {
        takeBackShell(this.#sql, shell.gift, SHELL_TRIES);
      }

      return;
    }

    const ready = await prepareShell(purse, shell.wallet, shell.lamports);

    if (!ready.ok) {
      noteShellTrouble(this.#sql, shell.gift, ready.why);

      return;
    }

    // What it will go by is written down before it is sent, so that a
    // sending the reef never hears back from can still be asked after, and
    // is never sent a second time while the first might land.
    markShellSent(this.#sql, shell.gift, {
      lastValid: ready.lastValid,
      signature: ready.signed.signature,
    });

    try {
      await sendShell(purse.rpc, ready.signed.wire);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      noteShellTrouble(this.#sql, shell.gift, why);
      console.warn(`A shell could not be sent: ${why}`);
    }
  }

  /**
   * The shells the reef has sent, newest first, and what they come to. It
   * is what anyone could work out from Solana, set down in one place.
   */
  readShells(): ShellsPage {
    return ledgerOf(
      landedShells(this.#sql, SHELLS_SHOWN),
      landedTotals(this.#sql)
    );
  }

  /** Waits for the shell that is being seen to, if one is. */
  async whenPaid(): Promise<void> {
    await this.#paying;
  }

  /** Waits for Kotako's coin to be read, if it is being. */
  async whenCounted(): Promise<void> {
    await this.#counting;
  }

  /**
   * Gives the reef a pocket for Kotako, begun with so much SOL, and a market
   * to ask in place of the real one. Only tests do this.
   */
  usePocket(sol: string, send: Send): void {
    this.#pocketSol = sol;
    this.#market = send;
  }

  /**
   * Kotako's pocket, on a reef where it has one: how it is run, and what it
   * began with.
   */
  #pocketSettings(): PocketSettings | null {
    return this.#pocketSol === null
      ? readPocketSettings(
          this.env.POCKET,
          this.env.POCKET_SOL,
          this.env.JUPITER_API_KEY
        )
      : readPocketSettings("practice", this.#pocketSol, undefined);
  }

  /** How many sand dollars the pocket began with, or null on a reef with none. */
  #pocketBegan(): number | null {
    const settings = this.#pocketSettings();

    return settings === null ? null : sandDollars(settings.seed);
  }

  /** The pocket as it is kept, or as it begins before anything is kept. */
  #pocket(settings: PocketSettings): PocketState {
    return loadPocket(this.#sql) ?? newPocket(settings.seed);
  }

  /**
   * Sees to Kotako's pocket, if the reef has one and there is anything to
   * see to, and returns without waiting for it: prices what Kotako holds,
   * finds the turtle's shells afresh, has the turtle take back any shell
   * that has reached its floor or its target, and makes the swaps that are
   * waiting. It asks only the market and Solana, sends nothing and costs
   * nothing, so it goes on while Kotako is paused or asleep.
   *
   * One round is under way at a time, and asks its questions one after
   * another, so the market is never asked faster than it allows.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  tendPocket(real: number = Date.now()): boolean {
    const settings = this.#pocketSettings();
    const world = loadWorld(this.#sql);

    if (settings === null || world === null || this.#trading !== null) {
      return false;
    }

    const state = this.#pocket(settings);
    const scanDue = real - state.scannedAt >= SCAN_EVERY_MS;

    const pricesDue =
      state.holdings.length > 0 && real - state.pricedAt >= PRICES_EVERY_MS;

    if (!scanDue && !pricesDue && waitingTrades(this.#sql).length === 0) {
      return false;
    }

    // Both are asked for now, whatever comes of the asking: a market that
    // cannot be reached is tried again when they are next due, and no sooner.
    const begun: PocketState = {
      ...state,
      pricedAt: real,
      scannedAt: scanDue ? real : state.scannedAt,
    };

    savePocket(this.#sql, begun);

    this.#trading = settle(
      this.#round(settings, begun, {
        day: dayNumber(world.creature, readClock(this.#clock(real), real)),
        real,
        scanDue,
      }),
      "Seeing to Kotako's pocket failed.",
      () => {
        this.#trading = null;
      }
    );

    return true;
  }

  /** Waits for the round of the pocket that is under way, if one is. */
  async whenTraded(): Promise<void> {
    await this.#trading;
  }

  /** One round of the pocket's errands, each saved as it is done. */
  async #round(
    settings: PocketSettings,
    begun: PocketState,
    { day, real, scanDue }: { day: number; real: number; scanDue: boolean }
  ): Promise<void> {
    const ask = createMarket({
      gapMs: this.#market === null ? MARKET_GAP_MS : 0,
      key: settings.key,
      send: this.#market ?? fetch,
      wait: pause,
    });

    const prices = await readPrices(ask, [
      SOL_MINT,
      ...begun.holdings.map(({ mint }) => mint),
    ]);

    const solUsd = prices.get(SOL_MINT)?.usd ?? null;
    let state = priced(begun, prices, solUsd, real);
    savePocket(this.#sql, state);

    if (scanDue && solUsd !== null) {
      state = await this.#scanFor(ask, state, solUsd);
      savePocket(this.#sql, state);
    }

    this.#queueExits(state, day, real);

    for (const trade of waitingTrades(this.#sql)) {
      // One after another, as every question to the market is.
      // oxlint-disable-next-line no-await-in-loop
      state = await this.#make(ask, state, trade);
    }

    if (real - state.worthAt >= WORTH_EVERY_MS) {
      state = { ...state, worthAt: real };
      this.ctx.storage.transactionSync(() => {
        noteWorth(this.#sql, real, worthOf(state));
        savePocket(this.#sql, state);
      });
    }
  }

  /**
   * The pocket with the turtle's shells found afresh. A scan that fails
   * leaves the turtle with what it carried, and is noted for whoever runs
   * the reef: the swaps that are waiting are made all the same.
   */
  async #scanFor(
    ask: AskMarket,
    state: PocketState,
    solUsd: number
  ): Promise<PocketState> {
    const rpcUrl: string = this.env.SOLANA_RPC_URL;

    try {
      const { wares } = await scan({
        ask,
        buyUsd: (buyLamports(state, "full") / LAMPORTS_A_SOL) * solUsd,
        // The reef's own coin is never one of the turtle's shells.
        never: [this.env.COIN_MINT],
        rpc: createRpc(rpcUrl, this.#solana ?? fetch),
      });

      return { ...state, wares: nameWares(state, wares) };
    } catch (error) {
      console.warn(`The turtle's shells could not be found: ${whyOf(error)}`);

      return state;
    }
  }

  /**
   * Has the turtle take back each shell that has reached its floor or its
   * target, by writing the sale down to be made. One that is already
   * written down is not written again.
   */
  #queueExits(state: PocketState, day: number, real: number): void {
    const waiting = new Set(waitingTrades(this.#sql).map(({ mint }) => mint));
    const at = readClock(this.#clock(real), real);

    for (const { cause, holding } of exitsDue(state)) {
      if (!waiting.has(holding.mint)) {
        queueTrade(this.#sql, {
          at,
          callId: null,
          cause,
          day,
          decimals: holding.decimals,
          floor: null,
          mint: holding.mint,
          realAt: real,
          shell: holding.shell,
          side: "sell",
          size: null,
          symbol: holding.symbol,
          target: null,
          why: null,
        });
      }
    }
  }

  /**
   * Makes one swap that was waiting, and gives back the pocket after it.
   * What came of it is written down with the pocket as it then is, in one
   * go. A buy of a shell the turtle no longer carries is not made, nor is
   * any swap that has waited too long. A sale the turtle tried unasked and
   * could not make is forgotten, and tried again when the shell is next
   * priced.
   */
  async #make(
    ask: AskMarket,
    state: PocketState,
    trade: TradeRow
  ): Promise<PocketState> {
    const held = state.holdings.find(({ mint }) => mint === trade.mint);
    const ware = state.wares.find(({ mint }) => mint === trade.mint);
    const fill = await fillFor(ask, state, trade);
    const realAt = Date.now();
    let after = state;

    if (fill.ok && trade.side === "buy" && ware !== undefined) {
      after = afterBuy(state, {
        at: realAt,
        floor: trade.floor ?? FLOOR_MOST,
        lamports: fill.lamports,
        raw: fill.raw,
        target: trade.target ?? TARGET_MOST,
        ware,
      });
    } else if (fill.ok) {
      after = afterSale(state, trade.mint, fill.lamports);
    }

    this.ctx.storage.transactionSync(() => {
      savePocket(this.#sql, after);

      if (fill.ok) {
        endTrade(
          this.#sql,
          trade.id,
          {
            cost: trade.side === "sell" ? (held?.cost ?? null) : null,
            lamports: fill.lamports,
            made: true,
            raw: fill.raw,
          },
          realAt
        );
      } else if (trade.cause === "asked") {
        endTrade(
          this.#sql,
          trade.id,
          { made: false, trouble: fill.trouble },
          realAt
        );
      } else {
        dropTrade(this.#sql, trade.id);
      }
    });

    return after;
  }

  /**
   * Tells Kotako, and viewers, how any swap that is over went. It is told
   * as news, so the mind hears of it at its next turn. Nothing is told
   * while a heartbeat is running, which keeps its own copy of the news.
   */
  tellTrades(at: number): boolean {
    const loop = loadLoop(this.#sql);
    const over = this.#beating === null ? untoldTrades(this.#sql) : [];

    if (loop === null || over.length === 0) {
      return false;
    }

    const news = over.map((trade): WorldEvent => ({
      ...newsOfTrade(tradeToldOf(trade)),
      at,
      kind: "traded",
      link: POCKET_PAGE,
    }));

    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });

      for (const trade of over) {
        markTradeTold(this.#sql, trade.id, at);
      }
    });
    this.#publish();

    return true;
  }

  /**
   * Why Kotako cannot make a swap with the turtle, or null if it can. The
   * world has already said Kotako is at the Pass with a swap that says what
   * it must. This says whether the reef has a pocket, whether the turtle
   * has the shell or Kotako holds it, and whether the pocket's own rules
   * allow it.
   */
  #noSwap(
    action: Extract<Action, { type: "buy_shell" | "sell_shell" }>,
    day: number
  ): string | null {
    const settings = this.#pocketSettings();

    if (settings === null) {
      return "The turtle has nothing to swap.";
    }

    const state = this.#pocket(settings);
    const asked = tradesAskedOn(this.#sql, day);

    return action.type === "buy_shell"
      ? whyNotBuy(state, settings, action, asked)
      : whyNotSell(state, action.shell, asked);
  }

  /** The pocket as Kotako finds it on a turn, or null on a reef with none. */
  #pocketFor(
    { at, day, landmark, place }: Observation,
    { cooldowns, creature }: Pick<World, "cooldowns" | "creature">
  ): Observation["pocket"] {
    const settings = this.#pocketSettings();

    if (settings === null) {
      return null;
    }

    const there = place === TRADE_PLACE && landmark === null;

    // Kotako has looked in on the turtle today if it is with it now, or has
    // come to the Pass since the day began: every arrival is written down.
    const looked =
      there ||
      eventsBetween(this.#sql, dayBeganAt(creature, day), at + 1).some(
        ({ kind, text }) => kind === "arrived" && text === AT_THE_TURTLE
      );

    return pocketSeen(
      this.#pocket(settings),
      settings,
      there
        ? {
            readyInSeconds: Math.max(
              0,
              Math.ceil(((cooldowns[TRADE_KEY] ?? 0) - at) / SECOND)
            ),
            tradesToday: tradesAskedOn(this.#sql, day),
          }
        : null,
      looked
    );
  }

  /**
   * Kotako's pocket and every swap it has made, for anyone to read, or null
   * on a reef where Kotako has none. Here each shell is shown as the coin
   * it is, which is never told to Kotako.
   */
  readPocket(): PocketPage | null {
    const settings = this.#pocketSettings();

    return settings === null
      ? null
      : pageOf(settings, {
          line: worthLine(this.#sql, WORTH_SHOWN),
          state: this.#pocket(settings),
          totals: tradeTotals(this.#sql),
          trades: latestTrades(this.#sql, TRADES_SHOWN),
        });
  }

  /** Swaps how X is asked for things. Only tests do this. */
  useX(ask: Ask): void {
    this.#xAsk = ask;
  }

  /** Who Kotako is signed in to X as, if X is set up and Kotako is signed in. */
  #signedIn(kept = loadX(this.#sql)): (XAccount & { since: number }) | null {
    const app = this.#x();
    const { account, tokens } = kept;

    return app !== null &&
      tokens !== null &&
      account !== null &&
      sameHandle(account.handle, app.handle)
      ? account
      : null;
  }

  /** Any answer still on its way from X belongs to the old session. */
  #replaceXSession(): void {
    this.#xSession += 1;
    this.#renewing = null;
  }

  /**
   * Whether a post of Kotako's may carry a drawing: Kotako is signed in to
   * X, the sign-in lets pictures be put up, and there is something to draw
   * them with.
   */
  #drawsForPosts(seed: number): boolean {
    const { tokens } = loadX(this.#sql);

    return (
      this.#signedIn() !== null &&
      tokens?.media === true &&
      this.#makerFor(seed) !== null
    );
  }

  /** Notes what went wrong when X was asked for something, and when. */
  #noteX(why: string): void {
    saveX(this.#sql, {
      ...loadX(this.#sql),
      trouble: { at: Date.now(), why },
    });
  }

  /**
   * Begins signing Kotako in to X, on an admin's word. It answers with the
   * address to go to, in a browser that is signed in to X as Kotako, to say
   * there that the app may post. X sends the browser back with a ticket
   * that only this could have made, which is good once and for a few
   * minutes.
   */
  async connectX(origin: string): Promise<XConnect> {
    const app = this.#x();

    if (app === null) {
      return { ok: false, why: "off" };
    }

    const state = randomWord();
    const verifier = randomWord();
    const redirect = `${origin}${X_CALLBACK}`;

    this.#xAttempt += 1;
    saveX(this.#sql, {
      ...loadX(this.#sql),
      signingIn: { redirect, state, until: Date.now() + SIGN_IN_MS, verifier },
    });

    const challenge = await challengeFor(verifier);

    return {
      ok: true,
      url: authorizeUrl({ challenge, clientId: app.clientId, redirect, state }),
    };
  }

  /**
   * Finishes a sign-in with what X sent the browser back with. A browser
   * coming back from X cannot show the admin secret, so the ticket stands in
   * for it: nothing is done for one that an admin's request did not just
   * make. The code is exchanged for tokens, X is asked whose they are, and
   * they are kept only if they are the one account Kotako is to have. An
   * empty code means the person said no.
   */
  async finishX(state: string, code: string): Promise<XOutcome> {
    const app = this.#x();
    const kept = loadX(this.#sql);
    const { signingIn } = kept;

    if (
      app === null ||
      signingIn === null ||
      signingIn.state !== state ||
      signingIn.until < Date.now()
    ) {
      return "expired";
    }

    // The ticket is good once, however this goes.
    const attempt = this.#xAttempt;
    saveX(this.#sql, { ...kept, signingIn: null });

    if (code === "") {
      return "refused";
    }

    try {
      const tokens = await exchangeCode(
        app,
        { code, redirect: signingIn.redirect, verifier: signingIn.verifier },
        Date.now()
      );

      if (attempt !== this.#xAttempt) {
        return "expired";
      }

      const account = await whoAmI(app.ask, tokens.access);

      if (attempt !== this.#xAttempt) {
        return "expired";
      }

      if (!sameHandle(account.handle, app.handle)) {
        return "wrong";
      }

      this.#replaceXSession();
      saveX(this.#sql, {
        ...loadX(this.#sql),
        // Only what is written to Kotako from now on is read, unless an
        // admin asks for a look back.
        account: { ...account, since: Date.now() },
        backTo: null,
        sinceId: null,
        tokens,
        trouble: null,
      });

      return "connected";
    } catch (error) {
      warn(`Signing in to X failed: ${whyOf(error)}`);

      return "failed";
    }
  }

  /**
   * Signs Kotako out of X on an admin's word, and tells X that the tokens
   * are done with. Whatever X says to that, they are gone from here.
   */
  async disconnectX(): Promise<AdminPage | null> {
    const app = this.#x();
    const kept = loadX(this.#sql);

    this.#xAttempt += 1;
    this.#replaceXSession();
    saveX(this.#sql, {
      ...kept,
      account: null,
      backTo: null,
      signingIn: null,
      tokens: null,
      trouble: null,
    });

    if (app !== null && kept.tokens !== null) {
      try {
        await revokeToken(app, kept.tokens.refresh ?? kept.tokens.access);
      } catch (error) {
        warn(`X was not told that Kotako has signed out: ${whyOf(error)}`);
      }
    }

    return this.readAdmin();
  }

  /**
   * Renews the sign-in to X. If X will not renew it, the sign-in is over,
   * and Kotako stays signed out until an admin signs in again. If X could
   * not be reached, it is tried again the next time a token is wanted.
   */
  async #renew(app: XApp, before: Tokens): Promise<string | null> {
    const session = this.#xSession;

    try {
      const { refresh } = before;

      if (refresh === null) {
        throw new XError("X gave no way to renew the sign-in.", 401);
      }

      const tokens = await refreshTokens(
        app,
        refresh,
        Date.now(),
        before.media === true
      );

      if (session !== this.#xSession) {
        return null;
      }

      saveX(this.#sql, { ...loadX(this.#sql), tokens, trouble: null });

      return tokens.access;
    } catch (error) {
      if (session !== this.#xSession) {
        return null;
      }

      const why = whyOf(error);
      const kept = loadX(this.#sql);

      saveX(
        this.#sql,
        isRefused(error)
          ? {
              ...kept,
              account: null,
              tokens: null,
              trouble: { at: Date.now(), why: `Signed out: ${why}` },
            }
          : { ...kept, trouble: { at: Date.now(), why } }
      );
      warn(`The sign-in to X could not be renewed: ${why}`);

      return null;
    }
  }

  /**
   * A token to show X, renewed first if it is about to run out. Null if
   * Kotako is not signed in or the sign-in could not be renewed. Two things
   * that want one at the same moment share a renewal: X may take the old
   * token back as it hands over the new, and a second renewal with the old
   * one would then be turned away, and the sign-in lost.
   */
  async #xAccess(): Promise<string | null> {
    const app = this.#x();
    const kept = loadX(this.#sql);
    const { tokens } = kept;

    if (app === null || tokens === null || this.#signedIn(kept) === null) {
      return null;
    }

    if (!needsRenewing(tokens, Date.now())) {
      return tokens.access;
    }

    this.#renewing ??= this.#renew(app, tokens);
    const renewal = this.#renewing;

    try {
      return await renewal;
    } finally {
      if (this.#renewing === renewal) {
        this.#renewing = null;
      }
    }
  }

  /**
   * Starts sending the next thing Kotako wrote for X, if anything is
   * waiting, and returns without waiting for it. A post is marked as being
   * sent before X is asked, so that one cut short by a restart is never
   * sent a second time.
   */
  startPost(): boolean {
    const next = this.#posting === null ? nextPost(this.#sql) : null;

    if (next === null) {
      return false;
    }

    beginPost(this.#sql, next.id);
    this.#posting = settle(
      this.runFiber("post", () => this.#send(next)),
      "Sending a post to X failed.",
      () => {
        this.#posting = null;
      }
    );

    return true;
  }

  /**
   * Sends one post and notes what X calls it, or why it did not go. Nothing
   * goes out while Kotako is paused or the day's money is spent.
   */
  async #send(next: Queued): Promise<void> {
    let post: string | null = null;
    let error: string | null = null;
    let media: string | null = null;

    try {
      const session = this.#xSession;

      const access =
        this.#restUntil(Date.now()) === null ? await this.#xAccess() : null;

      if (
        access === null ||
        session !== this.#xSession ||
        this.#restUntil(Date.now()) !== null
      ) {
        error = KEPT_BACK.abed;
      } else if (next.mention !== null && !canAnswer(this.#sql, next.mention)) {
        error = KEPT_BACK.quiet;
      } else {
        media = await this.#putUp(access, next);
        post = await sendPost(this.#xAsk, access, {
          media,
          replyTo: next.mention,
          text: next.text,
        });
      }
    } catch (error_) {
      error = whyOf(error_);
      this.#noteX(error);
      warn(`A post could not be sent to X: ${error}`);
    }

    endPost(this.#sql, next.id, { error, pictured: media !== null, post });
  }

  /**
   * Puts the drawing that goes with a post up on X, with what it shows for
   * anyone who cannot see it, and answers with what X calls it. If it cannot
   * be put up, the post goes without it: the words are still Kotako's.
   */
  async #putUp(access: string, next: Queued): Promise<string | null> {
    if (next.picture === null) {
      return null;
    }

    let media: string | null = null;

    try {
      const kept = await this.env.PICTURES.get(next.picture);

      if (kept === null) {
        throw new Error("The drawing is not where it was kept.");
      }

      media = await uploadPicture(
        this.#xAsk,
        access,
        new Uint8Array(await kept.arrayBuffer())
      );
    } catch (error) {
      const why = whyOf(error);
      this.#noteX(why);
      warn(`A drawing could not be put up on X: ${why}`);

      return null;
    }

    try {
      await describePicture(this.#xAsk, access, {
        media,
        shows: next.shows ?? "",
      });
    } catch (error) {
      // The drawing goes all the same, only without its words.
      warn(`What a drawing shows could not be told to X: ${whyOf(error)}`);
    }

    return media;
  }

  /** Waits for whatever is being asked of X, or looked at from it, if anything is. */
  async whenX(): Promise<void> {
    await Promise.all([this.#posting, this.#asking, this.#weighing]);
  }

  /**
   * The post office Kotako writes through, the domain Kotako is on its
   * roster as and Kotako's key, if the settings for them are all given.
   * Null means there is no post, and nothing here ever asks a post office
   * for anything.
   */
  #mail(): MailSettings | null {
    const office: string = this.env.MAIL_OFFICE;
    const domain: string = this.env.MAIL_DOMAIN;

    return readMailSettings(office, domain, this.env.MAIL_KEY);
  }

  /** Swaps how the post office is asked for things. Only tests do this. */
  useMail(ask: AskOffice): void {
    this.#officeAsk = ask;
  }

  /**
   * What Kotako has to hand to use the post office. Null if the key Kotako
   * was given is no key, which is noted as what is wrong.
   */
  async #door(mail: MailSettings): Promise<Door | null> {
    this.#mailKey ??= privateKeyFrom(mail.key);
    const key = await this.#mailKey;

    if (key === null) {
      this.#noteMail("The key in MAIL_KEY is not the private half of a key.");

      return null;
    }

    return {
      ask: this.#officeAsk,
      domain: mail.domain,
      key,
      office: mail.office,
    };
  }

  /** Notes what went wrong when the post office was asked for something. */
  #noteMail(why: string): void {
    saveMail(this.#sql, {
      ...loadMail(this.#sql),
      trouble: { at: Date.now(), why },
    });
    warn(`The post: ${why}`);
  }

  /**
   * Who there is for Kotako to write to: the others on the roster of a post
   * office that has Kotako on it too. Nobody, where there is no post.
   */
  #penFriends(): readonly Listed[] {
    const mail = this.#mail();
    const { creatures } = loadMail(this.#sql);

    return mail !== null && isListed(creatures, mail.domain)
      ? othersOn(creatures, mail.domain)
      : [];
  }

  /**
   * How many letters wait under the Mooring's block for Kotako to collect.
   * None, where there is no post.
   */
  #lettersIn(): number {
    return this.#mail() === null ? 0 : lettersWaiting(this.#sql);
  }

  /**
   * Starts asking the post office who is on its roster and what has been
   * written to Kotako, if it is time to, and returns without waiting for
   * the answer. Asking costs nothing, but each letter taken in is looked
   * at, which does. So nothing is asked for that there is nothing to look
   * at it with, or while Kotako is paused or the day's money is spent.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  checkMail(real: number = Date.now()): boolean {
    const world = loadWorld(this.#sql);
    const mail = this.#mail();
    const kept = loadMail(this.#sql);

    if (
      world === null ||
      mail === null ||
      this.#collecting !== null ||
      real - kept.askedAt < MAIL_EVERY_MS ||
      this.#judgeFor() === null ||
      this.#restUntil(real) !== null
    ) {
      return false;
    }

    // It has been asked now, whatever comes of the asking.
    saveMail(this.#sql, { ...kept, askedAt: real });
    this.#collecting = settle(
      this.runFiber("mail", () => this.#collect(mail, real)),
      "Collecting Kotako's mail failed.",
      () => {
        this.#collecting = null;
      }
    );

    return true;
  }

  /**
   * Asks the post office who is on its roster, and for what has been
   * written to Kotako since the last letter taken in. A Kotako that is not
   * on the roster has no mail to ask for.
   */
  async #collect(mail: MailSettings, real: number): Promise<void> {
    const door = await this.#door(mail);

    if (door === null) {
      return;
    }

    const creatures = await readCreatures(door);

    if (creatures === null) {
      this.#noteMail("The post office could not say who is on its roster.");

      return;
    }

    const letters = isListed(creatures, mail.domain)
      ? await collectMail(door, loadMail(this.#sql).after)
      : [];

    if (letters === null) {
      saveMail(this.#sql, { ...loadMail(this.#sql), creatures });
      this.#noteMail("The post office could not hand over Kotako's mail.");

      return;
    }

    this.ctx.storage.transactionSync(() => {
      let { after } = loadMail(this.#sql);

      // Oldest first, and no further than there is room for. What is left
      // stays at the post office, to be asked for again.
      for (const letter of letters) {
        if (!this.#takeLetterIn(letter, creatures, mail.domain, real)) {
          break;
        }

        after = Math.max(after, letter.id);
      }

      saveMail(this.#sql, {
        ...loadMail(this.#sql),
        after,
        creatures,
        trouble: null,
      });
    });
  }

  /**
   * Writes down one letter to Kotako: to be looked at, or let go at the
   * door. Nobody has more than a few letters looked at in a day, however
   * many they write, and what is let go is kept without its words. It
   * answers false, and writes nothing, if there is no room for a letter
   * that would be looked at: enough are held already, or the day's share
   * has been looked at.
   */
  #takeLetterIn(
    letter: Letter,
    creatures: readonly Listed[],
    me: string,
    real: number
  ): boolean {
    const sifted = siftLetter(letter, creatures, me);
    const today = spendingDayStart(real);

    if (!sifted.take) {
      takeLetter(this.#sql, {
        domain: clip(letter.from, DOMAIN_KEPT),
        id: letter.id,
        name: null,
        realAt: real,
        text: null,
        why: sifted.why,
      });

      return true;
    }

    // A writer's letters past their share are let go without waiting on
    // room, so that one who writes a great many holds nobody else's up.
    const crowded =
      lettersLookedAtFrom(this.#sql, sifted.domain, today) >=
      LETTERS_PER_WRITER;

    const full =
      lettersLookedAtSince(this.#sql, today) >= LETTERS_READ_PER_DAY ||
      lettersHeld(this.#sql) >= LETTERS_HELD;

    if (full && !crowded) {
      return false;
    }

    takeLetter(this.#sql, {
      domain: sifted.domain,
      id: letter.id,
      name: crowded ? null : sifted.name,
      realAt: real,
      text: crowded ? null : sifted.text,
      why: crowded ? "crowded" : null,
    });

    return true;
  }

  /**
   * Starts looking at the next letter to Kotako, if there is one and
   * something to look at it with, and returns without waiting.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  startLooking(real: number = Date.now()): boolean {
    const world = loadWorld(this.#sql);
    const judge = world === null ? null : this.#judgeFor();

    if (
      world === null ||
      judge === null ||
      this.#looking !== null ||
      this.#restUntil(real) !== null
    ) {
      return false;
    }

    const next = nextLetter(this.#sql, real, LETTER_RETRY_MS);

    if (next === null) {
      return false;
    }

    beginLooking(this.#sql, next.id);
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#looking = settle(
      this.runFiber("letter-in", () => this.#lookAt(judge, moderate, next)),
      "Looking at a letter to Kotako failed.",
      () => {
        this.#looking = null;
      }
    );

    return true;
  }

  /**
   * Looks at one letter to Kotako, as a note on the doorstep is looked at.
   * Whoever wrote it is on the post office's roster, and its words are a
   * stranger's all the same. They are checked first, with the check that
   * Kotako's own words get. What passes goes to the judge that looks at
   * gifts, as a note, and only a letter the judge would have Kotako keep
   * is ever left under the Mooring's block for Kotako.
   */
  async #lookAt(
    judge: Judge,
    moderate: Moderate,
    letter: Arrived
  ): Promise<void> {
    let spend: Spend | null = null;
    let why: DroppedLetter | null = "unfit";
    let failed = false;

    try {
      if (await isFitToShow(moderate, `${letter.name}: ${letter.text}`)) {
        const judging = await judge(
          {
            from: letter.name,
            kind: "note",
            note: letter.text,
            picture: null,
          },
          AbortSignal.timeout(JUDGE_LIMIT_MS)
        );

        ({ spend } = judging);
        const { outcome } = judging.judged;
        why = outcome === "kept" ? null : outcome;
      }
    } catch (error) {
      failed = true;
      spend = error instanceof TurnError ? error.spend : spend;
      warn(`Looking at a letter to Kotako failed: ${whyOf(error)}`);
    }

    endLooking(this.#sql, letter.id, {
      attempts: LETTER_ATTEMPTS,
      failed,
      realAt: Date.now(),
      spend,
      why,
    });
    this.#publish();
  }

  /**
   * Has Kotako take the letters out of the hollow under the Mooring's
   * block, if Kotako is at the Mooring and awake, and tells Kotako and
   * viewers what each says. It is told as news, and never while a heartbeat
   * is running. As with a gift, the mind is due a turn at once to hear of
   * it. What Kotako read long enough ago and never answered is let go.
   *
   * What has waited too long is judged by real time, which is given so that
   * the tests can choose it.
   */
  tellLetters(at: number, real: number = Date.now()): boolean {
    lapseLetters(this.#sql, real - LETTER_WAITS_MS);

    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);
    const mail = this.#mail();

    if (
      world === null ||
      loop === null ||
      mail === null ||
      this.#beating !== null
    ) {
      return false;
    }

    // Where Kotako has got to by now, as the doorstep is looked at.
    const { activity } = advanceWorld(world, at).world.creature;
    const there = atPost(activity) && !isSleepTime(at);
    const found = there ? waitingLetters(this.#sql) : [];

    if (found.length === 0) {
      return false;
    }

    const news = found.map((letter) =>
      newsOfLetter(
        {
          before: lastWrittenTo(this.#sql, letter.domain),
          link: threadLink(mail.office, mail.domain, letter.domain),
          name: letter.name,
          text: letter.text,
        },
        at
      )
    );

    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, {
        ...loop,
        inbox: [...loop.inbox, ...news],
        nextBeatAt:
          loop.failures === 0 ? Math.min(loop.nextBeatAt, at) : loop.nextBeatAt,
      });

      for (const letter of found) {
        markLetterRead(this.#sql, letter.id, { at, realAt: real });
      }
    });
    this.#publish();

    return true;
  }

  /**
   * Starts posting the next letter Kotako wrote, once Kotako has finished
   * writing it, and returns without waiting for it. A letter is marked as
   * being posted before the post office is asked, so that one cut short by
   * a restart is never posted a second time.
   */
  startMail(at: number): boolean {
    const mail = this.#mail();

    const next =
      mail === null || this.#mailing !== null
        ? null
        : nextLetterOut(this.#sql, at - WRITE_SECONDS * SECOND);

    if (mail === null || next === null) {
      return false;
    }

    beginPosting(this.#sql, next.id);
    this.#mailing = settle(
      this.runFiber("letter", () => this.#post(mail, next)),
      "Posting a letter of Kotako's failed.",
      () => {
        this.#mailing = null;
      }
    );

    return true;
  }

  /**
   * Posts one letter and notes the number the post office gave it, or why
   * it did not go. Nothing goes out while Kotako is paused or the day's
   * money is spent.
   */
  async #post(mail: MailSettings, next: QueuedLetter): Promise<void> {
    let letter: number | null = null;
    let error: string | null = "Posting it was cut short.";

    try {
      const door =
        this.#restUntil(Date.now()) === null ? await this.#door(mail) : null;

      if (door === null) {
        error = "Kotako has no key to sign a letter, or is being kept in bed.";
      } else {
        const posted = await postLetter(door, {
          body: next.text,
          id: crypto.randomUUID(),
          now: Date.now(),
          to: next.domain,
        });

        if (posted.ok) {
          letter = posted.letter.id;
          error = null;
        } else {
          error = `The post office would not take a letter: ${clip(posted.why, WHY_KEPT)}.`;
          this.#noteMail(error);
        }
      }
    } finally {
      endPosting(this.#sql, next.id, { error, letter });
    }
  }

  /** Waits for whatever is being asked of the post office, or looked at from it. */
  async whenMail(): Promise<void> {
    await Promise.all([this.#mailing, this.#collecting, this.#looking]);
  }

  /**
   * Tells Kotako, and viewers, what became of any letter Kotako wrote. It
   * is told as news, as what Kotako reads is, and never while a heartbeat
   * is running.
   */
  tellMailed(at: number): boolean {
    const loop = loadLoop(this.#sql);
    const mail = this.#mail();

    const over =
      this.#beating === null && mail !== null ? untoldPosted(this.#sql) : [];

    if (loop === null || mail === null || over.length === 0) {
      return false;
    }

    const news = over.map((posted) =>
      newsOfPosted(
        {
          link: threadLink(mail.office, mail.domain, posted.domain),
          name: posted.name,
          sent: posted.letter !== null,
          text: posted.text,
        },
        at
      )
    );

    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });

      for (const posted of over) {
        markPostedTold(this.#sql, posted.id, at);
      }
    });
    this.#publish();

    return true;
  }

  /**
   * What there is to do by post, for a Kotako with anyone to write to: who
   * they are, how many of the day's letters are left, and whose letters
   * Kotako has read and not answered.
   */
  #mailFor(observation: Observation): Observation["mail"] {
    const friends = this.#penFriends();

    if (friends.length === 0) {
      return null;
    }

    return {
      creatures: friends.map((friend) => nameOf(friend)),
      lettersLeft: Math.max(
        0,
        LETTERS_PER_DAY - lettersWrittenOn(this.#sql, observation.day)
      ),
      unanswered: unansweredLetters(this.#sql).map(({ name, text }) => ({
        from: name,
        text,
      })),
    };
  }

  /**
   * Why Kotako cannot write a letter just now, as Kotako is told it, or
   * null if Kotako can. The world has already said the words could go in
   * one. This says whether there is anyone by that name to write to, any
   * post going out, and any of the day's letters left.
   */
  #unwritable(
    action: Extract<Action, { type: "write" }>,
    day: number
  ): string | null {
    const mail = this.#mail();
    const friends = this.#penFriends();

    if (mail === null || friends.length === 0) {
      return "Nothing is going up the buoy's chain just now.";
    }

    const { creatures } = loadMail(this.#sql);

    if (findCreature(action.to, creatures, mail.domain) === null) {
      return `There is nobody of that name to write to. You can write to ${namesIn(friends.map((friend) => nameOf(friend)))}.`;
    }

    if (lettersWrittenOn(this.#sql, day) >= LETTERS_PER_DAY) {
      return "You have written all your letters for today.";
    }

    return setOutLetter(action.text) === null
      ? "The post office would not take that letter as it is written."
      : null;
  }

  /** Kotako's post, for the admin page. */
  #mailSeen(real: number, day: number): MailSeen {
    const mail = this.#mail();
    const { creatures, trouble } = loadMail(this.#sql);

    return {
      creatures:
        mail === null
          ? []
          : othersOn(creatures, mail.domain).map((other) => nameOf(other)),
      domain: mail?.domain ?? null,
      listed: mail !== null && isListed(creatures, mail.domain),
      office: mail?.office ?? null,
      read: lettersTakenSince(this.#sql, spendingDayStart(real)),
      trouble,
      unanswered: unansweredLetters(this.#sql).length,
      waiting: lettersWaiting(this.#sql),
      written: lettersWrittenOn(this.#sql, day),
    };
  }

  /**
   * Tells Kotako, and viewers, what became of anything Kotako wrote for X. It
   * is told as news, as what Kotako reads is, and never while a heartbeat is
   * running.
   */
  tellPosts(at: number): boolean {
    const loop = loadLoop(this.#sql);
    const over = this.#beating === null ? untoldPosts(this.#sql) : [];

    if (loop === null || over.length === 0) {
      return false;
    }

    const news = over.map((sent) => newsOfPost(sent, at));
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });

      for (const sent of over) {
        markPostTold(this.#sql, sent.id, at);
      }
    });
    this.#publish();

    return true;
  }

  /**
   * Has Kotako read what was written to it on X in the hours before it was
   * signed in, on an admin's word. Nothing written before a sign-in is read
   * otherwise. It is asked for the next time X is asked anything, without
   * the usual wait, and is taken in as anything else is:
   * sifted, checked and judged, a few from each person and so many at once.
   */
  lookBackOnX(hours: number): LookBack {
    const me = this.#signedIn();

    if (me === null) {
      return { ok: false, why: "off" };
    }

    const from = lookBackFrom(me.since, hours);

    if (from === null) {
      return { ok: false, why: "hours" };
    }

    saveX(this.#sql, { ...loadX(this.#sql), askedAt: 0, backTo: from });

    return { from, ok: true, until: me.since };
  }

  /**
   * Count every post X hands over, even one already seen. Older worlds
   * have only the posts themselves to count from.
   */
  #readsToday(real: number, kept: XState): number {
    const day = spendingDayStart(real);

    return kept.reads?.day === day
      ? kept.reads.count
      : mentionsReadSince(this.#sql, day);
  }

  /**
   * Starts asking X what has been written to Kotako, if it is time to, and
   * returns without waiting for the answer. X charges for every post it
   * hands over, so it is asked for only so many at a time, and not at all
   * once a day's share has been read. Being asked costs nothing, so it is
   * asked often, and left alone for a while after an asking that went
   * wrong. Nothing is asked for that there is nothing to look at it with,
   * or while Kotako is paused or the day's money is spent.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  checkMentions(real: number = Date.now()): boolean {
    const world = loadWorld(this.#sql);
    const kept = loadX(this.#sql);
    const me = this.#signedIn(kept);

    if (
      world === null ||
      me === null ||
      this.#asking !== null ||
      real - kept.askedAt < MENTIONS_EVERY_MS ||
      this.#judgeFor() === null ||
      this.#restUntil(real) !== null
    ) {
      return false;
    }

    const read = this.#readsToday(real, kept);

    if (MENTIONS_READ_PER_DAY - read < MENTIONS_MINIMUM) {
      return false;
    }

    // It has been asked now, whatever comes of the asking. A look back is
    // tried once: if it comes to nothing, an admin can ask for it again.
    saveX(this.#sql, { ...kept, askedAt: real, backTo: null });
    this.#asking = settle(
      this.runFiber("mentions", () => this.#ask(me, real, kept.backTo, read)),
      "Reading what was written to Kotako on X failed.",
      () => {
        this.#asking = null;
      }
    );

    return true;
  }

  /**
   * Asks X what has been written to Kotako since the last look, and takes it
   * in. Given a time to read back to, it asks instead for what was written
   * between then and the sign-in: the same number of posts, taken in the
   * same way, with where the usual reading has got to left as it was.
   */
  async #ask(
    me: XAccount & { since: number },
    real: number,
    backTo: number | null,
    read: number
  ): Promise<void> {
    try {
      const session = this.#xSession;
      const access = await this.#xAccess();

      if (access === null || session !== this.#xSession) {
        return;
      }

      const { sinceId } = loadX(this.#sql);

      const asked =
        backTo === null
          ? { sinceId, startAt: me.since }
          : { endAt: me.since, sinceId: null, startAt: backTo };

      const { newestId, posts } = await readMentions(this.#xAsk, access, {
        ...asked,
        most: Math.min(MENTIONS_ASKED, MENTIONS_READ_PER_DAY - read),
        userId: me.id,
      });

      const reads = { count: read + posts.length, day: spendingDayStart(real) };

      if (session !== this.#xSession) {
        // The old account's words go no further. The reads still cost us.
        saveX(this.#sql, { ...loadX(this.#sql), reads });

        return;
      }

      this.ctx.storage.transactionSync(() => {
        // X hands them over newest first. Whoever wrote first is looked at
        // first.
        for (const post of posts.toReversed()) {
          this.#takeIn(post, me, real);
        }

        // The newest thing read on a look back is older than the sign-in,
        // and is not where the usual reading goes on from.
        saveX(this.#sql, {
          ...loadX(this.#sql),
          reads,
          sinceId: backTo === null ? (newestId ?? sinceId) : sinceId,
        });
      });
    } catch (error) {
      const why = whyOf(error);
      this.#noteX(why);
      // X is left alone for a while, and not asked again in a moment.
      saveX(this.#sql, {
        ...loadX(this.#sql),
        askedAt: real + MENTIONS_AFTER_TROUBLE_MS - MENTIONS_EVERY_MS,
      });
      warn(`What was written to Kotako on X could not be read: ${why}`);
    }
  }

  /**
   * Writes down one post that names Kotako: to be looked at, or let go at
   * the door. Someone who asks Kotako to stop is never written to again, and
   * nobody has more than a few things taken in a day, however much they
   * write. What is let go is kept without its words.
   */
  #takeIn(post: Mentioned, me: XAccount, real: number): void {
    const sifted = sift(post, me);
    let why: Dropped | null = sifted.take ? null : sifted.why;

    if (sifted.take && isQuiet(this.#sql, sifted.author)) {
      why = "quiet";
    } else if (
      sifted.take &&
      (takenInFrom(this.#sql, sifted.author, spendingDayStart(real)) >=
        MENTIONS_PER_AUTHOR ||
        mentionsHeld(this.#sql) >= MENTIONS_WAITING)
    ) {
      why = "crowded";
    }

    if (why === "stop" && sifted.author !== null) {
      hush(this.#sql, sifted.author, real);
    }

    takeMention(this.#sql, {
      author: sifted.author,
      handle: sifted.take && why === null ? sifted.handle : null,
      id: post.id,
      realAt: real,
      text: sifted.take && why === null ? sifted.text : null,
      why,
    });
  }

  /**
   * Starts looking at the next thing written to Kotako on X, if there is one
   * and something to look at it with, and returns without waiting.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  startWeighing(real: number = Date.now()): boolean {
    const world = loadWorld(this.#sql);
    const judge = world === null ? null : this.#judgeFor();

    if (
      world === null ||
      judge === null ||
      this.#weighing !== null ||
      this.#restUntil(real) !== null
    ) {
      return false;
    }

    const next = nextMention(this.#sql, real, MENTION_RETRY_MS);

    if (next === null) {
      return false;
    }

    beginWeighing(this.#sql, next.id);
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#weighing = settle(
      this.runFiber("mention", () => this.#weigh(judge, moderate, next)),
      "Looking at what was written to Kotako on X failed.",
      () => {
        this.#weighing = null;
      }
    );

    return true;
  }

  /**
   * Looks at one thing written to Kotako, as a note on the doorstep is
   * looked at. The words and the name they came under are checked first,
   * with the check that Kotako's own words get, which costs nothing. What
   * passes goes to the judge that looks at gifts, as a note from a visitor,
   * and only what the judge would have Kotako keep is ever told to Kotako.
   */
  async #weigh(
    judge: Judge,
    moderate: Moderate,
    mention: Mention
  ): Promise<void> {
    let spend: Spend | null = null;
    let why: Dropped | null = "unfit";
    let failed = false;

    try {
      if (await isFitToShow(moderate, `${mention.handle}: ${mention.text}`)) {
        const judging = await judge(
          {
            from: mention.handle,
            kind: "note",
            note: mention.text,
            picture: null,
          },
          AbortSignal.timeout(JUDGE_LIMIT_MS)
        );

        ({ spend } = judging);
        const { outcome } = judging.judged;
        why = outcome === "kept" ? null : outcome;
      }
    } catch (error) {
      failed = true;
      spend = error instanceof TurnError ? error.spend : spend;
      warn(
        `Looking at what was written to Kotako on X failed: ${whyOf(error)}`
      );
    }

    endWeighing(this.#sql, mention.id, {
      attempts: MENTION_ATTEMPTS,
      failed,
      realAt: Date.now(),
      spend,
      why,
    });
  }

  /**
   * Tells Kotako, and viewers, of anything written to Kotako on X that has
   * been looked at and is fit to hear, and lets go of what has waited a day
   * for an answer. It is told as news, and never while a heartbeat is
   * running. Like a gift, it brings the mind's next turn forward, so that
   * whoever wrote is not kept waiting: the heartbeat gives the mind a turn
   * at once, in the middle of anything but a sleep.
   *
   * What has waited too long is judged by real time, which is given so that
   * the tests can choose it.
   */
  tellMentions(at: number, real: number = Date.now()): boolean {
    lapseMentions(this.#sql, real - MENTION_WAITS_MS);

    const loop = loadLoop(this.#sql);
    const fresh = this.#beating === null ? untoldMentions(this.#sql) : [];

    if (loop === null || fresh.length === 0) {
      return false;
    }

    const news = fresh.map((mention) => newsOfMention(mention, at));
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, {
        ...loop,
        inbox: [...loop.inbox, ...news],
        // A mind that is failing keeps to its own pace.
        nextBeatAt:
          loop.failures === 0 ? Math.min(loop.nextBeatAt, at) : loop.nextBeatAt,
      });

      for (const mention of fresh) {
        markMentionTold(this.#sql, mention.id, at);
      }
    });
    this.#publish();

    return true;
  }

  /**
   * What there is to do on X, for a Kotako that is signed in: how much of
   * the day's writing is left, and who is waiting for an answer.
   */
  #xFor(observation: Observation): Observation["x"] {
    if (this.#signedIn() === null) {
      return null;
    }

    const written = writtenOn(this.#sql, observation.day);

    const readyAt = postReadyAt(written.postedAt);

    return {
      lastPostSeconds:
        written.postedAt === null
          ? null
          : Math.max(
              0,
              Math.floor((observation.at - written.postedAt) / SECOND)
            ),
      postReadyInSeconds: Math.max(
        0,
        Math.ceil((readyAt - observation.at) / SECOND)
      ),
      postsLeft: Math.max(0, POSTS_PER_DAY - written.posts),
      repliesLeft: Math.max(0, REPLIES_PER_DAY - written.replies),
      waiting: waitingMentions(this.#sql).map(({ handle, text }) => ({
        from: handle,
        text,
      })),
    };
  }

  /** Why an answer cannot be given, as Kotako is told it, or null if it can. */
  #unanswerable(to: string, replies: number): string | null {
    if (replies >= REPLIES_PER_DAY) {
      return "You have given all your answers for today.";
    }

    const name = tidyHandle(to) ?? "";

    return mentionFrom(this.#sql, name) === null
      ? `Nothing from @${name} is waiting for an answer.`
      : null;
  }

  /**
   * Why Kotako cannot write for X just now, as Kotako is told it, or null if
   * Kotako can, or if the action is nothing to do with X. The world has
   * already said the words could go out. This says whether there is
   * anywhere for them to go: Kotako is signed in, the day's share is not
   * used up, and an answer has something to answer.
   */
  #barred(action: Action, at: number, day: number): string | null {
    if (action.type === "play_with_fish") {
      return this.#noFish(at);
    }

    if (action.type === "write_to_calf") {
      return this.#noCalf(day);
    }

    if (action.type === "buy_shell" || action.type === "sell_shell") {
      return this.#noSwap(action, day);
    }

    if (action.type === "write") {
      return this.#unwritable(action, day);
    }

    if (action.type !== "post" && action.type !== "reply") {
      return null;
    }

    if (this.#signedIn() === null) {
      return "Your phone cannot reach X just now.";
    }

    const written = writtenOn(this.#sql, day);

    if (action.type === "reply") {
      return this.#unanswerable(action.to, written.replies);
    }

    if (written.posts >= POSTS_PER_DAY) {
      return "You have written all your posts for today.";
    }

    const readyAt = postReadyAt(written.postedAt);

    return readyAt > at
      ? `You wrote a post not long ago. Give it another ${describeSpan(readyAt - at)}.`
      : null;
  }

  /**
   * Why Kotako cannot write to the whale's calf, or null if Kotako can. The
   * world has already said Kotako is where the calf comes down. This says
   * whether the calf has a mind to read with, whether it is down there just
   * now, and whether the day's lines are used up.
   */
  #noCalf(day: number): string | null {
    if (this.#calfFor() === null) {
      return `${CALF_NAME} is too far off to make out your ink just now.`;
    }

    if (!this.#calfDown()) {
      return `${CALF_NAME} is not down at the edge just now.`;
    }

    return calfLinesOn(this.#sql, day) >= CALF_LINES_A_DAY
      ? `${CALF_NAME} has had enough of reading for today.`
      : null;
  }

  /** Whether the calf is down at the edge of the Drop-off, as last kept. */
  #calfDown(): boolean {
    const state = loadCalf(this.#sql);

    return state !== null && isCalfDown(state.calf);
  }

  /** Why Kotako cannot play with the fish, or null if there are some about. */
  #noFish(at: number): string | null {
    const world = loadWorld(this.#sql);
    const kotako = world === null ? null : poseAt(world.creature, at);

    const near =
      kotako !== null &&
      this.#fish().some((fish) => isNearKotako(fish, at, kotako));

    return near ? null : "There are no fish about you to play with just now.";
  }

  /**
   * What has failed at X since the last thing that went out. What failed
   * before a sign-in is over with once Kotako is signed in again, and there
   * is nothing to say for a Kotako its keeper has signed out. One that X
   * signed out still has its trouble kept, and is still not posting.
   */
  #unsent(): Unsent | null {
    const kept = loadX(this.#sql);
    const account = this.#signedIn(kept);

    if (account === null && kept.trouble === null) {
      return null;
    }

    return unsentSince(this.#sql, account?.since ?? 0);
  }

  /** Kotako's name on X, for the admin page. */
  #xSeen(real: number, day: number): XSeen {
    const kept = loadX(this.#sql);
    const account = this.#signedIn(kept);
    const written = writtenOn(this.#sql, day);

    return {
      account:
        account === null
          ? null
          : { handle: account.handle, since: account.since },
      failed: written.failed,
      handle: this.#x()?.handle ?? null,
      posts: written.posts,
      read: this.#readsToday(real, kept),
      replies: written.replies,
      trouble: kept.trouble,
      unsent: this.#unsent(),
      waiting: waitingMentions(this.#sql).length,
    };
  }

  /**
   * Starts on the thing Kotako has set out to make, or looks in on the one
   * that is being made, and returns without waiting for either. Making takes
   * a minute or so, and the session doing it is written down, so a thing is
   * still collected if the server stops and starts in the middle of it.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  tendMake(now: number = Date.now()): boolean {
    const world = loadWorld(this.#sql);
    const next = this.#making === null ? nextMake(this.#sql) : null;

    if (
      world === null ||
      next === null ||
      (next.status === "making" && now - this.#madeCheckedAt < MAKE_CHECK_MS)
    ) {
      return false;
    }

    const maker = this.#makerFor(world.seed);
    // It costs money, so nothing new is started once the day's is spent.
    const spent = next.status === "pending" && this.#restUntil(now) !== null;

    if (maker === null || spent) {
      endMake(this.#sql, next.id, {
        error: "There was nothing to make it with.",
        made: null,
        ms: 0,
        picture: null,
        spend: null,
      });

      return false;
    }

    this.#madeCheckedAt = now;
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#making = settle(
      this.runFiber("make", () =>
        next.session === null
          ? this.#startOn(maker, next, now)
          : this.#lookIn(maker, moderate, {
              ms: now - (next.begun_real_at ?? now),
              next,
              session: next.session,
            })
      ),
      "Making something failed.",
      () => {
        this.#making = null;
      }
    );

    return true;
  }

  /** Waits for the start or the look in that is under way, if one is. */
  async whenMade(): Promise<void> {
    await this.#making;
  }

  /** Starts a session on one thing, and writes down which session it is. */
  async #startOn(maker: Maker, next: Making, now: number): Promise<void> {
    try {
      const session = await maker.begin(
        { forPost: next.for_post === 1, what: next.what },
        AbortSignal.timeout(MAKE_BEGIN_LIMIT_MS)
      );

      beginMake(this.#sql, next.id, session, now);
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`Starting to make "${next.what}" failed: ${why}`);
      endMake(this.#sql, next.id, {
        error: why,
        made: null,
        ms: 0,
        picture: null,
        spend: null,
      });
    }
  }

  /**
   * Looks in on the session that is making a thing. One that is still going
   * is left to it, unless it has had as long as a thing is given. A look that
   * fails is tried again at the next one.
   */
  async #lookIn(
    maker: Maker,
    moderate: Moderate,
    going: { next: Making; session: string; ms: number }
  ): Promise<void> {
    const { ms, next, session } = going;

    if (ms > MAKE_LIMIT_MS) {
      const spend = await maker.stop(session);
      endMake(this.#sql, next.id, {
        error: "It took too long.",
        made: null,
        ms,
        picture: null,
        spend,
      });

      return;
    }

    let checked: Checked | null = null;

    try {
      checked = await maker.check(
        session,
        AbortSignal.timeout(MAKE_CHECK_LIMIT_MS)
      );
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`Looking in on "${next.what}" failed: ${why}`);
    }

    if (checked === null || checked.state === "going") {
      return;
    }

    // The session has gone by now, so whatever happens next, this is the end.
    let end = nothingMade(checked.why);

    try {
      end = await this.#keepMade(moderate, next.id, checked);
    } catch (error) {
      end.error = error instanceof Error ? error.message : String(error);
      console.warn(`Keeping "${next.what}" failed: ${end.error}`);
    }

    endMake(this.#sql, next.id, { ...end, ms, spend: checked.spend });
  }

  /**
   * Checks what a session made and keeps its picture. The words are checked
   * as Kotako's own are, and the picture is read through, stripped to the
   * picture alone and checked as a visitor's is, before it is kept.
   */
  async #keepMade(
    moderate: Moderate,
    id: number,
    checked: Extract<Checked, { state: "over" }>
  ): Promise<Kept> {
    if (checked.made === null || checked.picture === null) {
      return nothingMade(checked.why);
    }

    const made = await fitMade(checked.made, moderate);
    const drawn = cleanDrawing(checked.picture);

    if (made === null || !drawn.ok) {
      return nothingMade(
        drawn.ok ? "Its name was not fit to show." : drawn.why
      );
    }

    const checks = this.#giftChecks();

    const fit =
      checks !== null &&
      (await isFitToShow(checks.picture, pictureUrl(drawn.bytes, MADE_TYPE)));

    if (!fit) {
      return nothingMade("Its picture was not fit to show.");
    }

    const key = madeKey(id);
    await this.env.PICTURES.put(key, drawn.bytes, {
      httpMetadata: { contentType: MADE_TYPE },
    });

    return {
      error: null,
      made,
      picture: { height: drawn.height, key, width: drawn.width },
    };
  }

  /**
   * Tells Kotako, and viewers, how anything Kotako set out to make came out.
   * Like what Kotako reads, it is told as news, and never while a heartbeat
   * is running.
   */
  tellMakes(at: number): boolean {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);
    const over = this.#beating === null ? untoldMakes(this.#sql) : [];

    if (world === null || loop === null || over.length === 0) {
      return false;
    }

    // The picture is drawn in a minute, but a thing takes Kotako half an hour
    // to make, so nothing is said of it until the tools are down.
    const { activity } = world.creature;

    if (
      activity.kind === "making" &&
      activity.endsAt !== null &&
      activity.endsAt > at
    ) {
      return false;
    }

    const news = over.map((finished) => newsOfMake(finished, at));
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, news);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, ...news] });

      for (const finished of over) {
        markMakeTold(this.#sql, finished.id, at);
      }
    });
    this.#publish();

    return true;
  }

  /**
   * The secret the world seals with. It keeps its own, and makes one the
   * first time it is needed.
   */
  #seal(): string {
    let secret = loadSeal(this.#sql);

    if (secret === null) {
      secret = `${newVisitorId()}${newVisitorId()}`;
      saveSeal(this.#sql, secret);
    }

    return secret;
  }

  /** Who a request comes from, by its cookie. */
  async #visitor(
    cookie: string | null
  ): Promise<{ id: string; sealed: string | null }> {
    return await visitorOf(this.#seal(), cookie);
  }

  /**
   * The mark for where a request came from, on the real day of a moment.
   * The network is only ever held here, for as long as it takes to make the
   * mark, and the mark is all that is written down.
   */
  async #sourceOf(from: string | null, realAt: number): Promise<string | null> {
    return from === null
      ? null
      : await markOf(this.#seal(), from, spendingDayStart(realAt));
  }

  /**
   * How many more things may be left just now, by this visitor and from
   * where they are. It is none once the visitor's gift for the day has been
   * left or their tries are used up, and none once that is so of everyone
   * at their address together.
   */
  #mayLeave({ source, visitor }: Giver, realAt: number): number {
    const since = realAt - DAY_MS;

    const own = stillToLeave(
      triedBy(this.#sql, visitor, since),
      TRIES_PER_VISITOR,
      leftBy(this.#sql, visitor, since),
      GIFTS_PER_VISITOR
    );

    if (source === null) {
      return own;
    }

    const shared = stillToLeave(
      triedFrom(this.#sql, source),
      TRIES_PER_ADDRESS,
      leftFrom(this.#sql, source),
      GIFTS_PER_ADDRESS
    );

    return Math.min(own, shared);
  }

  /** Why nothing may be left just now, or null if something may. */
  #turnedAway(giver: Giver, realAt: number): GiftRefusal | null {
    if (this.#mayLeave(giver, realAt) === 0) {
      return "limit";
    }

    return unseenCount(this.#sql) >= GIFTS_WAITING ? "full" : null;
  }

  /**
   * Takes something a visitor wants to leave for Kotako, if it passes every
   * check, and puts it on the doorstep. The answer comes with a cookie for
   * a visitor who had none.
   */
  async leaveGift(offer: Offer): Promise<{ answer: GiftAnswer } & Sealed> {
    const visitor = await this.#visitor(offer.cookie);

    return {
      answer: await this.#accept(visitor.id, offer),
      sealed: visitor.sealed,
    };
  }

  async #accept(visitor: string, offer: Offer): Promise<GiftAnswer> {
    const world = loadWorld(this.#sql);
    const checks = this.#giftChecks();

    if (world === null || checks === null || this.#judgeFor() === null) {
      return refuse("closed");
    }

    // The cheap reasons to say no come before anything is sent anywhere.
    const asked = Date.now();
    const asking = { source: await this.#sourceOf(offer.from, asked), visitor };
    const tidy = this.#turnedAway(asking, asked) ?? tidyOffer(offer);

    if (isRefusal(tidy)) {
      return refuse(tidy);
    }

    const wallet = this.#walletGiven(offer.wallet ?? "");

    if (wallet === false) {
      return refuse("wallet");
    }

    const [words, picture] = await Promise.all([
      isFitToShow(checks.words, `${tidy.name}\n${tidy.note ?? ""}`.trim()),
      tidy.bytes === null ||
        isFitToShow(checks.picture, pictureUrl(tidy.bytes)),
    ]);

    const id = crypto.randomUUID();

    // The mark is made again for the moment the gift is written down at, so
    // that the one kept is always the mark of the day the gift was left on.
    const realAt = Date.now();
    const giver = { source: await this.#sourceOf(offer.from, realAt), visitor };
    const stamp = { ...giver, at: this.#now(), id, kind: tidy.kind, realAt };

    // Others may have left things, or tried to, while this one was being
    // checked. Nothing is waited for between this and what is written down
    // below, a try that failed its check included, so of several things
    // sent at once no more get past it than may.
    const late = this.#turnedAway(giver, realAt);

    if (late !== null) {
      return refuse(late);
    }

    if (!words || !picture) {
      addRefused(this.#sql, stamp);

      return refuse("unfit");
    }

    // The gift is written down before its picture is put away, so that the
    // bucket never holds a picture that nothing here knows of.
    const key = tidy.bytes === null ? null : pictureKey(id);
    const place = DOORSTEP_PLACE;
    addGift(this.#sql, {
      ...stamp,
      name: tidy.name,
      note: tidy.note,
      picture: key,
      place,
      wallet,
    });

    if (tidy.bytes !== null && key !== null) {
      this.#storing += 1;

      try {
        await this.env.PICTURES.put(key, tidy.bytes, {
          httpMetadata: { contentType: PICTURE_TYPE },
        });
      } catch (error) {
        // A gift whose picture could not be put away was never left. It may
        // have been put away all the same, so it is deleted like any other.
        turnAway(this.#sql, id, stamp.at);
        await this.#clearPictures();

        throw error;
      } finally {
        this.#storing -= 1;
      }
    }

    this.#publish();

    return {
      gift: { fate: null, id, kind: tidy.kind, leftAt: stamp.realAt, place },
      ok: true,
    };
  }

  /**
   * Whether there is a gift Kotako has looked at that the mind has yet to
   * hear of. The next one is not looked at until it has, so that each is
   * heard of on a turn of its own.
   */
  #giftUnheard(): boolean {
    const loop = loadLoop(this.#sql);

    return (
      untoldGifts(this.#sql).length > 0 ||
      (loop?.inbox.some((event) => isGiftNews(event)) ?? false)
    );
  }

  /**
   * Has Kotako take whatever is on the doorstep out of it, if Kotako is
   * beside it and awake, and starts looking at the next thing Kotako has in
   * hand, if Kotako is awake and has heard of the last. It returns without
   * waiting for the look, and says whether one was begun.
   */
  startJudging(at: number): boolean {
    const world = loadWorld(this.#sql);
    const judge = world === null ? null : this.#judgeFor();

    // Looking costs money, so the doorstep is left as it is once the day's
    // is spent, and when there is nobody to do the looking.
    if (
      world === null ||
      judge === null ||
      this.#restUntil(Date.now()) !== null
    ) {
      return false;
    }

    // A gift is written down before its picture is put away, so for a moment
    // there is one on the doorstep whose picture is not in the bucket yet.
    // Taken out and looked at then, it would be found with no picture, and
    // lose one of its tries. So nothing is taken out until it is put away.
    if (this.#storing > 0) {
      return false;
    }

    // Where Kotako has got to by now. The world is stored as the last
    // heartbeat left it, and Kotako may have woken or walked home since, with
    // the heartbeat that would say so held up by this very look. At bedtime
    // Kotako is on the way to bed, and the post waits until Kotako is up.
    const { activity } = advanceWorld(world, at).world.creature;
    const up = isAwake(activity) && !isSleepTime(at);

    if (up && atDoorstep(activity) && emptyDoorstep(this.#sql, at) > 0) {
      this.#publish();
    }

    const found =
      up && this.#judging === null && !this.#giftUnheard()
        ? nextToLookAt(this.#sql, at, JUDGE_RETRY_MS)
        : null;

    if (found === null) {
      return false;
    }

    beginJudging(this.#sql, found.id, at);
    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#judging = settle(
      this.runFiber("gift", () => this.#open(judge, moderate, found)),
      "Looking at a gift failed.",
      () => {
        this.#judging = null;
      }
    );

    return true;
  }

  /** Waits for the gift that is being looked at, if one is. */
  async whenJudged(): Promise<void> {
    await this.#judging;
  }

  /** A gift's picture as the judge is shown it, or null for a note. */
  async #pictureOf(found: Found): Promise<string | null> {
    if (found.picture === null) {
      return null;
    }

    const kept = await this.env.PICTURES.get(found.picture);

    if (kept === null) {
      throw new Error("The picture has gone missing.");
    }

    return pictureUrl(new Uint8Array(await kept.arrayBuffer()));
  }

  /**
   * Looks at one gift and notes what becomes of it. A picture is only kept
   * for as long as its gift might be: once Kotako lets one go, it is deleted.
   */
  async #open(judge: Judge, moderate: Moderate, found: Found): Promise<void> {
    const startedAt = Date.now();
    // What looking cost is kept even if what follows the looking fails.
    let spend: Spend | null = null;
    let judged: Judged | null = null;
    let why: string | null = null;

    try {
      const judging = await judge(
        {
          from: found.name,
          kind: found.kind,
          note: found.note,
          picture: await this.#pictureOf(found),
        },
        AbortSignal.timeout(JUDGE_LIMIT_MS)
      );

      ({ spend } = judging);
      judged = await fitJudged(judging.judged, moderate);
    } catch (error) {
      why = error instanceof Error ? error.message : String(error);
      console.warn(`Looking at a gift failed: ${why}`);
      spend = error instanceof TurnError ? error.spend : spend;
    }

    endJudging(this.#sql, found.id, {
      attempts: JUDGE_ATTEMPTS,
      error: why,
      judged,
      ms: Date.now() - startedAt,
      realAt: Date.now(),
      spend,
    });
    this.#settleWallet(found.id, judged?.outcome === "kept", Date.now());

    await this.#clearPictures();
  }

  /**
   * Deletes the picture of every gift that will never be shown: one Kotako
   * let go of or lost, one that was turned away, one an admin took off the
   * reef. A gift goes on knowing where its picture is until the picture
   * has gone, so one that could not be deleted is found here the next time
   * and tried again: whenever a gift has been looked at, and whenever the
   * world wakes.
   */
  async #clearPictures(): Promise<void> {
    await Promise.all(
      unshownPictures(this.#sql).map(async ({ id, picture }) => {
        try {
          await this.env.PICTURES.delete(picture);
          forgetPicture(this.#sql, id);
        } catch (error) {
          const why = error instanceof Error ? error.message : String(error);
          warn(`A picture that is not to be kept could not be deleted: ${why}`);
        }
      })
    );
  }

  /**
   * Tells Kotako, and viewers, what became of any gift that has been looked
   * at. Like what Kotako reads, it is told as news, and never while a
   * heartbeat is running.
   */
  tellGifts(at: number): boolean {
    const loop = loadLoop(this.#sql);
    const over = this.#beating === null ? untoldGifts(this.#sql) : [];

    if (loop === null || over.length === 0) {
      return false;
    }

    const told = newsOfGifts(over, toldBefore(this.#sql), at);

    this.ctx.storage.transactionSync(() => {
      saveLoop(this.#sql, {
        ...loop,
        inbox: [...loop.inbox, ...told.map(({ news }) => news)],
        // The mind is due a turn at once, to hear of it. Whether it gets one
        // is the heartbeat's to say: a Kotako in the middle of something is
        // left to finish it. A mind that is failing keeps to its own pace.
        nextBeatAt:
          loop.failures === 0 ? Math.min(loop.nextBeatAt, at) : loop.nextBeatAt,
      });

      for (const { id, news } of told) {
        markGiftTold(this.#sql, id, news);
      }
    });
    this.#publish();

    return true;
  }

  /** The latest things left for Kotako, whatever became of them, for an admin. */
  listGifts(limit: number): AdminGifts {
    return {
      gifts: latestGifts(this.#sql, limit).map((row) => adminView(row)),
      total: giftCount(this.#sql),
    };
  }

  /**
   * Takes a gift off the reef for good, on an admin's word. It goes from
   * the map and from what Kotako has kept, the line that told of it goes from
   * the diary, and its picture is deleted. If Kotako has not been told of it
   * yet, Kotako never is. What Kotako has already been told stays told.
   */
  async removeGift(id: string): Promise<GiftRemoval> {
    // Nothing may be looking at the gift, or telling of it, as it goes. What
    // follows the wait runs without a break, so nothing can begin after it.
    while (this.#beating !== null || this.#judging !== null) {
      // oxlint-disable-next-line no-await-in-loop -- waiting is the point.
      await Promise.all([this.#beating, this.#judging]);
    }

    const row = giftById(this.#sql, id);

    if (row === null) {
      return { ok: false, why: "unknown" };
    }

    // A try that was turned away at the door left nothing on the reef.
    // Marked as removed, it would be taken for a gift that was left, and
    // count against what its visitor and their address may leave.
    if (wasTurnedAway(row)) {
      return { ok: false, why: "refused" };
    }

    const before = row.removed_at !== null;

    if (before && row.picture === null) {
      return { ok: false, why: "removed" };
    }

    const told = before ? [] : toldOfGift(this.#sql, id);

    if (!before) {
      const loop = loadLoop(this.#sql);
      this.ctx.storage.transactionSync(() => {
        removeGift(this.#sql, id, this.#now(), Date.now());

        if (loop !== null) {
          saveLoop(this.#sql, {
            ...loop,
            inbox: withoutNews(loop.inbox, told),
          });
        }
      });
      this.#publish();
    }

    // The picture goes last. By now nothing shows it, and the gift knows
    // where it is until it has gone, so asking again finishes a removal
    // that failed here.
    if (row.picture !== null) {
      await this.env.PICTURES.delete(row.picture);
      forgetPicture(this.#sql, id);
    }

    return { gift: adminView(row), lines: told.length, ok: true };
  }

  /** The checks on what visitors leave, or null if there is no key for them. */
  #giftChecks(): GiftChecks | null {
    if (this.#checks === undefined) {
      const client = this.#claude();
      this.#checks = client
        ? {
            picture: createPictureModerator(this.#checking(client)),
            words: createModerator(this.#checking(client)),
          }
        : null;
    }

    return this.#checks;
  }

  /**
   * What looks at gifts: a model that can see, if the mind is on a model and
   * there is a known one for this too. Otherwise nothing does, and nothing
   * can be left.
   */
  #judgeFor(): Judge | null {
    if (this.#judge === undefined) {
      const client = this.#claude();
      const model: string = this.env.JUDGE_MODEL;
      const price = PRICES.get(model);
      const awake = PRICES.has(this.env.MIND_MODEL);
      this.#judge =
        client && price && awake
          ? createJudge({
              client,
              effort: JUDGE_EFFORT,
              model,
              price,
            })
          : null;
    }

    return this.#judge;
  }

  /** Swaps what looks at gifts for something else. Only tests do this. */
  useJudge(judge: Judge): void {
    this.#judge = judge;
  }

  /** Swaps the checks on gifts for others. Only tests do this. */
  useGiftChecks(checks: GiftChecks): void {
    this.#checks = checks;
  }

  /** What Kotako has kept, and whether anything can be left at the moment. */
  readGifts(): Omit<GiftsPage, "siteKey"> | null {
    const world = loadWorld(this.#sql);

    if (world === null) {
      return null;
    }

    return {
      kept: keptGifts(this.#sql, KEPT_SHOWN).map((row) =>
        keptView(row, world.creature)
      ),
      open: this.#giftChecks() !== null && this.#judgeFor() !== null,
      shell: this.#shellSettings()?.sol ?? null,
      waiting: inDoorstep(this.#sql),
    };
  }

  /**
   * A visitor's own gifts, by their cookie, and how many more they may
   * leave, which goes by where they are asking from as well.
   */
  async readOwnGifts(
    cookie: string | null,
    from: string | null
  ): Promise<OwnGiftsPage> {
    const { id: visitor } = await this.#visitor(cookie);
    const realAt = Date.now();
    const source = await this.#sourceOf(from, realAt);

    return {
      gifts: giftsOf(this.#sql, visitor, OWN_SHOWN).map((row) => ownView(row)),
      left: this.#mayLeave({ source, visitor }, realAt),
    };
  }

  /**
   * Where a picture is, by its key in the bucket, if it is one Kotako kept.
   * Null for anything else, so nothing is seen before it has been looked at.
   */
  giftPicture(id: string): string | null {
    return shownPicture(this.#sql, id);
  }

  /**
   * Starts a heartbeat as of the given moment, if one is due and none is
   * running, and returns without waiting for it. A turn on a model takes
   * seconds, and scheduled jobs run one at a time, so a heartbeat run inside
   * the schedule would hold every other job up.
   */
  startBeat(at: number): boolean {
    // No turn is given while memory is being gone over: the mind would start
    // its day with instructions that are about to change. Nor while a gift is
    // being looked at, which takes seconds: the turn waits to hear of it,
    // where it would otherwise hear of it a turn late.
    if (
      this.#beating !== null ||
      this.#sleeping !== null ||
      this.#judging !== null ||
      !this.#isDue(at)
    ) {
      return false;
    }

    // A fiber keeps this object awake until the heartbeat is done.
    this.#beating = settle(
      this.runFiber("heartbeat", () => this.beatAt(at)),
      "A heartbeat failed.",
      () => {
        this.#beating = null;
      }
    );

    return true;
  }

  /** Waits for the heartbeat that is running, if one is. */
  async whenIdle(): Promise<void> {
    await this.#beating;
  }

  /**
   * The day there is to go over at a moment, or null if there is none.
   *
   * In the last sleep of a day it is that day, once Kotako is asleep. A
   * Kotako that is still not in bed as that sleep ends has its day gone over
   * all the same. No turn is asked for in sleep time, so with no heartbeat
   * running the day's thoughts are all in.
   *
   * At any other time it is a day that was missed: one whose last sleep
   * went by while Kotako was paused or out of money, or with nothing running
   * at all.
   */
  #dayDue(world: World, at: number): Due | null {
    if (!isLastSleep(at)) {
      const missed = missedDay(this.#sql, dayNumber(world.creature, at));

      return missed === null
        ? null
        : {
            day: missed,
            from: dayBeganAt(world.creature, missed),
            until: dayBeganAt(world.creature, missed + 1),
          };
    }

    const asleep = world.creature.activity.kind === "sleeping";

    const lastCall =
      this.#beating === null && nextDayAt(at) - at <= LAST_CALL_MS;

    return asleep || lastCall
      ? {
          day: dayNumber(world.creature, at),
          from: dayStartAt(at),
          until: at + 1,
        }
      : null;
  }

  /**
   * Starts going over a day, if one is due and has not been gone over, and
   * returns without waiting. It is the day that is ending, in the last of
   * its sleeps: the day's three other sleeps are only sleeps. Or it is a
   * day that was missed, once Kotako is up again.
   */
  startSleep(at: number): boolean {
    const world = this.#sleeping === null ? loadWorld(this.#sql) : null;
    const due = world === null ? null : this.#dayDue(world, at);

    if (world === null || due === null) {
      return false;
    }

    const sleeper = this.#sleeperFor();

    // It costs money, so it waits while Kotako is paused, and once the day's
    // money is spent. A day that is missed so is gone over later.
    if (sleeper === null || this.#restUntil(Date.now()) !== null) {
      return false;
    }

    const start = {
      at,
      attempts: SLEEP_ATTEMPTS,
      realAt: Date.now(),
      retryAfterMs: SLEEP_RETRY_MS,
    };

    if (!beginSleep(this.#sql, due.day, start)) {
      return false;
    }

    this.#mind ??= this.#createMind(world.seed);
    const { moderate } = this.#mind;
    this.#sleeping = settle(
      this.runFiber("sleep", () => this.#goOver(sleeper, moderate, due)),
      "Going over the day failed.",
      () => {
        this.#sleeping = null;
      }
    );

    return true;
  }

  /** Waits for the going-over that is under way, if one is. */
  async whenRested(): Promise<void> {
    await this.#sleeping;
  }

  /**
   * Goes over one day: asks for what is worth keeping, checks it, and lets
   * the rules decide. Memory is copied first, and changed all at once.
   */
  async #goOver(
    sleeper: Sleeper,
    moderate: Moderate,
    { day, from, until }: Due
  ): Promise<void> {
    const startedAt = Date.now();
    const thoughts = thoughtsOn(this.#sql, day);
    const events = eventsBetween(this.#sql, from, until);
    const blank = { error: null, proposal: null, report: null, spend: null };

    if (thoughts.length === 0) {
      // A day with no thoughts in it leaves nothing to remember.
      endSleep(this.#sql, day, { ...blank, ms: 0, ok: true });

      return;
    }

    // What asking cost is kept even if what follows the asking fails.
    let spend: Spend | null = null;

    try {
      const diary = composeDay(thoughts, events);

      const slept = await sleeper(
        {
          day,
          diary,
          memory: loadMemory(this.#sql),
          questions: loadQuestions(this.#sql),
        },
        AbortSignal.timeout(SLEEP_LIMIT_MS)
      );

      ({ spend } = slept);
      const fit = await fitOnly(slept.proposal, moderate);
      this.ctx.storage.transactionSync(() => {
        const memory = loadMemory(this.#sql);
        snapshotMemory(this.#sql, day, Date.now(), memory);
        const { report, state } = consolidate(memory, fit.proposal, day);
        saveMemory(this.#sql, state);

        // What Kotako wondered about is judged against Kotako's own thoughts.
        const wondered = reflect(
          loadQuestions(this.#sql),
          fit.proposal.musing ?? NO_MUSING,
          day,
          thoughts.map((thought) => thought.text).join(" ")
        );

        saveQuestions(this.#sql, wondered.state);

        // What the day was about adds to what Kotako is curious about, if the
        // day's own diary has the words for it.
        const subjects = takenFrom(fit.proposal.subjects ?? [], diary);
        saveInterests(this.#sql, feed(loadInterests(this.#sql), subjects, day));
        endSleep(this.#sql, day, {
          error: null,
          ms: Date.now() - startedAt,
          ok: true,
          proposal: fit.proposal,
          report: {
            ...report,
            subjects,
            verdicts: [...fit.unfit, ...report.verdicts],
            wondered: wondered.verdicts,
          },
          spend,
        });
      });
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`Going over day ${day} failed: ${why}`);
      endSleep(this.#sql, day, {
        ...blank,
        error: why,
        ms: Date.now() - startedAt,
        ok: false,
        spend: error instanceof TurnError ? error.spend : spend,
      });
    }
  }

  /** A client for Claude's API, or null if there is no key to use one with. */
  #claude(): Anthropic | null {
    if (this.#client === undefined) {
      // Declared as always there, but in development it may not have been set.
      const key: string | undefined = this.env.ANTHROPIC_API_KEY;
      this.#client = key
        ? new Anthropic({
            apiKey: key,
            maxRetries: 0,
            timeout: REQUEST_LIMIT_MS,
          })
        : null;
    }

    return this.#client;
  }

  /** Swaps the client for Claude's API for another. Only tests do this. */
  useClient(client: Anthropic): void {
    this.#client = client;
    this.#fixed = undefined;
  }

  /**
   * The agent and the environment this world's sessions are opened with.
   * They are made the first time a session is wanted, and their names are
   * kept from then on.
   */
  #fixedFor(client: Anthropic, seed: number): Fixed {
    this.#fixed ??= createFixtures({
      client,
      memory: {
        load: () => loadFixtures(this.#sql),
        save: (fixtures) => {
          saveFixtures(this.#sql, fixtures);
        },
      },
      model: this.env.MIND_MODEL,
      world: String(seed),
    });

    return this.#fixed;
  }

  /**
   * What a check of whether something is fit to show is made with. Each one
   * is a question to a model, so what it costs is counted with the rest.
   */
  #checking(client: Anthropic): CheckOptions {
    return {
      client,
      onSpend: (dollars, usage) => {
        countCheck(this.#sql, Date.now(), dollars, usage);
      },
    };
  }

  /**
   * What goes over each day: a model, if the mind is on one and there is a
   * known model for this too. Otherwise nothing does, and nothing is kept.
   */
  #sleeperFor(): Sleeper | null {
    if (this.#sleeper === undefined) {
      const client = this.#claude();
      const model: string = this.env.SLEEP_MODEL;
      const price = PRICES.get(model);
      const awake = PRICES.has(this.env.MIND_MODEL);
      this.#sleeper =
        client && price && awake
          ? createSleeper({
              client,
              effort: SLEEP_EFFORT,
              model,
              price,
            })
          : null;
    }

    return this.#sleeper;
  }

  /**
   * What looks things up: a model that can search the web, if the mind is on
   * a model and there is a known one for this too. Otherwise nothing does.
   */
  #readerFor(): Reader | null {
    if (this.#reader === undefined) {
      const client = this.#claude();
      const model: string = this.env.READER_MODEL;
      const price = PRICES.get(model);
      const awake = PRICES.has(this.env.MIND_MODEL);
      this.#reader =
        client && price && awake
          ? createReader({
              client,
              effort: READER_EFFORT,
              model,
              price,
            })
          : null;
    }

    return this.#reader;
  }

  /**
   * The mind of the whale's calf: one of DeepSeek's models, if there is a
   * key for it and a known model to use it with, and if Kotako's own mind
   * is on a model, since what the calf thinks and sings is checked as
   * Kotako's words are. Otherwise it has none, and goes by the stand-in.
   */
  #calfFor(): CalfMind | null {
    if (this.#calf === undefined) {
      const key = this.env.DEEPSEEK_API_KEY;
      const model: string = this.env.CALF_MODEL;
      const price = DEEPSEEK_PRICES.get(model);
      const awake = this.#claude() !== null && PRICES.has(this.env.MIND_MODEL);
      this.#calf =
        key && price && awake
          ? createCalfMind({
              model,
              price,
              service: { ask: this.#deepSeekAsk, key },
            })
          : null;
    }

    return this.#calf;
  }

  /** Swaps the calf's mind for something else. Only tests do this. */
  useCalf(calf: CalfMind): void {
    this.#calf = calf;
  }

  /** Swaps how DeepSeek is asked for something else. Only tests do this. */
  useDeepSeek(ask: Ask): void {
    this.#deepSeekAsk = ask;
    this.#calf = undefined;
  }

  /** Swaps what looks things up for something else. Only tests do this. */
  useReader(reader: Reader): void {
    this.#reader = reader;
  }

  /**
   * What makes things: a model with a small computer to itself, if the mind
   * is on a model and there is a known one for this too. Otherwise nothing
   * does.
   */
  #makerFor(seed: number): Maker | null {
    if (this.#maker === undefined) {
      const client = this.#claude();
      const model: string = this.env.MAKER_MODEL;
      const price = PRICES.get(model);
      const awake = PRICES.has(this.env.MIND_MODEL);
      this.#maker =
        client && price && awake
          ? createMaker({
              client,
              effort: MAKER_EFFORT,
              fixed: this.#fixedFor(client, seed),
              log: warn,
              model,
              price,
              world: String(seed),
            })
          : null;
    }

    return this.#maker;
  }

  /** Swaps what makes things for something else. Only tests do this. */
  useMaker(maker: Maker): void {
    this.#maker = maker;
  }

  /** The latest things Kotako has made, newest first, and how many in all. */
  readGallery(): GalleryPage | null {
    const world = loadWorld(this.#sql);

    return world === null
      ? null
      : {
          things: madeThings(this.#sql, MADE_SHOWN, world.display).map((row) =>
            madeView(row, world.creature, world.display)
          ),
          total: madeCount(this.#sql),
        };
  }

  /**
   * Where the picture of a made thing is, by its key in the bucket. Null for
   * anything that is not finished and told of.
   */
  madePicture(id: number): string | null {
    return shownMade(this.#sql, id);
  }

  /** Swaps what goes over each day for something else. Only tests do this. */
  useSleeper(sleeper: Sleeper): void {
    this.#sleeper = sleeper;
  }

  /**
   * A heartbeat cut short by a restart needs nothing done here. Each step of
   * it was saved as it happened, and the next tick picks the turn up.
   */
  // oxlint-disable-next-line class-methods-use-this -- overrides an Agent hook.
  override async onFiberRecovered(): Promise<void> {
    await Promise.resolve();
  }

  /**
   * The mind Kotako runs on: a session on a model if there is a key and a
   * known model to use it with, and the scripted stand-in if not.
   */
  #createMind(seed: number): Mind {
    const client = this.#claude();
    const model: string = this.env.MIND_MODEL;
    const price = PRICES.get(model);

    if (!client || !price) {
      const why = client
        ? `no price is known for the model "${model}"`
        : "no ANTHROPIC_API_KEY is set";

      console.warn(`Kotako is running on the stand-in mind: ${why}.`);

      return createWanderer(seed);
    }

    return createSessionMind({
      client,
      effort: MIND_EFFORT,
      fixed: this.#fixedFor(client, seed),
      // What Kotako has become and worked out goes into the instructions.
      growth: () => {
        const { skills, traits } = loadMemory(this.#sql);

        return {
          skills: skills.map((note) => note.text),
          traits: traits.map((note) => note.text),
          // A settled view is told with the question it is a view on.
          views: settledOf(loadQuestions(this.#sql)).map((question) =>
            `${question.text} ${question.view ?? ""}`.trim()
          ),
        };
      },
      // A Kotako signed in to X is offered what is done there, under the name
      // it is signed in as, and a drawing with a post where one can be had.
      // And one with anyone to write to by post is offered that.
      abilities: () => ({
        calf: this.#calfFor() !== null,
        mail: this.#penFriends().length > 0,
        pictures: this.#drawsForPosts(seed),
        pocket: this.#pocketBegan(),
        x: this.#signedIn()?.handle ?? null,
      }),
      memory: {
        load: () => loadMind(this.#sql),
        save: (state) => {
          saveMind(this.#sql, state);
        },
      },
      model,
      moderate: createModerator(this.#checking(client)),
      price,
      // Tells this world's sessions from any other world's on the same key.
      world: String(seed),
    });
  }

  /** Swaps the mind for another one. Only tests do this. */
  useMind(mind: Mind): void {
    this.#mind = mind;
  }

  #isDue(at: number): boolean {
    const loop = loadLoop(this.#sql);

    return loop !== null && at >= loop.nextBeatAt;
  }

  /** Runs a heartbeat as of the given moment, if one is due by then. */
  async beatAt(at: number): Promise<void> {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);

    if (world === null || loop === null || at < loop.nextBeatAt) {
      return;
    }

    this.#mind ??= this.#createMind(world.seed);
    const realAt = Date.now();

    // Each step of the heartbeat is saved whole, then shown to viewers, so
    // that a restart part-way through a turn loses nothing and repeats
    // nothing.
    const save = (step: Step): void => {
      this.ctx.storage.transactionSync(() => {
        saveWorld(this.#sql, step.world);
        saveLoop(this.#sql, step.loop);
        appendEvents(this.#sql, step.events);

        if (step.done !== null) {
          recordAction(this.#sql, step.done);

          if (step.done.action.type === "arrange" && step.done.result.ok) {
            putAway(this.#sql, world.display, step.done.action, step.done.at);
          }

          this.#queueLook(step);
          this.#queueCalf(step);
          this.#queueSwap(step);
          this.#queueMake(step);
          this.#queuePost(step);
          this.#queueLetter(step);
        }

        if (step.turn !== null) {
          logTurn(this.#sql, step.turn, { ms: Date.now() - realAt, realAt });
          this.#keepThought(step);
        }

        for (const settled of step.settled) {
          settleTurn(this.#sql, settled);
        }
      });

      // The turn log is only kept here, so a failure is put where the
      // platform's own logs will have it too.
      if (step.turn !== null && !step.turn.ok) {
        console.warn(
          `Turn ${step.turn.heartbeat} failed: ${step.turn.error ?? "no reason given"}`
        );
      }

      this.#publish();
    };

    await beat(world, loop, this.#mind, at, {
      barred: (action, when) =>
        this.#barred(action, when, dayNumber(world.creature, when)),
      // The wait after a turn that fails is counted from when it failed.
      now: () => this.#now(),
      progress: {
        resultOf: (callId) => findAction(this.#sql, callId),
        save,
      },
      // Whatever comes to mind is held a little more firmly for it.
      remember: (observation) => {
        const memory = loadMemory(this.#sql);
        const found = remember(memory, observation);

        if (found.state !== memory) {
          saveMemory(this.#sql, found.state);
        }

        // A question of Kotako's own may come back to mind as well.
        const questions = loadQuestions(this.#sql);
        const wondering = wonder(questions, observation);

        if (wondering.state !== questions) {
          saveQuestions(this.#sql, wondering.state);
        }

        const interests = loadInterests(this.#sql);

        return {
          ...found.remembered,
          ...wondering.remembered,
          curious: keenest(interests, observation.day, CURIOUS_SHOWN),
          lasting: lastingOf(interests, observation.day, LASTING_SHOWN),
          made: madeTitles(this.#sql, MADE_RECALLED),
          stored:
            observation.landmark === null &&
            spotsAt(observation.place).length > 0
              ? inBox(this.#sql, world.display, observation.day, world.search)
              : [],
          madeToday: thingMadeOn(this.#sql, observation.day),
          // The calf is told of only where it has a mind of its own.
          calf:
            this.#calfFor() === null
              ? null
              : calfSeenFrom(observation, world, this.#calfDown()),
          fish: this.#fishFor(world, observation.at),
          letters: this.#lettersIn() > 0,
          mail: this.#mailFor(observation),
          pocket: this.#pocketFor(observation, world),
          x: this.#xFor(observation),
        };
      },
      restUntil: this.#restUntil(realAt),
      signal: AbortSignal.timeout(TURN_LIMIT_MS),
    });
  }

  /** Puts what Kotako sat down to look up in the queue for the reader. */
  #queueLook(step: Step): void {
    const { done } = step;

    if (done === null || done.action.type !== "browse" || !done.result.ok) {
      return;
    }

    queueRead(this.#sql, {
      at: done.at,
      callId: done.callId,
      day: dayNumber(step.world.creature, done.at),
      realAt: Date.now(),
      topic: done.action.topic,
    });
  }

  /**
   * Puts the letter Kotako sat down to write in the queue to be posted, set
   * out as the post office takes it. Whatever its reader had written to
   * Kotako is answered by it.
   */
  #queueLetter(step: Step): void {
    const { done } = step;
    const mail = this.#mail();

    if (
      done === null ||
      !done.result.ok ||
      done.action.type !== "write" ||
      mail === null
    ) {
      return;
    }

    const to = findCreature(
      done.action.to,
      loadMail(this.#sql).creatures,
      mail.domain
    );

    // A letter to nobody is never posted. The server said there was
    // somebody of that name before the world was asked.
    if (to !== null) {
      queueLetter(this.#sql, {
        at: done.at,
        callId: done.callId,
        day: dayNumber(step.world.creature, done.at),
        domain: to.domain,
        name: nameOf(to),
        realAt: Date.now(),
        text: setOutLetter(done.action.text) ?? done.action.text.trim(),
      });
    }
  }

  /** Puts the line Kotako wrote for the whale's calf in the queue for it. */
  #queueCalf(step: Step): void {
    const { done } = step;

    if (
      done === null ||
      done.action.type !== "write_to_calf" ||
      !done.result.ok
    ) {
      return;
    }

    queueCalfLine(this.#sql, {
      at: done.at,
      callId: done.callId,
      day: dayNumber(step.world.creature, done.at),
      realAt: Date.now(),
      said: done.action.text.trim(),
    });
  }

  /**
   * Writes down the swap Kotako went to the turtle for, to be made. The
   * shell is written as the coin it is, which the server knows and Kotako
   * does not: Kotako named a shell the turtle carries, or one it holds.
   */
  #queueSwap(step: Step): void {
    const { done } = step;
    const settings = this.#pocketSettings();

    if (
      done === null ||
      !done.result.ok ||
      settings === null ||
      (done.action.type !== "buy_shell" && done.action.type !== "sell_shell")
    ) {
      return;
    }

    const state = this.#pocket(settings);
    const { action } = done;

    const named =
      action.type === "buy_shell"
        ? carriedAs(state, action.shell)
        : heldAs(state, action.shell);

    const buying = action.type === "buy_shell" ? action : null;

    // A swap for nothing is never made. The server said there was a shell
    // of that name before the world was asked.
    if (named !== null) {
      queueTrade(this.#sql, {
        at: done.at,
        callId: done.callId,
        cause: "asked",
        day: dayNumber(step.world.creature, done.at),
        decimals: named.decimals,
        floor: buying?.floor ?? null,
        mint: named.mint,
        realAt: Date.now(),
        shell: named.shell,
        side: buying === null ? "sell" : "buy",
        size: buying?.size ?? null,
        symbol: named.symbol,
        target: buying?.target ?? null,
        why: action.why.trim(),
      });
    }
  }

  /** Puts what Kotako settled at the workbench to make in the queue for the maker. */
  #queueMake(step: Step): void {
    const { done } = step;

    if (done === null || done.action.type !== "make" || !done.result.ok) {
      return;
    }

    queueMake(this.#sql, {
      at: done.at,
      callId: done.callId,
      day: dayNumber(step.world.creature, done.at),
      realAt: Date.now(),
      what: done.action.what,
    });
  }

  /**
   * Puts what Kotako sat down to write for X in the queue to be sent, as the
   * words would go out. An answer is queued with what it answers, which is
   * then answered: each thing written to Kotako gets one answer at most,
   * whether or not it goes out.
   */
  #queuePost(step: Step): void {
    const { done } = step;

    if (
      done === null ||
      !done.result.ok ||
      (done.action.type !== "post" && done.action.type !== "reply")
    ) {
      return;
    }

    const written = writtenFor(done.action);

    const answers =
      done.action.type === "reply"
        ? mentionFrom(this.#sql, tidyHandle(done.action.to) ?? "")
        : null;

    // A drawing is only had where one can be. Asked for anywhere else, the
    // words go alone, and Kotako is told so when they have gone.
    const picture =
      done.action.type === "post" &&
      done.action.picture !== undefined &&
      this.#drawsForPosts(step.world.seed)
        ? done.action.picture
        : null;

    const day = dayNumber(step.world.creature, done.at);
    const realAt = Date.now();

    // An answer with nothing to answer is never sent as a post of its own.
    if (written.ok && (done.action.type === "post" || answers !== null)) {
      queuePost(this.#sql, {
        answers,
        at: done.at,
        callId: done.callId,
        day,
        picture,
        realAt,
        text: written.text,
      });
    }

    // The drawing is made as a thing at the workbench is, and handed to the
    // post when it is done.
    if (picture !== null) {
      queueMake(this.#sql, {
        at: done.at,
        callId: done.callId,
        day,
        forPost: true,
        realAt,
        what: picture,
      });
    }
  }

  /** Writes the thought a turn ended with, if it had one, into the diary. */
  #keepThought(step: Step): void {
    const { turn } = step;

    if (turn === null || turn.thought === null) {
      return;
    }

    const { creature } = step.world;
    logThought(this.#sql, {
      accepted: turn.accepted === null ? null : Number(turn.accepted),
      action: turn.action,
      at: turn.at,
      day: dayNumber(creature, turn.at),
      energy: energyOf(creature),
      heartbeat: turn.heartbeat,
      mood: moodOf(creature),
      // Out at a landmark, that is where the thought was had.
      place: creature.activity.landmark ?? creature.activity.placeId,
      text: turn.thought,
    });
  }

  /**
   * One day of the diary, for its page: today's, unless another is asked
   * for. It is Kotako's unless the calf's is asked for, whose days are told
   * by Kotako's. Null if there is no such day.
   */
  readDiary(day: number | null, who: Resident = "kotako"): DiaryPage | null {
    const world = loadWorld(this.#sql);

    if (world === null) {
      return null;
    }

    const today = dayNumber(world.creature, this.#now());
    const wanted = day ?? today;

    if (wanted < 1 || wanted > today) {
      return null;
    }

    const from = dayBeganAt(world.creature, wanted);
    const to = dayBeganAt(world.creature, wanted + 1);

    return {
      day: wanted,
      entries:
        who === "calf"
          ? diaryOf(
              calfThoughtsOn(this.#sql, wanted),
              calfEventsBetween(this.#sql, from, to)
            )
          : diaryOf(
              thoughtsOn(this.#sql, wanted),
              eventsBetween(this.#sql, from, to)
            ),
      today,
    };
  }

  /** Who Kotako is: the persona, and what Kotako has added to it. */
  readBrain(): BrainPage {
    const { skills, traits } = loadMemory(this.#sql);
    const questions = loadQuestions(this.#sql);

    const passing = questions.questions
      .filter((question) => question.stage === "passing")
      .toSorted((one, other) => other.lastOn - one.lastOn);

    // Before there is a world there is nothing to be curious about either.
    const world = loadWorld(this.#sql);
    const today = world === null ? 0 : dayNumber(world.creature, this.#now());
    const interests = loadInterests(this.#sql);

    return {
      curious: keenest(interests, today, CURIOUS_LISTED).map((subject) => ({
        lasting: interests.some(
          (interest) => interest.subject === subject && isLasting(interest)
        ),
        subject,
      })),
      persona: PERSONA,
      skills: skills.map(({ madeOn, text }) => ({ madeOn, text })),
      traits: traits.map(({ madeOn, text }) => ({ madeOn, text })),
      views: settledOf(questions).map((question) => ({
        about: question.text,
        heldSince: question.viewOn ?? question.askedOn,
        text: question.view ?? "",
      })),
      // The ones furthest along first: with a view, then carried, then new.
      wonders: [
        ...carriedOf(questions).toSorted(
          (one, other) =>
            Number(other.stage === "leaning") - Number(one.stage === "leaning")
        ),
        ...passing,
      ].flatMap(({ askedOn, stage, text, view }) =>
        stage === "settled" ? [] : [{ askedOn, stage, text, view }]
      ),
    };
  }

  /** What Kotako remembers, with how firmly each memory is held today. */
  readMemories(): MemoriesPage | null {
    const world = loadWorld(this.#sql);

    if (world === null) {
      return null;
    }

    const today = dayNumber(world.creature, this.#now());

    const memories = loadMemory(this.#sql).memories.map((memory) => ({
      id: memory.id,
      madeOn: memory.madeOn,
      recalls: memory.recalls,
      strength: strengthOn(memory, today),
      text: memory.text,
      tier: memory.tier,
    }));

    return {
      memories: memories.toSorted(
        (first, second) => second.strength - first.strength
      ),
      slots: SLOTS,
      today,
    };
  }

  /**
   * Removes turns from the log once they are a week old, the first time it
   * is asked on each real day. What they cost stays on record. It answers
   * with how many went. The day before's gifts forget where they were sent
   * from then too, as nothing is counted by that any more.
   */
  prune(real: number = Date.now()): number {
    const today = spendingDayStart(real);

    if (this.#prunedOn === today) {
      return 0;
    }

    this.#prunedOn = today;
    forgetSources(this.#sql, today);
    // What strangers wrote to Kotako on X is not kept for ever either.
    forgetMentions(this.#sql, today - MENTIONS_KEPT_DAYS * REAL_DAY_MS);
    // Nor are the letters other creatures wrote, once they are done with.
    forgetLetters(this.#sql, today - LETTERS_KEPT_DAYS * REAL_DAY_MS);
    // Nor what the fish did, once it no longer counts against anyone.
    pruneDoings(this.#sql, today - REAL_DAY_MS);
    // Nor is a wallet whose holder has long stopped coming.
    forgetHeld(this.#sql, today - HELD_KEPT_MS);
    // Nor where the pearls were found from, nor who had those of long ago.
    prunePearls(this.#sql, today, today - PEARL_LOG_DAYS * REAL_DAY_MS);
    // Nor an order for a burn that was never given to anyone to sign.
    forgetUnready(this.#sql, real);
    this.#readFor.clear();

    return pruneTurns(this.#sql, today - TURN_LOG_DAYS * REAL_DAY_MS);
  }

  /**
   * Pauses Kotako: nothing that costs money is started, and Kotako finishes
   * what Kotako is doing, goes home and sleeps until resumed.
   */
  pause(): AdminPage | null {
    setPaused(this.#sql, Date.now());

    return this.readAdmin();
  }

  /**
   * Resumes Kotako, and wakes a Kotako who was sent to bed: at once, unless
   * it is one of the day's times for sleep, when Kotako wakes at the end of
   * it. One whose money is spent stays in bed until the first waking after
   * the spending day ends, as it would have had it never been paused.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  async resume(real: number = Date.now()): Promise<AdminPage | null> {
    // A heartbeat that is running holds the world as it was when it began.
    await this.#beating;
    clearPaused(this.#sql);
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);

    if (
      world !== null &&
      loop !== null &&
      world.creature.activity.kind === "sleeping"
    ) {
      const at = readClock(this.#clock(real), real);
      // The pause's month in bed is cut short either way. With the day's
      // money spent it is cut to when that sleep would have ended.
      const roused = rouse(world, at, this.#spentUntil(real) ?? at);
      const { activity } = roused.world.creature;
      this.ctx.storage.transactionSync(() => {
        saveWorld(this.#sql, roused.world);
        appendEvents(this.#sql, roused.events);
        saveLoop(this.#sql, {
          ...loop,
          inbox: [...loop.inbox, ...roused.events],
          nextBeatAt:
            activity.kind === "sleeping" ? (activity.endsAt ?? at) : at,
        });
      });
      this.#publish();
    }

    return this.readAdmin();
  }

  /**
   * Makes something happen on the reef, in an admin's words. It is told
   * to Kotako as news and shown to viewers, so it is checked as anything
   * else that is shown is, wherever there is something to check it with.
   */
  async placeEvent(text: string): Promise<HappeningAnswer> {
    const tidied = tidyHappening(text);

    if (!tidied.ok) {
      return tidied;
    }

    const { line } = tidied;
    const checks = this.#giftChecks();

    if (checks !== null && !(await isFitToShow(checks.words, line))) {
      return { ok: false, why: "unfit" };
    }

    await this.#beating;
    const loop = loadLoop(this.#sql);

    if (loop === null) {
      return { ok: false, why: "empty" };
    }

    const news = happening(line, this.#now());
    this.ctx.storage.transactionSync(() => {
      appendEvents(this.#sql, [news]);
      saveLoop(this.#sql, { ...loop, inbox: [...loop.inbox, news] });
    });
    this.#publish();

    return { ok: true, text: line };
  }

  /**
   * What sends word to whoever looks after Kotako, or null if there is
   * nowhere set to send it.
   */
  #tellerNow(): Teller | null {
    return this.#teller ?? tellerFor(this.env.ALERT_WEBHOOK_URL, fetch);
  }

  /** Swaps what sends word of trouble for something else. Only tests do this. */
  useTeller(teller: Teller): void {
    this.#teller = teller;
  }

  /**
   * How the world is, for the watch. Null until there is a world, and while
   * Kotako is paused: a paused Kotako is as its keeper left it, and is not
   * watched until it is let up.
   */
  #vitals(real: number): Vitals | null {
    const loop = loadLoop(this.#sql);

    if (loop === null || pausedSince(this.#sql) !== null) {
      return null;
    }

    const at = readClock(this.#clock(real), real);
    const [failed = null] = latestTurns(this.#sql, 1, "failed");

    return {
      budget: readBudget(this.env.DAILY_BUDGET_DOLLARS),
      error: failed?.error ?? null,
      failures: loop.failures,
      // The loop keeps the reef's time, and the watch keeps real time.
      overdueMs: Math.max(0, at - loop.nextBeatAt) / this.#clockScale,
      spent: this.#spentUntil(real) !== null,
      unsent: this.#unsent(),
    };
  }

  /** Sends word if how the world is has changed since word was last sent. */
  async #lookOver(real: number): Promise<void> {
    const vitals = this.#vitals(real);
    const teller = this.#tellerNow();

    if (vitals === null || teller === null) {
      return;
    }

    const trouble = troubleOf(vitals);

    if (trouble === toldOf(this.#sql)) {
      return;
    }

    const sent = await teller(
      trouble === null ? WELL : describeTrouble(trouble, vitals)
    );

    // Word that did not get through is sent again at the next look.
    if (sent) {
      saveTold(this.#sql, trouble, real);
    }
  }

  /**
   * Looks the world over, and sends word to whoever looks after Kotako if
   * something has gone wrong since the last look, or has come right. The
   * Worker's cron asks for this every few minutes. It is not part of the
   * loop, so that a loop that has stopped is still looked at.
   *
   * It goes by real time, which is given so that the tests can choose it.
   */
  async watch(real: number = Date.now()): Promise<void> {
    if (this.#watching !== null) {
      await this.#watching;

      return;
    }

    this.#watching = this.#lookOver(real);

    try {
      await this.#watching;
    } finally {
      this.#watching = null;
    }
  }

  /**
   * Sends a line to wherever word of trouble goes, so that an admin can see
   * that it gets there before the day it is needed.
   */
  async testAlert(): Promise<TestTold> {
    const teller = this.#tellerNow();

    if (teller === null) {
      return { ok: false, why: "off" };
    }

    return (await teller(TEST_LINE))
      ? { ok: true }
      : { ok: false, why: "unsent" };
  }

  /** What the watch makes of the world now, for the admin page. */
  #watchSeen(real: number): AdminPage["watch"] {
    const vitals = this.#vitals(real);
    const trouble = vitals === null ? null : troubleOf(vitals);

    return {
      tells: this.#tellerNow() !== null,
      trouble:
        vitals === null || trouble === null
          ? null
          : describeTrouble(trouble, vitals),
    };
  }

  /** What is under way beside the world itself. */
  #busy(): Busy[] {
    const under: [Busy, Promise<void> | null][] = [
      ["heartbeat", this.#beating],
      ["sleep", this.#sleeping],
      ["read", this.#reading],
      ["calf", this.#singing],
      ["gift", this.#judging],
      ["make", this.#making],
      ["post", this.#posting],
      ["mentions", this.#asking ?? this.#weighing],
      ["letter", this.#mailing],
      ["mail", this.#collecting ?? this.#looking],
    ];

    return under.flatMap(([name, work]) => (work === null ? [] : [name]));
  }

  /** How the loop is doing, for the admin page. */
  #loopSeen(loop: LoopState): AdminPage["loop"] {
    const [lastTurn = null] = latestTurns(this.#sql, 1, "any");

    return {
      busy: this.#busy(),
      cachedShare:
        loop.cache.input > 0 ? loop.cache.cached / loop.cache.input : null,
      failed: latestTurns(this.#sql, FAILURES_SHOWN, "failed"),
      failures: loop.failures,
      lastTurn,
      nextBeatAt: loop.nextBeatAt,
      pending:
        loop.pending === null
          ? null
          : {
              attempts: loop.pending.attempts,
              heartbeat: loop.pending.heartbeat,
            },
      standIn: this.#claude() === null || !PRICES.has(this.env.MIND_MODEL),
      tickedAt: this.#tickedAt,
      turns: loop.turns,
    };
  }

  /** What has been spent, for the admin page. */
  #moneySeen(real: number): AdminPage["money"] {
    const today = spendingDayStart(real);
    const since = today - (SPEND_DAYS_SHOWN - 1) * REAL_DAY_MS;

    return {
      budget: readBudget(this.env.DAILY_BUDGET_DOLLARS),
      dayEndsAt: today + REAL_DAY_MS,
      days: spendDays(spendSince(this.#sql, since)),
      ever: spentEver(this.#sql),
      spent: this.#spentUntil(real) !== null,
      spentToday: spentSince(this.#sql, today),
    };
  }

  /** Everything the admin page shows. Null until there is a world. */
  readAdmin(): AdminPage | null {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);

    if (world === null || loop === null) {
      return null;
    }

    const real = Date.now();
    const at = readClock(this.#clock(real), real);
    const paused = pausedSince(this.#sql);
    const mind = loadMind(this.#sql);
    const making = nextMake(this.#sql);

    return {
      reef: {
        at,
        clockScale: this.#clockScale,
        day: dayNumber(world.creature, at),
        doing: describeDoing(world.creature.activity),
      },
      loop: this.#loopSeen(loop),
      models: {
        calf: this.env.CALF_MODEL,
        judge: this.env.JUDGE_MODEL,
        maker: this.env.MAKER_MODEL,
        mind: this.env.MIND_MODEL,
        reader: this.env.READER_MODEL,
        sleep: this.env.SLEEP_MODEL,
      },
      money: this.#moneySeen(real),
      now: real,
      paused: paused === null ? null : { since: paused },
      sessions: {
        making:
          making === null || making.session === null
            ? null
            : { id: making.session, what: making.what },
        mind:
          mind === null || mind.sessionId === null
            ? null
            : { day: mind.day, id: mind.sessionId, stale: mind.stale },
      },
      mail: this.#mailSeen(real, dayNumber(world.creature, at)),
      watch: this.#watchSeen(real),
      x: this.#xSeen(real, dayNumber(world.creature, at)),
    };
  }

  /** Sends viewers the current state of the world. */
  #publish(): void {
    const world = loadWorld(this.#sql);
    const loop = loadLoop(this.#sql);

    if (world === null || loop === null) {
      return;
    }

    const calf = loadCalf(this.#sql);

    this.setState({
      calf:
        calf === null
          ? undefined
          : {
              calf: calf.calf,
              said: calf.said,
              thought: calf.thought,
              turnedAt: calf.turnedAt,
            },
      clockScale: this.#clockScale,
      creature: world.creature,
      events: recentEvents(this.#sql, VIEWER_EVENTS),
      coin: loadCoin(this.#sql).seen ?? undefined,
      gifts: giftsOnMap(this.#sql, GIFTS_SHOWN),
      chest: chestLid(this.#sql, world.display),
      display: world.display,
      home: world.home,
      letters: this.#lettersIn(),
      planted: countPlants(this.#sql) || undefined,
      pocket: this.#pocketSettings() === null ? undefined : true,
      said: world.said,
      seed: world.seed,
      thought: loop.thought,
    });
  }
}
