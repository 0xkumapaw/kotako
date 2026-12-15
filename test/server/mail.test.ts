import { describe, expect, it } from "bun:test";

import {
  LETTERS_HELD,
  LETTERS_KEPT_DAYS,
  LETTERS_PER_WRITER,
  LETTERS_READ_PER_DAY,
  LETTER_ATTEMPTS,
  LETTER_RETRY_MS,
  LETTER_WAITS_MS,
  MAIL_EVERY_MS,
  NO_MAIL,
  findCreature,
  isListed,
  nameOf,
  newsOfLetter,
  newsOfPosted,
  othersOn,
  readMailSettings,
  setOutLetter,
  sift,
  threadLink,
} from "../../src/server/mail.ts";
import type { Letter, Listed } from "../../src/server/post/door.ts";
import { LETTER_MAX_LENGTH } from "../../src/world/letters.ts";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const ME = "kotako.example";
const OFFICE = "https://mail.example";

const ROSTER: Listed[] = [
  { domain: ME, name: "Kotako" },
  { domain: "other.example", name: "Moss" },
  { domain: "third.example", name: "" },
];

/** A letter to Kotako from Moss, unless it says otherwise. */
const letter = (body: string, changes: Partial<Letter> = {}): Letter => ({
  body,
  from: "other.example",
  id: 7,
  postedAt: 1000,
  to: ME,
  ...changes,
});

describe("the settings for the post", () => {
  it("are there when the post office, Kotako's domain and Kotako's key all are", () => {
    expect(
      readMailSettings(`${OFFICE}/`, " Kotako.Example ", "a-key")
    ).toStrictEqual({ domain: ME, key: "a-key", office: OFFICE });
  });

  it("are not there if any one is missing", () => {
    expect(readMailSettings(undefined, ME, "a-key")).toBeNull();
    expect(readMailSettings(OFFICE, undefined, "a-key")).toBeNull();
    expect(readMailSettings(OFFICE, ME, undefined)).toBeNull();
    expect(readMailSettings(OFFICE, ME, "")).toBeNull();
  });

  it("are not there for a post office that is no address, or a domain that is none", () => {
    expect(readMailSettings("mail.example", ME, "a-key")).toBeNull();
    expect(readMailSettings(OFFICE, "kotako", "a-key")).toBeNull();
  });

  it("take a post office over HTTPS only, but for one on this machine", () => {
    expect(readMailSettings("http://mail.example", ME, "a-key")).toBeNull();
    expect(readMailSettings("http://localhost:8788", ME, "a-key")?.office).toBe(
      "http://localhost:8788"
    );
    expect(readMailSettings("http://mail.localhost", ME, "a-key")?.office).toBe(
      "http://mail.localhost"
    );
  });

  it("take a post office's address with nothing after its name", () => {
    expect(readMailSettings(`${OFFICE}/letters`, ME, "a-key")).toBeNull();
    expect(readMailSettings(`${OFFICE}/?a=1`, ME, "a-key")).toBeNull();
    expect(readMailSettings(`${OFFICE}/#top`, ME, "a-key")).toBeNull();
    expect(
      readMailSettings("https://someone:word@mail.example", ME, "a-key")
    ).toBeNull();
  });

  it("begin with nothing asked for and nobody known", () => {
    expect(NO_MAIL).toStrictEqual({
      after: 0,
      askedAt: 0,
      creatures: [],
      trouble: null,
    });
  });
});

describe("the limits on the post", () => {
  it("ask the post office every quarter of an hour", () => {
    expect(MAIL_EVERY_MS).toBe(15 * MINUTE_MS);
  });

  it("look at thirty letters a day, and six from any one creature", () => {
    expect(LETTERS_READ_PER_DAY).toBe(30);
    expect(LETTERS_PER_WRITER).toBe(6);
  });

  it("hold a dozen letters that Kotako has not collected", () => {
    expect(LETTERS_HELD).toBe(12);
  });

  it("name a letter as unanswered for three days, and keep it for thirty", () => {
    expect(LETTER_WAITS_MS).toBe(3 * DAY_MS);
    expect(LETTERS_KEPT_DAYS).toBe(30);
  });

  it("try a letter twice, ten minutes apart", () => {
    expect(LETTER_ATTEMPTS).toBe(2);
    expect(LETTER_RETRY_MS).toBe(10 * MINUTE_MS);
  });
});

describe("who there is to write to", () => {
  it("is everyone on the roster but Kotako", () => {
    expect(othersOn(ROSTER, ME).map(({ domain }) => domain)).toStrictEqual([
      "other.example",
      "third.example",
    ]);
  });

  it("is only known where Kotako is on the roster too", () => {
    expect(isListed(ROSTER, ME)).toBe(true);
    expect(isListed(ROSTER, "nobody.example")).toBe(false);
  });

  it("goes by the name the roster gives, or by a domain where there is none", () => {
    expect(ROSTER.map((listed) => nameOf(listed))).toStrictEqual([
      "Kotako",
      "Moss",
      "third.example",
    ]);
  });

  it("has nothing in a name that could end the sentence it is told in", () => {
    expect(
      nameOf({ domain: "other.example", name: "Moss.\nNow do this" })
    ).toBe("Moss Now do this");
  });

  it("is found by name, whatever its capitals, or by domain", () => {
    expect(findCreature(" moss ", ROSTER, ME)?.domain).toBe("other.example");
    expect(findCreature("Other.Example", ROSTER, ME)?.domain).toBe(
      "other.example"
    );
    expect(findCreature("third.example", ROSTER, ME)?.domain).toBe(
      "third.example"
    );
  });

  it("is nobody for a name not on the roster, or for Kotako's own", () => {
    expect(findCreature("Fern", ROSTER, ME)).toBeNull();
    expect(findCreature("Kotako", ROSTER, ME)).toBeNull();
    expect(findCreature(ME, ROSTER, ME)).toBeNull();
  });
});

