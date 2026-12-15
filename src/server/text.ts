import { tidyWords } from "../world/gifts.ts";
import { hasAddress, withoutCodes } from "../world/posts.ts";

const ELLIPSIS = "\u2026";

/**
 * The first half of a character that takes two, left at the end of a line
 * by a cut through the middle of it. An emoji is such a character.
 */
const HALF = /[\uD800-\uDBFF]$/u;

/**
 * Plain text on one line: line breaks and anything unprintable become
 * spaces, and no space is left at either end or beside another.
 */
export const oneLine = (text: string): string =>
  text
    .replaceAll(/\p{Cc}+/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();

/**
 * What may be read from a letter or an X message. Removing an invisible
 * mark can join the halves of an address or a code, so do that first.
 */
export const messageWords = (text: string): string => {
  const words = tidyWords(text)
    .split(" ")
    .filter((word) => !hasAddress(word));

  return oneLine(withoutCodes(words.join(" ")));
};

/**
 * One line of plain text, no longer than it may be: a line that runs long
 * is cut at a word.
 */
export const clip = (text: string, max: number): string => {
  const line = oneLine(text);

  if (line.length <= max) {
    return line;
  }

  const cut = line.slice(0, max - 1).replace(HALF, "");
  const space = cut.lastIndexOf(" ");

  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}${ELLIPSIS}`;
};
