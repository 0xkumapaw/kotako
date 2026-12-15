/**
 * What Kotako writes on X, on the phone Kotako carries: a post of its own, or
 * an answer to someone who wrote to Kotako there. The world knows nothing of
 * X. It only says what the words may be, how long the writing takes, and
 * how much of it there may be in a day.
 */

import { HOUR, SECOND } from "./clock.ts";
import { hashUnit } from "./random.ts";

/** The most a post may weigh, as X weighs one. */
export const POST_MAX_WEIGHT = 280;

/** How many posts of its own Kotako may write in a day. */
export const POSTS_PER_DAY = 24;

/**
 * How many answers Kotako may give in a day. It is far more than the posts,
 * as an answer is asked for by the one who wrote, and a post by nobody.
 */
export const REPLIES_PER_DAY = 100;

/** The least Kotako leaves between posts of its own, by the reef's clock. */
export const POST_REST_LEAST_MS = HOUR;

/** The most Kotako may have to leave between posts of its own. */
export const POST_REST_MOST_MS = 2 * HOUR;

/** What the gap after a post is mixed with, so that it is the posts' own. */
const POST_REST_SALT = 0x70_6f_73_74;

/**
 * How long Kotako leaves after a post written at a time, by the reef's
 * clock: somewhere from an hour to two, as chance has it. Chance is taken
 * from the time of the post, so the gap after it is the same however often
 * it is asked about.
 */
export const postRest = (postedAt: number): number =>
  POST_REST_LEAST_MS +
  Math.floor(
    hashUnit(Math.floor(postedAt / SECOND), POST_REST_SALT) *
      (POST_REST_MOST_MS - POST_REST_LEAST_MS)
  );

/**
 * When Kotako may post again, after a last post written at a time, or at
 * any time if there has been none.
 */
export const postReadyAt = (postedAt: number | null): number =>
  postedAt === null ? Number.NEGATIVE_INFINITY : postedAt + postRest(postedAt);

/**
 * The characters X counts as one: the Latin, Greek, Cyrillic, Hebrew, Arabic
 * and Indic alphabets and what is written with them, and the commonest
 * punctuation. It counts anything else as two.
 */
const LIGHT: readonly (readonly [from: number, to: number])[] = [
  [0x00_00, 0x10_ff],
  [0x20_00, 0x20_0d],
  [0x20_10, 0x20_1f],
  [0x20_32, 0x20_37],
];

const isLight = (point: number): boolean =>
  LIGHT.some(([from, to]) => point >= from && point <= to);

/**
 * How much some words weigh as a post. X counts a picture made of several
 * characters as two, and here each of its characters is counted, so this is
 * never less than X would make it.
 */
export const weighPost = (text: string): number => {
  let weight = 0;

  for (const character of text.normalize("NFC")) {
    weight += isLight(character.codePointAt(0) ?? 0) ? 1 : 2;
  }

  return weight;
};

/** Line breaks, and anything that cannot be printed. */
const GAPS = /[\s\p{Cc}]+/gu;

/**
 * The sign that turns a name into a call to its owner. A post is not to
 * call anyone who has not written first, so the sign goes and the name
 * stays.
 */
const CALLING = /(?<![@＠])[@＠]+(?=[\p{L}\p{N}_])/gu;

/**
 * A web address, or anything X would draw as one: it makes a link of any
 * two words with a full stop and no space between them, if the second is
 * the end of an address somewhere. A post with a link in it costs many
 * times what one without does, and could send its reader anywhere.
 */
const ADDRESS = /(?:https?:\/\/|www\.)\S|[\p{L}\p{N}]\.\p{L}{2,}/iu;

/** Whether some words carry a web address, or anything drawn as one. */
export const hasAddress = (text: string): boolean => ADDRESS.test(text);

/**
 * A tag: a word with a hash or a dollar sign in front of it. X draws one as
 * a link too, to everything anyone has written under the same tag, and
 * lists the post there among them. A post of Kotako's stands by itself.
 */
const TAG = /[#＃](?=[\p{N}_]*\p{L})|[$＄](?=\p{L})/u;

/** The shortest run of letters and digits that is taken for a code. */
export const CODE_LENGTH = 24;

/** A run of plain letters and digits with nothing between them. */
const RUN = /[A-Za-z0-9]+/gu;

const LETTER = /[A-Za-z]/u;
const DIGIT = /\d/u;

/**
 * Whether a run is a code: longer than any word, with letters and digits
 * both. It is how a key, a password or the number of an account is written,
 * and nothing that is ever said aloud.
 */
const isCode = (run: string): boolean =>
  run.length >= CODE_LENGTH && LETTER.test(run) && DIGIT.test(run);

/**
 * Some words without any code in them. A stranger's words lose theirs
 * before anyone reads them, as they lose a web address.
 */
export const withoutCodes = (text: string): string =>
  text.replaceAll(RUN, (run) => (isCode(run) ? " " : run));

/** Words as they may be posted, or why they may not be. */
export type Written =
  | { ok: true; text: string }
  | { ok: false; why: "empty" | "long" | "address" | "tag" | "code" };

/**
 * The words of a post as they would go out: on one line, calling nobody.
 * Words that are empty or too long, or that carry an address, a tag or a
 * code, are turned away whole, since a post cut short or changed would be
 * one Kotako never wrote. Kotako has no code to give out, and one that came
 * in a stranger's words is not Kotako's to pass on.
 */
export const tidyPost = (raw: string): Written => {
  const text = raw
    .normalize("NFC")
    .replaceAll(CALLING, "")
    .replaceAll(GAPS, " ")
    .trim();

  if (text === "") {
    return { ok: false, why: "empty" };
  }

  if (hasAddress(text)) {
    return { ok: false, why: "address" };
  }

  if (TAG.test(text)) {
    return { ok: false, why: "tag" };
  }

  if (withoutCodes(text) !== text) {
    return { ok: false, why: "code" };
  }

  return weighPost(text) > POST_MAX_WEIGHT
    ? { ok: false, why: "long" }
    : { ok: true, text };
};

/**
 * The names an answer opens with, each with its sign. That is how an answer
 * on X is addressed, and X writes who an answer is to above it by itself.
 * A name that is part of what is said, such as one with an apostrophe after
 * it, is not one of these.
 */
const ADDRESSED =
  /^[\s\p{Cc}]*(?:[@＠][A-Za-z0-9_]{1,15}(?:[,:!]?[\s\p{Cc}]+|[,:!]?$))+/u;

/**
 * The words of an answer as they would go out. They are held to what a post
 * is held to, and before that they lose the names they open with: with only
 * the sign taken off, the name of the one being answered would be left as
 * the answer's first word.
 */
export const tidyReply = (raw: string): Written =>
  tidyPost(raw.normalize("NFC").replace(ADDRESSED, ""));

/** A name on X as it is written after the sign: letters, digits, underscores. */
const HANDLE = /^[A-Za-z0-9_]{1,15}$/u;

const SIGN = /^[@＠]/u;

/** A name on X without its sign, or null if it could not be one. */
export const tidyHandle = (raw: string): string | null => {
  const name = raw.trim().replace(SIGN, "");

  return HANDLE.test(name) ? name : null;
};

/** Whether two names on X are one: capitals make no difference there. */
export const sameHandle = (one: string, other: string): boolean =>
  one.toLowerCase() === other.toLowerCase();
