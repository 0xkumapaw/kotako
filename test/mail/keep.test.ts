import { describe, expect, it } from "bun:test";

import { KEY_NAME, keepKey, newKey } from "../../scripts/mail/keep.ts";
import { publicHalfOf } from "../../src/server/post/tokens.ts";

/** A key only the tests have, made afresh for each run. */
const KEY = await newKey();
const PUBLIC = (await publicHalfOf(KEY)) ?? "";

const made = () => Promise.resolve(KEY);
const botched = () => Promise.resolve("not a key");

describe("giving a reef a key to sign its letters with", () => {
  it("writes a new key's private half after what is in the file, and gives its public half", async () => {
    const kept = await keepKey("ADMIN_SECRET=something\n", made);

    expect(PUBLIC).toMatch(/^[\w-]{43}$/u);
    expect(kept).toStrictEqual({
      key: PUBLIC,
      made: true,
      text: `ADMIN_SECRET=something\n${KEY_NAME}=${KEY}\n`,
    });
  });

  it("begins a file that has nothing in it, and a line where the last was not ended", async () => {
    const empty = await keepKey("", made);
    const unended = await keepKey("ADMIN_SECRET=something", made);

    expect(empty.text).toBe(`${KEY_NAME}=${KEY}\n`);
    expect(unended.text).toBe(`ADMIN_SECRET=something\n${KEY_NAME}=${KEY}\n`);
  });

  it("makes a key of its own when it is given none, good for its public half", async () => {
    const kept = await keepKey("");
    const key = kept.text.slice(`${KEY_NAME}=`.length).trim();

    expect(key).not.toBe(KEY);
    expect(await publicHalfOf(key)).toBe(kept.key);
  });

  it("lets a key that is there already be, however it is written", async () => {
    const plain = `ADMIN_SECRET=something\n${KEY_NAME}=${KEY}\n`;
    const quoted = `${KEY_NAME} = "${KEY}"`;

    expect(await keepKey(plain, botched)).toStrictEqual({
      key: PUBLIC,
      made: false,
      text: plain,
    });
    const again = await keepKey(quoted, botched);

    expect(again.key).toBe(PUBLIC);
  });

  it("will not write over a line that is not a key", async () => {
    await expect(keepKey(`${KEY_NAME}=oops\n`, made)).rejects.toThrow(
      `${KEY_NAME} is set to something that is not the private half of a key.`
    );
  });

  it("says so if the key it made cannot be read back", async () => {
    await expect(keepKey("", botched)).rejects.toThrow(
      "The key that was made could not be read back."
    );
  });
});
