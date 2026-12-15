import { describe, expect, it } from "bun:test";

import { X } from "lucide-react";

import { Cross } from "../../../src/client/hud/cross.tsx";
import { draw, press, withPage } from "../page.ts";
import { named, pictureIn, strokesOf } from "./on-the-page.ts";

withPage();

/** How many times the cross has asked for what it is on to be shut. */
let shut = 0;

const onClose = (): void => {
  shut += 1;
};

describe("the cross in the corner of what can be shut", () => {
  it("is a button called Close, with a cross printed on it", async () => {
    const within = await draw(<Cross onClose={onClose} />);
    const cross = named(within, "Close");

    expect(cross.tagName).toBe("BUTTON");
    expect(cross.getAttribute("type")).toBe("button");
    expect(cross.textContent).toBe("");
    expect(pictureIn(cross)).toBe(await strokesOf(X));
  });

  it("asks for what it is on to be shut, once for each press", async () => {
    const within = await draw(<Cross onClose={onClose} />);
    const before = shut;
    await press(named(within, "Close"));
    await press(named(within, "Close"));

    expect(shut - before).toBe(2);
  });
});
