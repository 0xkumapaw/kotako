import { describe, expect, it } from "bun:test";

import type { Activity } from "../../src/world/activities.ts";
import {
  LETTERS_PER_DAY,
  LETTER_MAX_LENGTH,
  atPost,
  tidyLetter,
} from "../../src/world/letters.ts";

describe("the words of a letter", () => {
  it("go as they were written, lines and all, with the space round them gone", () => {
    expect(tidyLetter("  Hello.\n\nThe tide is out.  \n")).toStrictEqual({
      ok: true,
      text: "Hello.\n\nThe tide is out.",
    });
  });

  it("are a letter and its accent as the one letter they make", () => {
    expect(tidyLetter("Café")).toStrictEqual({ ok: true, text: "Café" });
  });

  it("are turned away if there are none", () => {
    expect(tidyLetter(" \n\t ")).toStrictEqual({ ok: false, why: "empty" });
  });

  it("are turned away with a web address in them, or anything drawn as one", () => {
    expect(tidyLetter("Have a look at https://kotako.world")).toStrictEqual({
      ok: false,
      why: "address",
    });
    expect(tidyLetter("It is all at kotako.world")).toStrictEqual({
      ok: false,
      why: "address",
    });
  });

  it("are turned away with a code in them", () => {
    expect(tidyLetter(`The key is a1${"b2c3".repeat(8)}`)).toStrictEqual({
      ok: false,
      why: "code",
    });
  });

  it("may be as long as the post office takes, and no longer", () => {
    expect(tidyLetter("x".repeat(LETTER_MAX_LENGTH)).ok).toBeTruthy();
    expect(tidyLetter("x".repeat(LETTER_MAX_LENGTH + 1))).toStrictEqual({
      ok: false,
      why: "long",
    });
    // A picture is one character, however many it is made of.
    expect(tidyLetter("🦫".repeat(LETTER_MAX_LENGTH)).ok).toBeTruthy();
  });
});

describe("how much Kotako may write", () => {
  it("is ten letters a day, of a thousand characters each", () => {
    expect(LETTERS_PER_DAY).toBe(10);
    expect(LETTER_MAX_LENGTH).toBe(1000);
  });
});

describe("where a letter waits", () => {
  const settled: Activity = {
    endsAt: null,
    kind: "idle",
    placeId: "mooring",
    startedAt: 0,
  };

  it("is reached by Kotako settled at the Mooring and awake", () => {
    expect(atPost(settled)).toBeTruthy();
    expect(atPost({ ...settled, kind: "writing" })).toBeTruthy();
  });

  it("is not reached on the way there, from elsewhere, out at a landmark or asleep", () => {
    expect(atPost({ ...settled, kind: "walking" })).toBeFalsy();
    expect(atPost({ ...settled, placeId: "den" })).toBeFalsy();
    expect(atPost({ ...settled, landmark: "anchor" })).toBeFalsy();
    expect(atPost({ ...settled, kind: "sleeping" })).toBeFalsy();
  });
});
