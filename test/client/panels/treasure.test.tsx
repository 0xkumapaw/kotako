import { describe, expect, it } from "bun:test";

import { namePlant } from "../../../src/client/live/looked-at.ts";
import {
  Treasure,
  countBurns,
  countShells,
  dayOf,
  percentOf,
} from "../../../src/client/panels/treasure.tsx";
import type { TreasureProps } from "../../../src/client/panels/treasure.tsx";
import type { PlantsPage, ShellsPage } from "../../../src/world/pages.ts";
import type { PlantOnReef } from "../../../src/world/plants.ts";
import type { CoinOnReef } from "../../../src/world/viewer.ts";
import { named, wordsOf } from "../hud/on-the-page.ts";
import { asked, draw, press, settle, withPage } from "../page.ts";
import {
  addressOf,
  button,
  keep,
  keepFailing,
  keepWaiting,
  part,
} from "./almanac.ts";

withPage();

const MINT = "TheCoinOfTheTestsTheCoinOfTheTests1111111111";
const TREASURY = "TheTreasuryOfTheTestsTheTreasuryOfTheTests11";

/** A coin just named: nothing has been read of it yet. */
const UNREAD: CoinOnReef = {
  holders: [],
  mint: MINT,
  shell: null,
  treasury: null,
  treasuryAddress: TREASURY,
  whaleAt: null,
};

/** The wallet shells are sent from, on a reef that sends them. */
const FROM = "TheWalletShellsAreSentFromInTheTests11111111";

/** The ninth of December 2026, as the day began in UTC. */
const NINTH = Date.UTC(2026, 11, 9);
const DAY_MS = 24 * 60 * 60 * 1000;

/** Two shells that landed, the newer first, as the server sends them. */
const SENT: ShellsPage = {
  shells: [
    {
      day: NINTH,
      pearl: false,
      signature: "2suyp15TUn7xbGfVjPmZ9VRvUeTo8FAK",
      sol: 0.02,
    },
    {
      day: NINTH - DAY_MS,
      pearl: true,
      signature: "5hQ1ZzY8mN3kLp2WvXc7RtB6dFgJ4sA9",
      sol: 0.005,
    },
  ],
  sol: 0.025,
  total: 2,
};

/** Opens the page on a reef that sends shells and has sent these. */
const openOn = async (sent: ShellsPage): Promise<HTMLElement> => {
  keep(new Map([["/api/shells", sent]]));

  const within = await draw(
    <Treasure coin={{ ...READ, shell: { from: FROM, sol: 0.02 } }} />
  );

  await settle();

  return part(within, "Shells sent");
};

/** The same once Solana has answered. */
const READ: CoinOnReef = {
  ...UNREAD,
  holders: [
    { id: "BenBenBe", share: 0.0512 },
    { id: "AnnaAnna", share: 0.03 },
  ],
  treasury: { coins: 1_234_567.8, sol: 2.5 },
};

