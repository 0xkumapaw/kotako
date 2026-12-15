import { generateKeyPairSync } from "node:crypto";

import { publicHalfOf } from "../../src/server/post/tokens.ts";

/**
 * Gives a reef a key to sign its letters with, in the file its settings for
 * one machine are kept in. The private half goes into the file and nowhere
 * else: it is never printed, and only the public half is given back, which
 * is what a post office's roster holds.
 */

/** The name the private half is kept under. */
export const KEY_NAME = "MAIL_KEY";

const LINE = new RegExp(`^\\s*${KEY_NAME}\\s*=\\s*"?([^"\\n]*)"?\\s*$`, "mu");

/**
 * A new key's private half, in the form called PKCS #8, in base64url, as
 * the world reads it.
 */
export const newKey = (): Promise<string> =>
  Promise.resolve(
    generateKeyPairSync("ed25519")
      .privateKey.export({ format: "der", type: "pkcs8" })
      .toString("base64url")
  );

export interface KeptKey {
  /** The file as it should now be. */
  text: string;
  /** The public half of the key whose private half is in it. */
  key: string;
  /** Whether the key was made just now, and was not there already. */
  made: boolean;
}

/**
 * The file with a key for the post in it. One that is there already is let
 * be, so that a key a roster holds is never lost by running this twice. A
 * line that is there and is not a key is not written over either: it may be
 * a key with a slip in it.
 */
export const keepKey = async (
  text: string,
  make: () => Promise<string> = newKey
): Promise<KeptKey> => {
  const written = LINE.exec(text)?.[1];

  if (written !== undefined) {
    const key = await publicHalfOf(written);

    if (key === null) {
      throw new Error(
        `${KEY_NAME} is set to something that is not the private half of a key. Put it right, or take the line out to have a new key made.`
      );
    }

    return { key, made: false, text };
  }

  const made = await make();
  const key = await publicHalfOf(made);

  if (key === null) {
    throw new Error("The key that was made could not be read back.");
  }

  const gap = text === "" || text.endsWith("\n") ? "" : "\n";

  return { key, made: true, text: `${text}${gap}${KEY_NAME}=${made}\n` };
};
