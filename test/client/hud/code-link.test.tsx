import { describe, expect, it } from "bun:test";

import { CodeLink } from "../../../src/client/hud/code-link.tsx";
import { draw, withPage } from "../page.ts";
import { found, named, wordsOf } from "./on-the-page.ts";

withPage();

describe("the way to Kotako's code", () => {
  it("leads to it on GitHub, in a tab of its own, by GitHub's mark", async () => {
    const within = await draw(<CodeLink />);
    const link = named(within, "Code on GitHub, in a new tab");

    expect(link.getAttribute("href")).toBe(
      "https://github.com/0xkumapaw/kotako"
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.querySelectorAll("path")).toHaveLength(1);
    expect(link.textContent).toBe("");
  });

  it("names itself for whoever points at it", async () => {
    const within = await draw(<CodeLink />);

    expect(wordsOf(within, "p")).toStrictEqual(["Code on GitHub"]);
    expect(found(within.querySelector("p")).dataset.edge).toBe("end");
  });
});
