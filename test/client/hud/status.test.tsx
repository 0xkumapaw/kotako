import { afterEach, describe, expect, it } from "bun:test";

import { Haze, Moon, Sun, ThermometerSun, Wind } from "lucide-react";

import { Asleep, Doing, Time } from "../../../src/client/hud/status.tsx";
import type { DayPhase } from "../../../src/world/clock.ts";
import type { Weather } from "../../../src/world/weather.ts";
import { draw, withPage } from "../page.ts";
import { click, found, strokesOf } from "./on-the-page.ts";

withPage();

/** Five past six in the morning by the reef's clock, which is UTC. */
const NOW = Date.UTC(2026, 0, 15, 6, 5);

/** How many times that line has asked for the diary to be opened. */
const diary = { opened: 0 };

const onDiary = (): void => {
  diary.opened += 1;
};

/** The picture of the sea beside the time, in a sea at a time of day. */
const seaIn = async (weather: Weather, phase: DayPhase): Promise<string> => {
  const within = await draw(<Time now={NOW} phase={phase} weather={weather} />);

  return found(within.querySelector<SVGElement>("[aria-hidden] svg")).innerHTML;
};

describe("the first line of the caption", () => {
  it("gives the reef's time and the sea to a screen reader in a sentence", async () => {
    const within = await draw(
      <Time now={NOW} phase="morning" weather="murky" />
    );

    const [time] = within.querySelectorAll("p > span");

    expect(time?.textContent).toBe(
      "The time on the reef is 6:05 am. The sea is murky."
    );
  });

  it("names the sea in a word beside the time, for whoever can see it", async () => {
    const within = await draw(
      <Time now={NOW} phase="morning" weather="surge" />
    );

    const word = found(within.querySelector("[aria-hidden]"));

    expect(word.textContent).toBe("Surging");
  });

  it("has a picture for each state of the sea", async () => {
    expect(await seaIn("calm", "morning")).toBe(await strokesOf(Sun));
    expect(await seaIn("murky", "morning")).toBe(await strokesOf(Haze));
    expect(await seaIn("warm", "morning")).toBe(
      await strokesOf(ThermometerSun)
    );
    expect(await seaIn("surge", "morning")).toBe(await strokesOf(Wind));
  });

  it("has the moon there on a calm night, and the sea on any other", async () => {
    expect(await seaIn("calm", "night")).toBe(await strokesOf(Moon));
    expect(await seaIn("calm", "afternoon")).toBe(await strokesOf(Sun));
    expect(await seaIn("surge", "night")).toBe(await strokesOf(Wind));
  });
});

describe("what whoever the card is of is doing", () => {
  it("is said in plain words", async () => {
    const within = await draw(<Doing text="Swimming to the Wreck" />);

    expect(within.textContent).toBe("Swimming to the Wreck");
  });
});

describe("the card's last line while whoever it is of is asleep", () => {
  afterEach(() => {
    diary.opened = 0;
  });

  it("is not there while they are up", async () => {
    const within = await draw(
      <Asleep asleep={false} onDiary={onDiary} waking={null} />
    );

    expect(within.textContent).toBe("");
  });

  it("says how long until they wake, and links to the day's diary", async () => {
    const within = await draw(
      <Asleep asleep onDiary={onDiary} waking="Wakes in 20 minutes" />
    );

    const link = found(within.querySelector("a"));

    expect(within.textContent).toBe("Wakes in 20 minutes. Read today’s diary");
    expect(link.textContent).toBe("Read today’s diary");
    expect(link.getAttribute("href")).toBe("/diary");
  });

  it("opens the diary over the reef when its link is pressed, and goes nowhere", async () => {
    const within = await draw(
      <Asleep asleep onDiary={onDiary} waking="Wakes in 20 minutes" />
    );

    const pressed = await click(found(within.querySelector("a")));

    expect(diary.opened).toBe(1);
    expect(pressed.defaultPrevented).toBeTruthy();
  });

  it("leaves a click that asks for a new tab to the browser", async () => {
    const within = await draw(
      <Asleep asleep onDiary={onDiary} waking="Wakes in 20 minutes" />
    );

    const pressed = await click(found(within.querySelector("a")), {
      metaKey: true,
    });

    expect(diary.opened).toBe(0);
    expect(pressed.defaultPrevented).toBeFalsy();
  });

  it("has the link alone where there is no waking to name", async () => {
    const within = await draw(
      <Asleep asleep onDiary={onDiary} waking={null} />
    );

    expect(within.textContent).toBe("Read today’s diary");
  });

  it("has the wait alone while the diary is open", async () => {
    const within = await draw(
      <Asleep asleep onDiary={null} waking="Wakes in 20 minutes" />
    );

    expect(within.textContent?.trim()).toBe("Wakes in 20 minutes.");
    expect(within.querySelector("a")).toBeNull();
  });

  it("is not there with neither a waking to name nor a diary to open", async () => {
    const within = await draw(<Asleep asleep onDiary={null} waking={null} />);

    expect(within.textContent).toBe("");
  });
});
