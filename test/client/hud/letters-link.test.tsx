import { describe, expect, it } from "bun:test";

import { LettersLink } from "../../../src/client/hud/letters-link.tsx";
import { draw, withPage } from "../page.ts";
import { found, named, wordsOf } from "./on-the-page.ts";

withPage();

describe("the way to Kotako's letters", () => {
  it("leads to the post office, in a tab of its own, by an envelope", async () => {
    const within = await draw(<LettersLink />);
    const link = named(within, "Letters at the post office, in a new tab");

    expect(link.getAttribute("href")).toBe("https://mail.pikku.world");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.querySelectorAll("path")).toHaveLength(1);
    expect(link.textContent).toBe("");
  });

  it("names itself for whoever points at it", async () => {
    const within = await draw(<LettersLink />);

    expect(wordsOf(within, "p")).toStrictEqual(["Letters at the post office"]);
    expect(found(within.querySelector("p")).dataset.edge).toBe("end");
  });
});
