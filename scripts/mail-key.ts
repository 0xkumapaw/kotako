import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";

import { KEY_NAME, keepKey } from "./mail/keep.ts";

/**
 * Makes the key Kotako signs its letters with, and keeps its private half
 * in `.dev.vars`, which git ignores. The private half is never printed:
 * only the public half is, which is what a post office's roster holds.
 *
 *   bun run mail-key
 *
 * Run again, it makes nothing new and says the public half again. See
 * docs/running/mail.mdx.
 */

const FILE = ".dev.vars";

/** Only whoever runs the reef may read the file. */
const OWNER_ONLY = 0o600;

/** The file as it is, or nothing if there is none yet. */
const read = async (): Promise<string> => {
  try {
    return await readFile(FILE, "utf-8");
  } catch {
    return "";
  }
};

const kept = await keepKey(await read());

if (kept.made) {
  await writeFile(FILE, kept.text, { mode: OWNER_ONLY });
}

process.stdout.write(
  `${
    kept.made
      ? `A new key was made, and its private half kept in ${FILE} as ${KEY_NAME}.`
      : `${FILE} has a key for the post in it already, which was let be.`
  }\n\nIts public half, for the post office's roster: ${kept.key}\n`
);
