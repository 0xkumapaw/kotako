import { describe, expect, it } from "bun:test";

import { HOUR, MINUTE } from "../../src/world/clock.ts";
import {
  CODE_LENGTH,
  POSTS_PER_DAY,
  POST_MAX_WEIGHT,
  POST_REST_LEAST_MS,
  POST_REST_MOST_MS,
  postReadyAt,
  postRest,
  REPLIES_PER_DAY,
  sameHandle,
  tidyHandle,
  tidyPost,
  tidyReply,
  weighPost,
  withoutCodes,
} from "../../src/world/posts.ts";

describe("how much a post weighs", () => {
  it("counts a letter of the commonest alphabets as one, and anything else as two", () => {
    expect(weighPost("Low tide")).toBe(8);
    expect(weighPost("Привет, море")).toBe(12);
    expect(weighPost("“So—”")).toBe(5);
    expect(weighPost("海")).toBe(2);
    expect(weighPost("🦫")).toBe(2);
  });

  it("counts a letter and its accent as the one letter they make", () => {
    expect(weighPost("é")).toBe(1);
    expect(weighPost("")).toBe(0);
  });
});

describe("the words of a post", () => {
  it("remove every calling sign before a name in a post or reply", () => {
    const written = { ok: true, text: "Hello Sam and Mo!" } as const;
    expect(tidyPost("Hello @@Sam and ＠@＠Mo!")).toStrictEqual(written);
    expect(tidyReply("@Lee Hello @＠Sam and ＠＠Mo!")).toStrictEqual(written);
  });

  it("go out on one line", () => {
    expect(tidyPost("  The tide\r\nis  out.\u0007 ")).toStrictEqual({
      ok: true,
      text: "The tide is out.",
    });
  });

  it("call nobody: a name keeps its letters and loses its sign", () => {
    expect(tidyPost("Thank you @sam and ＠Mo_2!")).toStrictEqual({
      ok: true,
      text: "Thank you sam and Mo_2!",
    });
    // A sign that is not in front of a name calls nobody, and stays.
    expect(tidyPost("Meet me @ the jetty")).toStrictEqual({
      ok: true,
      text: "Meet me @ the jetty",
    });
  });

  it("are turned away whole if there are none", () => {
    expect(tidyPost(" \n\t ")).toStrictEqual({ ok: false, why: "empty" });
    expect(tidyPost("")).toStrictEqual({ ok: false, why: "empty" });
  });

  it("are turned away if they carry a web address, or anything X would draw as one", () => {
    const refused = { ok: false, why: "address" } as const;

    expect(tidyPost("See https://example.com/tides")).toStrictEqual(refused);
    expect(tidyPost("See WWW.example.com")).toStrictEqual(refused);
    expect(tidyPost("It is on example.com somewhere")).toStrictEqual(refused);
    expect(tidyPost("The tide is out.Then it comes in.")).toStrictEqual(
      refused
    );
  });

  it("are turned away if they carry a tag, which X would draw as a link too", () => {
    const refused = { ok: false, why: "tag" } as const;

    for (const words of [
      "Low tide again #reef",
      "A good morning for it. ＃frogs",
      "Third one today #3rd",
      "$SNACK is all I think about",
      "Berries ＄Berry",
    ]) {
      expect(tidyPost(words)).toStrictEqual(refused);
    }
  });

  it("may have a hash or a dollar sign in them that makes no tag", () => {
    for (const words of [
      "The frogs are #1 at singing.",
      "A shell like that must be worth $5 at least.",
      "Up the track # down the track",
    ]) {
      expect(tidyPost(words)).toStrictEqual({ ok: true, text: words });
    }
  });

  it("are turned away if they carry a code: a long run of letters and digits", () => {
    const refused = { ok: false, why: "code" } as const;
    const code = `k9${"aB3x".repeat(CODE_LENGTH / 4)}`;

    expect(tidyPost(`Somebody left this: ${code}`)).toStrictEqual(refused);
    expect(tidyPost(`${code}.`)).toStrictEqual(refused);
    expect(tidyPost(`a1${"b".repeat(CODE_LENGTH - 2)}`)).toStrictEqual(refused);
  });

  it("may have a long word or a long number in them, or a short run of both", () => {
    for (const words of [
      `Z${"z".repeat(CODE_LENGTH * 2)}.`,
      `I counted to ${"9".repeat(CODE_LENGTH)} frogs, or near enough.`,
      `a1${"b".repeat(CODE_LENGTH - 3)} is no word I know.`,
      `Up at 6am, ${"very-".repeat(8)}early.`,
    ]) {
      expect(tidyPost(words)).toStrictEqual({ ok: true, text: words });
    }
  });

  it("may have full stops in them that make no address", () => {
    for (const words of [
      "It was 3.5 metres, e.g. quite high.",
      "Wait...what was that?",
      "Up at 6 a.m. again. Good.",
    ]) {
      expect(tidyPost(words)).toStrictEqual({ ok: true, text: words });
    }
  });

  it("may weigh as much as X allows and no more, and are never cut short", () => {
    const most = "x".repeat(POST_MAX_WEIGHT);

    expect(tidyPost(most)).toStrictEqual({ ok: true, text: most });
    expect(tidyPost(`${most}x`)).toStrictEqual({ ok: false, why: "long" });
    // A picture weighs two, so half as many of them fit.
    expect(tidyPost("🦫".repeat(POST_MAX_WEIGHT / 2)).ok).toBeTruthy();
    expect(tidyPost("🦫".repeat(POST_MAX_WEIGHT / 2 + 1))).toStrictEqual({
      ok: false,
      why: "long",
    });
  });
});

