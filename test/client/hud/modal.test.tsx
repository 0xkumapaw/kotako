import { afterEach, describe, expect, it, spyOn } from "bun:test";

import { act } from "react";

import { Modal } from "../../../src/client/hud/modal.tsx";
import { Panel } from "../../../src/client/hud/panel.tsx";
import { draw, key, press, withPage } from "../page.ts";
import { found, named, worded } from "./on-the-page.ts";

withPage();

/** How many times the sheet, and the page under it, have asked to be shut. */
const shut = { page: 0, sheet: 0 };

const onClose = (): void => {
  shut.sheet += 1;
};

const onClosePage = (): void => {
  shut.page += 1;
};

interface PageProps {
  /** Whether the sheet is open over the page. */
  open: boolean;
  /** Whether the button that opens it is still on the page. */
  button?: boolean;
}

/** A page with a button of its own, and the sheet while it is open. */
const Page = ({ open, button = true }: PageProps) => (
  <>
    {button ? <button type="button">Leave a gift</button> : null}
    {open ? (
      <Modal onClose={onClose} title="Leave a gift">
        <p>What a test put on it.</p>
        <input aria-label="A picture" type="file" />
      </Modal>
    ) : null}
  </>
);

/** A page of the almanac, with the sheet open over it. */
const Almanac = ({ open }: PageProps) => (
  <Panel onClose={onClosePage} stamp={null} title="Gifts">
    <Page open={open} />
  </Panel>
);

/** The sheet's own dialog, which is the last one on the page. */
const sheetIn = (within: HTMLElement): HTMLDialogElement =>
  found([...within.querySelectorAll("dialog")].at(-1));

/** What is beside the sheet: the one button nobody is told about. */
const beside = (within: HTMLElement): HTMLElement =>
  found(within.querySelector<HTMLElement>('button[aria-hidden="true"]'));

/** Has something on the page say that it was cancelled, as a browser does. */
const cancel = async (on: Element, bubbles: boolean): Promise<Event> => {
  const event = new Event("cancel", { bubbles, cancelable: true });

  await act(() => {
    on.dispatchEvent(event);
  });

  return event;
};

describe("a sheet of paper laid over everything else", () => {
  afterEach(() => {
    shut.page = 0;
    shut.sheet = 0;
  });

  it("is a dialog that takes its name from the title at its top", async () => {
    const within = await draw(<Page open />);
    const sheet = sheetIn(within);

    const title = document.querySelector(
      `[id="${sheet.getAttribute("aria-labelledby")}"]`
    );

    expect(title?.tagName).toBe("H2");
    expect(title?.textContent).toBe("Leave a gift");
  });

  it("is opened as one that the rest of the page waits behind", async () => {
    const opened = spyOn(HTMLDialogElement.prototype, "showModal");
    const within = await draw(<Page open />);
    const times = opened.mock.calls.length;
    opened.mockRestore();

    expect(times).toBe(1);
    expect(sheetIn(within).open).toBeTruthy();
  });

  it("shows what it was given under its name", async () => {
    const within = await draw(<Page open />);

    expect(sheetIn(within).textContent).toBe(
      "Leave a giftWhat a test put on it."
    );
  });

  it("asks to be shut when its cross is pressed", async () => {
    const within = await draw(<Page open />);
    await press(named(sheetIn(within), "Close"));

    expect(shut.sheet).toBe(1);
  });

  it("asks to be shut by a press on what is beside it, which no keyboard reaches", async () => {
    const within = await draw(<Page open />);
    const dimmed = beside(within);
    await press(dimmed);

    expect(shut.sheet).toBe(1);
    expect(dimmed.tabIndex).toBe(-1);
    expect(dimmed.textContent).toBe("");
  });

  it("asks to be shut when the browser asks, and keeps the browser from shutting it", async () => {
    const within = await draw(<Page open />);
    const asked = await cancel(sheetIn(within), false);

    expect(shut.sheet).toBe(1);
    expect(asked.defaultPrevented).toBeTruthy();
    expect(sheetIn(within).open).toBeTruthy();
  });

  it("is not shut when a visitor shuts the box they were picking a file from", async () => {
    const within = await draw(<Page open />);
    const asked = await cancel(named(within, "A picture"), true);

    expect(shut.sheet).toBe(0);
    expect(asked.defaultPrevented).toBeFalsy();
  });

  it("keeps Escape from the page of the almanac it is open over", async () => {
    const within = await draw(<Almanac open />);
    await key("Escape", named(within, "A picture"));
    await key("Escape", document.body);

    expect(shut.page).toBe(0);
  });

  it("lets every other key through to the rest of the page", async () => {
    let heard = 0;

    const hear = (): void => {
      heard += 1;
    };

    document.addEventListener("keydown", hear);
    const within = await draw(<Almanac open />);
    await key("Enter", named(within, "A picture"));
    document.removeEventListener("keydown", hear);

    expect(heard).toBe(1);
    expect(shut.page).toBe(0);
  });

  it("gives Escape back to the page under it once it has been taken away", async () => {
    const within = await draw(<Almanac open />);
    await draw(<Almanac open={false} />, within);
    await key("Escape", document.body);

    expect(shut.page).toBe(1);
  });

  it("takes whoever opened it to the sheet, and puts them back when it is taken away", async () => {
    const within = await draw(<Page open={false} />);
    const button = worded(within, "button", "Leave a gift");
    button.focus();
    await draw(<Page open />, within);
    const sheet = sheetIn(within);
    const inside = document.activeElement;
    await draw(<Page open={false} />, within);

    expect(inside).toBe(sheet.firstElementChild);
    expect(inside?.contains(named(sheet, "Close"))).toBeTruthy();
    expect(document.activeElement).toBe(button);
  });

  it("puts nobody back on a button that has gone by the time it is taken away", async () => {
    const within = await draw(<Page open={false} />);
    worded(within, "button", "Leave a gift").focus();
    await draw(<Page open />, within);
    await draw(<Page button={false} open />, within);
    await draw(<Page button={false} open={false} />, within);

    expect(document.activeElement).toBe(document.body);
  });

  it("shuts its dialog as it is taken away, so that nothing is left waiting behind it", async () => {
    const within = await draw(<Page open />);
    const sheet = sheetIn(within);
    await draw(<Page open={false} />, within);

    expect(sheet.open).toBeFalsy();
    expect(sheet.isConnected).toBeFalsy();
  });
});
