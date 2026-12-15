import { describe, expect, it } from "bun:test";

import { RESIDENT_NAMES, Who } from "../../../src/client/hud/who.tsx";
import type { Resident } from "../../../src/world/pages.ts";
import { draw, withPage } from "../page.ts";
import { click, found } from "./on-the-page.ts";

withPage();

describe("the names at the head of the card", () => {
  it("are Kotako's and the calf's, with the one that is followed marked", async () => {
    const within = await draw(<Who follows="calf" onFollow={() => null} />);
    const names = [...within.querySelectorAll("button")];

    expect(names.map((name) => name.textContent)).toEqual(["Kotako", "Umi"]);
    expect(names.map((name) => name.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
    ]);
    expect(names.map((name) => name.getAttribute("aria-label"))).toEqual([
      "Follow Kotako",
      "Follow Umi",
    ]);
    expect(RESIDENT_NAMES).toEqual({ calf: "Umi", kotako: "Kotako" });
  });

  it("follow whoever is pressed", async () => {
    const asked: Resident[] = [];

    const within = await draw(
      <Who
        follows="kotako"
        onFollow={(who) => {
          asked.push(who);
        }}
      />
    );

    await click(found(within.querySelector('[aria-label="Follow Umi"]')));
    await click(found(within.querySelector('[aria-label="Follow Kotako"]')));

    expect(asked).toEqual(["calf", "kotako"]);
  });
});