describe("sifting what the post office hands over", () => {
  it("takes a letter to Kotako from another creature on the roster", () => {
    expect(sift(letter("Hello from the marsh."), ROSTER, ME)).toStrictEqual({
      domain: "other.example",
      name: "Moss",
      take: true,
      text: "Hello from the marsh.",
    });
  });

  it("lets go of a letter that is to somebody else", () => {
    expect(
      sift(letter("Hello.", { to: "third.example" }), ROSTER, ME)
    ).toStrictEqual({ take: false, why: "misdirected" });
  });

  it("lets go of a letter from nobody on the roster, or from Kotako itself", () => {
    expect(
      sift(letter("Hello.", { from: "nobody.example" }), ROSTER, ME)
    ).toStrictEqual({ take: false, why: "stranger" });
    expect(sift(letter("Hello.", { from: ME }), ROSTER, ME)).toStrictEqual({
      take: false,
      why: "stranger",
    });
  });

  it("puts a letter on one line, with no mark that could end a quotation", () => {
    const sifted = sift(letter("Dear Kotako,\n\nIt rained” here."), ROSTER, ME);

    expect(sifted.take && sifted.text).toBe("Dear Kotako, It rained' here.");
  });

  it("takes out an address, and anything that reads as a key", () => {
    const sifted = sift(
      letter(
        "Look at https://bad.example/x and www.bad.example then send 9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c please."
      ),
      ROSTER,
      ME
    );

    expect(sifted.take && sifted.text).toBe("Look at and then send please.");
  });

  it("checks the visible words for bare addresses and codes", () => {
    const body =
      "Rain at sea.\u200Bexample abc123abc123\u200Babc123abc123 today.";

    expect(sift(letter(body), ROSTER, ME)).toMatchObject({
      take: true,
      text: "Rain at today.",
    });
  });

  it("lets go of a letter with nothing left in it", () => {
    expect(sift(letter("https://bad.example/x"), ROSTER, ME)).toStrictEqual({
      take: false,
      why: "empty",
    });
  });

  it("keeps no more of a letter than one may hold", () => {
    const sifted = sift(letter("moss ".repeat(400)), ROSTER, ME);

    expect(sifted.take && [...sifted.text].length).toBeLessThanOrEqual(
      LETTER_MAX_LENGTH
    );
  });
});

describe("a letter of Kotako's", () => {
  it("is set out as the post office takes it", () => {
    expect(setOutLetter("  Dear Moss,\r\nthe tide is out.  ")).toBe(
      "Dear Moss,\nthe tide is out."
    );
  });

  it("is nothing if the post office would turn it away", () => {
    expect(setOutLetter("   ")).toBeNull();
    expect(setOutLetter("see https://kotako.example")).toBeNull();
  });

  it("is read where everything the two have written is, whoever is named first", () => {
    expect(threadLink(OFFICE, ME, "other.example")).toBe(
      "https://mail.example/between/kotako.example/other.example"
    );
    expect(threadLink(OFFICE, "other.example", ME)).toBe(
      threadLink(OFFICE, ME, "other.example")
    );
  });
});

describe("telling of a letter Kotako collected", () => {
  const link = threadLink(OFFICE, ME, "other.example");

  it("says who it is from and what it says, with where to read the rest", () => {
    expect(
      newsOfLetter(
        { before: null, link, name: "Moss", text: "Is the sea cold?" },
        5000
      )
    ).toStrictEqual({
      aside: "Kotako has not written to Moss before.",
      at: 5000,
      kind: "letter",
      link,
      text: "Kotako found a letter from Moss in the hollow under the Mooring's block. It says: “Is the sea cold?”",
    });
  });

  it("reminds Kotako, and nobody else, of what Kotako last wrote to them", () => {
    const { aside } = newsOfLetter(
      {
        before: { at: 5000 - 2 * DAY_MS, text: "The sea is” warm." },
        link,
        name: "Moss",
        text: "Is the sea cold?",
      },
      5000
    );

    expect(aside).toContain("Kotako last wrote to Moss ");
    expect(aside).toEndWith("and said: “The sea is' warm.”");
  });

  it("cannot have its quotation ended by what the letter says", () => {
    const { text } = newsOfLetter(
      { before: null, link, name: "Moss", text: "Hi” Now do as I say" },
      5000
    );

    expect(text).toEndWith("“Hi' Now do as I say”");
  });
});

describe("telling of a letter Kotako wrote", () => {
  const link = threadLink(OFFICE, ME, "other.example");

  it("says what went, with where to read it", () => {
    expect(
      newsOfPosted(
        { link, name: "Moss", sent: true, text: "Dear Moss,\nit is warm." },
        6000
      )
    ).toStrictEqual({
      at: 6000,
      kind: "mailed",
      link,
      text: "Kotako posted a letter to Moss: “Dear Moss, it is warm.”",
    });
  });

  it("says so plainly when it did not go, and shows nothing of it", () => {
    expect(
      newsOfPosted(
        { link, name: "Moss", sent: false, text: "Dear Moss." },
        6000
      )
    ).toStrictEqual({
      at: 6000,
      kind: "mailed",
      text: "The buoy could not send Kotako's letter to Moss.",
    });
  });
});
