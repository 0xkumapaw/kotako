import { describe, expect, it } from "bun:test";

import { WELL_KNOWN } from "../../src/server/post/roster.ts";

import {
  openWellKnown,
  reachesWorker,
} from "../../scripts/build/well-known.ts";

/** The rules Blume writes for a build of this site. */
const BLUMES = [
  "/*",
  "!/_astro/*",
  "!/*.md",
  "!/*.mdx",
  "!/*.txt",
  "!/.well-known/*",
  "!/404.json",
  "!/agent-readability.json",
  "!/blume-search.json",
  "!/openapi.json",
  "!/api/docs/pages.json",
  "!/api/docs/navigation.json",
];

/** What Blume leaves under /.well-known, in no order. */
const LEFT = [
  { folder: false, name: "ard.json" },
  { folder: true, name: "agent-skills" },
  { folder: false, name: "api-catalog" },
  { folder: false, name: "ai-catalog.json" },
];

const OPENED = openWellKnown(BLUMES, LEFT);

describe("the rules for /.well-known", () => {
  it("keep Kotako's key from the Worker as Blume writes them", () => {
    expect(reachesWorker(BLUMES, WELL_KNOWN)).toBeFalsy();
  });

  it("hand the key to the Worker once Blume's rule has given way", () => {
    expect(reachesWorker(OPENED, WELL_KNOWN)).toBeTruthy();
  });

  it("have a rule for each thing in the folder where Blume's rule was, in the order of their names", () => {
    expect(OPENED).toStrictEqual([
      "/*",
      "!/_astro/*",
      "!/*.md",
      "!/*.mdx",
      "!/*.txt",
      "!/.well-known/agent-skills/*",
      "!/.well-known/ai-catalog.json",
      "!/.well-known/api-catalog",
      "!/.well-known/ard.json",
      "!/404.json",
      "!/agent-readability.json",
      "!/blume-search.json",
      "!/openapi.json",
      "!/api/docs/pages.json",
      "!/api/docs/navigation.json",
    ]);
  });

  it("leave each file in the folder to the files", () => {
    expect(reachesWorker(OPENED, "/.well-known/api-catalog")).toBeFalsy();
    expect(reachesWorker(OPENED, "/.well-known/ard.json")).toBeFalsy();
  });

  it("leave what is inside a folder there to the files", () => {
    expect(
      reachesWorker(OPENED, "/.well-known/agent-skills/index.json")
    ).toBeFalsy();
  });

  it("hand over an address in the folder that no file answers", () => {
    expect(reachesWorker(OPENED, "/.well-known/nothing.json")).toBeTruthy();
  });

  it("hand over all of the folder when a build left nothing in it", () => {
    const opened = openWellKnown(BLUMES, []);

    expect(opened).toHaveLength(BLUMES.length - 1);
    expect(reachesWorker(opened, "/.well-known/ard.json")).toBeTruthy();
  });

  it("come back as they were when Blume's rule is not among them", () => {
    expect(openWellKnown(OPENED, LEFT)).toStrictEqual(OPENED);
    expect(openWellKnown(["/agents/*", "/api/*"], LEFT)).toStrictEqual([
      "/agents/*",
      "/api/*",
    ]);
  });
});

describe("whether a path is asked of the Worker first", () => {
  it("is so when a rule hands it over and none leaves it to the files", () => {
    expect(reachesWorker(BLUMES, "/docs/running/mail")).toBeTruthy();
    expect(reachesWorker(BLUMES, "/api/state")).toBeTruthy();
  });

  it("is not so for a path that no rule hands over", () => {
    expect(reachesWorker(["/agents/*", "/api/*"], "/docs")).toBeFalsy();
    expect(reachesWorker([], WELL_KNOWN)).toBeFalsy();
  });

  it("is not so for a path left to the files, whichever rule comes first", () => {
    expect(reachesWorker(BLUMES, "/docs/running/mail.md")).toBeFalsy();
    expect(reachesWorker(["!/*.md", "/*"], "/docs/running/mail.md")).toBeFalsy();
  });

  it("takes a rule with no star for the one path it names", () => {
    expect(reachesWorker(["/*", "!/404.json"], "/404.json")).toBeFalsy();
    expect(reachesWorker(["/*", "!/404.json"], "/404.json/more")).toBeTruthy();
    expect(reachesWorker(["/404.json"], "/docs/404.json")).toBeFalsy();
  });

  it("takes a rule's dot for a dot, and nothing else", () => {
    expect(reachesWorker(["/*", "!/404.json"], "/404-json")).toBeTruthy();
  });
});
