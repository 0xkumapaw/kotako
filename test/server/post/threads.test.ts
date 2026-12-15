import { describe, expect, it } from "bun:test";

import { isDomain, pairOf } from "../../../src/server/post/threads.ts";

describe("a creature's address", () => {
  it("is a domain in lower case", () => {
    expect(isDomain("kotako.world")).toBe(true);
    expect(isDomain("mail.kotako.world")).toBe(true);
    expect(isDomain("a-creature.example")).toBe(true);
    expect(isDomain("creature9.example")).toBe(true);
  });

  it("is nothing else", () => {
    expect(isDomain("Kotako.world")).toBe(false);
    expect(isDomain("kotako")).toBe(false);
    expect(isDomain("kotako.world.")).toBe(false);
    expect(isDomain("-kotako.world")).toBe(false);
    expect(isDomain("kotako-.world")).toBe(false);
    expect(isDomain("kotako.world/path")).toBe(false);
    expect(isDomain("https://kotako.world")).toBe(false);
    expect(isDomain("kotako.w0rld")).toBe(false);
    expect(isDomain("kotako .world")).toBe(false);
    expect(isDomain("")).toBe(false);
  });

  it("is no longer than a domain can be", () => {
    const part = "a".repeat(60);
    const long = `${[part, part, part, part].join(".")}.example`;

    expect(long.length).toBeLessThanOrEqual(253);
    expect(isDomain(long)).toBe(true);
    expect(isDomain(`${part}.${long}`)).toBe(false);
  });
});

describe("a thread", () => {
  it("is the same pair whichever creature is named first", () => {
    expect(pairOf("kotako.world", "a.example")).toEqual([
      "a.example",
      "kotako.world",
    ]);
    expect(pairOf("a.example", "kotako.world")).toEqual([
      "a.example",
      "kotako.world",
    ]);
  });
});