describe("a stranger's words", () => {
  it("lose any code in them, and nothing else", () => {
    const code = `0x${"4fE2".repeat(CODE_LENGTH / 4)}`;

    expect(withoutCodes(`send it to ${code} today`)).toBe("send it to   today");
    expect(withoutCodes("hello from the mainland, all 12 of us")).toBe(
      "hello from the mainland, all 12 of us"
    );
  });
});

describe("a name on X", () => {
  it("is letters, digits and underscores, with or without its sign", () => {
    expect(tidyHandle("kotako_world")).toBe("kotako_world");
    expect(tidyHandle(" @Sam_2 ")).toBe("Sam_2");
    expect(tidyHandle("＠sam")).toBe("sam");
  });

  it("is nothing else", () => {
    expect(tidyHandle("")).toBeNull();
    expect(tidyHandle("@")).toBeNull();
    expect(tidyHandle("sam smith")).toBeNull();
    expect(tidyHandle("sam.smith")).toBeNull();
    expect(tidyHandle("a".repeat(16))).toBeNull();
  });

  it("is the same name whatever its capitals", () => {
    expect(sameHandle("Kotako_World", "kotako_world")).toBeTruthy();
    expect(sameHandle("kotako_world", "kotako_wor1d")).toBeFalsy();
  });
});

describe("how much Kotako may write in a day", () => {
  it("is a few posts with an hour or two between them, and a great many more answers", () => {
    expect(POSTS_PER_DAY).toBe(24);
    expect(REPLIES_PER_DAY).toBe(100);
    expect(POST_REST_LEAST_MS).toBe(HOUR);
    expect(POST_REST_MOST_MS).toBe(2 * HOUR);
  });
});

describe("the gap after a post", () => {
  const posts = Array.from(
    { length: 200 },
    (_, index) => 1_797_000_000_000 + index * 37 * MINUTE
  );

  it("is from an hour to two", () => {
    for (const at of posts) {
      expect(postRest(at)).toBeGreaterThanOrEqual(HOUR);
      expect(postRest(at)).toBeLessThan(2 * HOUR);
    }
  });

  it("is the same however often it is asked", () => {
    expect(posts.map(postRest)).toStrictEqual(posts.map(postRest));
  });

  it("is not the same after every post", () => {
    const gaps = posts.map(postRest);

    expect(new Set(gaps).size).toBeGreaterThan(100);
    expect(Math.min(...gaps)).toBeLessThan(HOUR + 15 * MINUTE);
    expect(Math.max(...gaps)).toBeGreaterThan(2 * HOUR - 15 * MINUTE);
  });

  it("says when the next post may go", () => {
    expect(postReadyAt(null)).toBe(Number.NEGATIVE_INFINITY);
    expect(postReadyAt(posts[0] ?? 0)).toBe(
      (posts[0] ?? 0) + postRest(posts[0] ?? 0)
    );
  });
});

describe("the words of an answer", () => {
  it("lose the names they open with, which is how an answer on X is addressed", () => {
    const said = { ok: true, text: "What did you notice?" } as const;

    for (const words of [
      "@sam What did you notice?",
      "@sam, What did you notice?",
      "＠Mo_2: What did you notice?",
      "@sam! What did you notice?",
      " \n@sam\n@Mo_2 What did you notice?",
    ]) {
      expect(tidyReply(words)).toStrictEqual(said);
    }
  });

  it("keep a name that is part of what is said, without its sign", () => {
    expect(tidyReply("@sam's crab is back.")).toStrictEqual({
      ok: true,
      text: "sam's crab is back.",
    });
    expect(tidyReply("Was it @sam who left the shell?")).toStrictEqual({
      ok: true,
      text: "Was it sam who left the shell?",
    });
    // A name with no sign is a word like any other, and is Kotako's to say.
    expect(tidyReply("Sam, what did you notice?")).toStrictEqual({
      ok: true,
      text: "Sam, what did you notice?",
    });
    // Nobody on X has a name this long, so it is not one.
    expect(tidyReply("@abcdefghijklmnopq what is that?")).toStrictEqual({
      ok: true,
      text: "abcdefghijklmnopq what is that?",
    });
  });

  it("are turned away if a name is all there is", () => {
    for (const words of ["@sam", "@sam, ", "@sam @Mo_2!"]) {
      expect(tidyReply(words)).toStrictEqual({ ok: false, why: "empty" });
    }
  });

  it("are held to what a post is held to, once the names are gone", () => {
    const most = "x".repeat(POST_MAX_WEIGHT);

    expect(tidyReply(`@sam ${most}`)).toStrictEqual({ ok: true, text: most });
    expect(tidyReply(`@sam ${most}x`)).toStrictEqual({
      ok: false,
      why: "long",
    });
    expect(tidyReply("@sam See example.com")).toStrictEqual({
      ok: false,
      why: "address",
    });
  });
});