describe("the page on Kotako's coin", () => {
  it("says so on a reef that knows of none, and asks the server for nothing", async () => {
    const within = await draw(<Treasure coin={null} />);

    expect(wordsOf(within, "output")).toStrictEqual([
      "Nothing is known of a coin on this reef yet.",
    ]);
    expect(asked).toStrictEqual([]);
  });

  it("gives the coin's address in full, and the way to look it up", async () => {
    const within = await draw(<Treasure coin={READ} />);
    const link = named(within, "The coin on Solscan, in a new tab");

    expect(wordsOf(within, "code")).toStrictEqual([MINT, TREASURY]);
    expect(link.getAttribute("href")).toBe(`https://solscan.io/token/${MINT}`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("says what the treasury holds, and where it is", async () => {
    const within = await draw(<Treasure coin={READ} />);
    const link = named(within, "The treasury on Solscan, in a new tab");

    expect(wordsOf(within, "dt")).toStrictEqual(["SOL", "Kotako’s coin"]);
    expect(wordsOf(within, "dd")).toStrictEqual(["2.5", "1,234,568"]);
    expect(link.getAttribute("href")).toBe(
      `https://solscan.io/account/${TREASURY}`
    );
  });

  it("says only what SOL it has while the coin cannot be read", async () => {
    const within = await draw(
      <Treasure coin={{ ...READ, treasury: { coins: null, sol: 0.75 } }} />
    );

    expect(wordsOf(within, "dt")).toStrictEqual(["SOL"]);
    expect(wordsOf(within, "dd")).toStrictEqual(["0.75"]);
  });

  it("says the treasury has not been read until it has", async () => {
    const within = await draw(<Treasure coin={UNREAD} />);

    expect(wordsOf(within, "dd")).toStrictEqual([]);
    expect(wordsOf(within, "p")).toContain(
      "The reef has not been able to read it yet."
    );
  });

  it("has nothing on a treasury where none is named", async () => {
    const within = await draw(
      <Treasure coin={{ ...READ, treasuryAddress: null }} />
    );

    expect(wordsOf(within, "h3")).toStrictEqual([
      "The coin",
      "Swim as a holder",
    ]);
    expect(wordsOf(within, "code")).toStrictEqual([MINT]);
  });

  it("opens on the coin, with who holds it on a side of its own", async () => {
    const within = await draw(<Treasure coin={READ} />);
    const first = wordsOf(within, "h3");
    await press(button(within, "Holders"));
    const second = wordsOf(within, "h3");
    const pressed = button(within, "Holders").getAttribute("aria-pressed");
    await press(button(within, "The coin"));

    expect(first).not.toContain("Who holds the most");
    expect(second).toStrictEqual(["Who holds the most"]);
    expect(pressed).toBe("true");
    expect(wordsOf(within, "h3")).toStrictEqual(first);
  });

  it("lists who holds the most, biggest first, by the start of each address", async () => {
    const within = await draw(<Treasure coin={READ} />);
    await press(button(within, "Holders"));

    expect(wordsOf(within, "ol > li")).toStrictEqual([
      "BenBenBe…5.12%",
      "AnnaAnna…3.00%",
    ]);
  });

  it("says nobody has been read while nobody has", async () => {
    const within = await draw(<Treasure coin={UNREAD} />);
    await press(button(within, "Holders"));

    expect(wordsOf(within, "ol > li")).toStrictEqual([]);
    expect(wordsOf(within, "p")).toContain(
      "Nobody the reef has been able to read yet."
    );
  });

  it("says what each kind of holder swims as, and for how much", async () => {
    const within = await draw(<Treasure coin={UNREAD} />);
    const section = within.querySelector("[aria-labelledby=swimming]");

    expect(section === null ? [] : wordsOf(section, "li")).toStrictEqual([
      "A fish with gold about itany at all",
      "A parrotfish100,000 or more",
      "A manta1,000,000 or more",
      "A whale shark5,000,000 or more",
    ]);
    expect(section?.textContent).toContain("at 7, 30, 90 days held");
  });

  it("says what is sent back for a kept gift, and from where, on a reef that sends any", async () => {
    const from = FROM;
    keepWaiting();

    const within = await draw(
      <Treasure coin={{ ...READ, shell: { from, sol: 0.005 } }} />
    );

    const link = named(
      within,
      "The wallet shells are sent from on Solscan, in a new tab"
    );

    expect(wordsOf(within, "h3")).toContain("A shell for a kept gift");
    expect(wordsOf(within, "code")).toContain(from);
    expect(within.textContent).toContain("0.005 SOL is sent");
    expect(link.getAttribute("href")).toBe(
      `https://solscan.io/account/${from}`
    );
  });

  it("gives the treasury once, where shells are sent from it", async () => {
    keepWaiting();

    const within = await draw(
      <Treasure coin={{ ...READ, shell: { from: TREASURY, sol: 0.02 } }} />
    );

    const link = named(within, "The treasury on Solscan, in a new tab");

    expect(wordsOf(within, "h3")).not.toContain("The treasury");
    expect(wordsOf(within, "code")).toStrictEqual([MINT, TREASURY]);
    expect(part(within, "A shell for a kept gift").textContent).toContain(
      "from the treasury, a wallet that holds only what is to be given away"
    );
    expect(link.getAttribute("href")).toBe(
      `https://solscan.io/account/${TREASURY}`
    );
  });

  it("says nothing of shells on a reef that sends none, and does not ask what was sent", async () => {
    const within = await draw(<Treasure coin={READ} />);

    expect(wordsOf(within, "h3")).not.toContain("A shell for a kept gift");
    expect(wordsOf(within, "h3")).not.toContain("Shells sent");
    expect(asked.map(addressOf)).not.toContain("/api/shells");
  });

  it("says Kotako is told none of it, and that none of it is advice", async () => {
    const within = await draw(<Treasure coin={READ} />);

    expect(wordsOf(within, "p")).toContain(
      "Kotako is told none of this, and will never say what the coin is worth. Nothing here is advice to buy anything."
    );
  });
});

describe("the pearl hunt, on the page", () => {
  it("says who may look and what a pearl is, on a reef that hides them", async () => {
    const pearls = { aDay: 5, sol: 0.02 };
    const within = await draw(<Treasure coin={{ ...READ, pearls }} />);
    const said = part(within, "The pearl hunt").textContent;

    const one = await draw(
      <Treasure coin={{ ...READ, pearls: { ...pearls, aDay: 1 } }} />
    );

    const none = await draw(<Treasure coin={READ} />);

    expect(said).toContain("5 pearls are hidden");
    expect(said).toContain("0.02 SOL is sent");
    expect(said).toContain("holds 1,000 or more");
    expect(part(one, "The pearl hunt").textContent).toContain("A pearl is");
    expect(none.textContent).not.toContain("pearl");
  });
});

describe("the shells a reef has sent", () => {
  it("are asked for, and looked for until the server answers", async () => {
    keepWaiting();

    const within = await draw(
      <Treasure coin={{ ...READ, shell: { from: FROM, sol: 0.02 } }} />
    );

    const sent = part(within, "Shells sent");

    expect(asked.map(addressOf)).toContain("/api/shells");
    expect(wordsOf(sent, "p")).toStrictEqual(["Looking…"]);
    expect(wordsOf(sent, "li")).toStrictEqual([]);
  });

  it("are listed newest first, each by its day, the start of its name and how much it was", async () => {
    const sent = await openOn(SENT);

    expect(wordsOf(sent, "p")).toStrictEqual([
      "2 shells sent, 0.025 SOL in all.",
    ]);
    expect(wordsOf(sent, "li")).toStrictEqual([
      "9 Dec 20262suyp15T…0.02 SOL",
      "8 Dec 20265hQ1ZzY8…a pearl, 0.005 SOL",
    ]);
    expect(wordsOf(sent, "span")).toContain("2");
    expect(
      [...sent.querySelectorAll("time")].map((time) =>
        time.getAttribute("datetime")
      )
    ).toStrictEqual(["2026-12-09", "2026-12-08"]);
  });

  it("link each to where it can be seen on Solana, in a tab of its own", async () => {
    const sent = await openOn(SENT);
    const link = named(sent, "The shell 2suyp15T… on Solscan, in a new tab");

    expect(link.getAttribute("href")).toBe(
      "https://solscan.io/tx/2suyp15TUn7xbGfVjPmZ9VRvUeTo8FAK"
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("say so while none has been sent, with no number beside the heading", async () => {
    const sent = await openOn({ shells: [], sol: 0, total: 0 });

    expect(wordsOf(sent, "p")).toStrictEqual(["None has been sent yet."]);
    expect(wordsOf(sent, "span")).toStrictEqual([]);
  });

  it("say so when the reef cannot be asked", async () => {
    keepFailing();

    const within = await draw(
      <Treasure coin={{ ...READ, shell: { from: FROM, sol: 0.02 } }} />
    );

    await settle();

    expect(wordsOf(part(within, "Shells sent"), "p")).toStrictEqual([
      "The reef could not be asked what it has sent. Try again in a moment.",
    ]);
  });

  it("are counted in a line, which says when only the latest are listed", () => {
    expect(countShells({ ...SENT, shells: SENT.shells.slice(0, 1) })).toBe(
      "2 shells sent, 0.025 SOL in all. These are the latest 1."
    );
    expect(
      countShells({ shells: SENT.shells.slice(0, 1), sol: 0.02, total: 1 })
    ).toBe("1 shell sent, 0.02 SOL in all.");
  });

  it("are dated by the day it was in UTC", () => {
    expect(dayOf(NINTH)).toBe("9 Dec 2026");
    expect(dayOf(NINTH + DAY_MS - 1)).toBe("9 Dec 2026");
  });
});

describe("a share of the coin", () => {
  it("is written as so many percent, to two places", () => {
    expect(percentOf(0.05)).toBe("5.00%");
    expect(percentOf(0.00012)).toBe("0.01%");
  });
});

/** A reef where things can be planted, and nothing has been. */
const BARE: PlantsPage = {
  burned: 0,
  burns: [],
  left: { anemone: 160, arch: 40, clam: 80, coral: 319 },
  open: true,
  plants: [],
};

const PLANTED: PlantsPage = {
  ...BARE,
  burned: 10_000,
  burns: [
    {
      bed: 0,
      coins: 10_000,
      day: NINTH,
      id: 1,
      kind: "coral",
      signature: "4mQ9ZzY8mN3kLp2WvXc7RtB6dFgJ4sA9",
    },
  ],
  plants: [{ bed: 0, id: 1, kind: "coral" }],
};

/** Opens the page on a reef with these plants. */
const plantsOn = async (
  page: PlantsPage,
  onLook?: TreasureProps["onLook"]
): Promise<HTMLElement> => {
  keep(new Map([["/api/plants", page]]));
  const within = await draw(<Treasure coin={READ} onLook={onLook} />);
  await settle();

  return within;
};

describe("planting the reef", () => {
  it("says what there is to plant, what it takes and how many are left", async () => {
    const plants = part(await plantsOn(BARE), "Plant the reef");

    expect(wordsOf(plants, "li")).toStrictEqual([
      "A coral (room for 319 more)10,000",
      "A sea anemone (room for 160 more)50,000",
      "A giant clam (room for 80 more)250,000",
      "A rock arch (room for 40 more)1,000,000",
    ]);
    expect(plants.textContent).toContain("gone for good");
    expect(plants.textContent).toContain("Nothing is planted yet.");
  });

  it("lists every burn by its day, with the way to look it up", async () => {
    // Planting is off here, and what was planted is still told of.
    const within = await plantsOn({ ...PLANTED, open: false });
    const plants = part(within, "Plant the reef");
    const link = named(within, "The burn 4mQ9ZzY8… on Solscan, in a new tab");

    expect(wordsOf(plants, "p")).toStrictEqual([
      "1 thing planted, for 10,000 coins burned.",
    ]);
    expect(wordsOf(plants, "li")).toStrictEqual([
      `9 Dec 20264mQ9ZzY8…10,000${namePlant({ bed: 0, kind: "coral" })}`,
    ]);
    expect(link.getAttribute("href")).toBe(
      "https://solscan.io/tx/4mQ9ZzY8mN3kLp2WvXc7RtB6dFgJ4sA9"
    );
  });

  it("has the way to go and look at each, from beside the reef", async () => {
    const gone: PlantOnReef[] = [];

    const within = await plantsOn(PLANTED, (plant) => {
      gone.push(plant);
    });

    const what = namePlant({ bed: 0, kind: "coral" });
    await press(named(within, `Go and look at ${what}`));

    expect(gone).toMatchObject([{ bed: 0, id: 1, kind: "coral" }]);
  });

  it("is not there where nothing can be planted and nothing has been", async () => {
    const within = await plantsOn({ ...BARE, open: false });

    expect(within.textContent).not.toContain("Plant the reef");
  });

  it("says so when there are more burns than are listed", () => {
    expect(
      countBurns({
        ...PLANTED,
        burned: 60_000,
        plants: [...PLANTED.plants, { bed: 1, id: 2, kind: "anemone" }],
      })
    ).toBe(
      "2 things planted, for 60,000 coins burned. These are the latest 1."
    );
  });
});
