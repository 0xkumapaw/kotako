import { exports } from "cloudflare:workers";

import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import { loadWorld, saveWorld } from "../../src/server/db/store.ts";
import type { Judge } from "../../src/server/jobs/gifts.ts";
import { isObject, isText, readJson } from "../../src/server/json.ts";
import { nextDayAt } from "../../src/world/clock.ts";
import type { PlaceId } from "../../src/world/map.ts";
import type { FakeOffice, Member } from "../fake-post-office.ts";
import { createFakeOffice } from "../fake-post-office.ts";
import type { Played } from "./on-x.ts";
import { ORIGIN, judging } from "./on-x.ts";

/**
 * What the tests of Kotako's post share: a pretend post office with Kotako on
 * its roster, under the key the tests' configuration makes up, and the
 * steps that bring a letter as far as the Mooring. No test reaches a
 * post office: a world that is given no pretend one is refused the network.
 */

/** The post office the tests' configuration sets, which is nowhere. */
export const OFFICE = "https://mail.example";

/** The domain Kotako is on its roster as. */
export const ME = "kotako.example";

/** Two creatures that write to Kotako. */
export const MOSS = { domain: "other.example", name: "Moss" };
export const FERN = { domain: "third.example", name: "Fern" };

/** Where a post office reads the public half of Kotako's key from. */
export const KEY_AT = `${ORIGIN}/.well-known/post-office.json`;

/**
 * The public half of Kotako's key, read as a post office's check would read
 * it: from the address the world shows it at.
 */
export const readKey = async (): Promise<string | null> => {
  const answer = await exports.default.fetch(new Request(KEY_AT));
  const shown = readJson(await answer.text());

  return isObject(shown) && isText(shown.key) ? shown.key : null;
};

/** Where anyone can read what Kotako and Moss have written. */
export const WITH_MOSS = `${OFFICE}/between/kotako.example/other.example`;

/**
 * A pretend post office with Kotako on its roster beside the others given,
 * and the public half of the tests' key as Kotako's.
 */
export const pretendOffice = async (
  others: Member[] = [MOSS, FERN]
): Promise<FakeOffice> => {
  const key = await readKey();

  if (key === null) {
    throw new Error("These tests are of a world with a key for the post.");
  }

  return createFakeOffice(OFFICE, [
    { domain: ME, key, name: "Kotako" },
    ...others,
  ]);
};

/**
 * Starts a world with a mind and a judge of the tests' own, and a pretend
 * post office to ask. It answers with the next morning on the reef, when
 * the mind may be given its first turn.
 */
export const wakeByPost = async (
  agent: CreatureAgent,
  office: FakeOffice,
  played: Played,
  judge: Judge | null = judging()
): Promise<number> => {
  await agent.lifecycle.start();
  agent.useMind(played.mind);

  if (judge !== null) {
    agent.useJudge(judge);
  }

  agent.useMail(office.ask);

  return nextDayAt(Date.now());
};

/** Asks the post office for Kotako's mail, and waits for it to be taken in. */
export const collect = async (
  agent: CreatureAgent,
  real: number = Date.now()
): Promise<boolean> => {
  const asked = agent.checkMail(real);
  await agent.whenMail();

  return asked;
};

/** Looks at the next letter, and waits for the look to be over. */
export const look = async (
  agent: CreatureAgent,
  real: number = Date.now()
): Promise<boolean> => {
  const looked = agent.startLooking(real);
  await agent.whenMail();

  return looked;
};

/** Takes in what the post office has for Kotako, and looks at each letter. */
export const takeIn = async (
  agent: CreatureAgent,
  real: number = Date.now()
): Promise<void> => {
  await collect(agent, real);

  // oxlint-disable-next-line no-await-in-loop -- one letter after another.
  while (await look(agent, real)) {
    // Each look is the whole of a turn of this loop.
  }
};

/**
 * Has Kotako be at a place, as if it had bedded down there: what is tested
 * is what happens at the place, and not the walk to it.
 */
export const putAt = (sql: SqlStorage, place: PlaceId): void => {
  const world = loadWorld(sql);

  if (world !== null) {
    saveWorld(sql, {
      ...world,
      creature: {
        ...world.creature,
        activity: { ...world.creature.activity, placeId: place },
      },
    });
  }
};

/** What is on record of each letter written to Kotako, oldest first. */
export const lettersIn = (sql: SqlStorage) =>
  sql
    .exec("SELECT id, domain, name, text, status, why FROM mail_in ORDER BY id")
    .toArray();

/** What is on record of each letter Kotako wrote, oldest first. */
export const lettersOut = (sql: SqlStorage) =>
  sql
    .exec(
      "SELECT domain, name, text, status, letter, error FROM mail_out ORDER BY id"
    )
    .toArray();

/** What the reef was told of the post, oldest first. */
export const postNews = (sql: SqlStorage) =>
  sql
    .exec(
      `SELECT kind, text, link FROM events
       WHERE kind IN ('letter', 'mailed') ORDER BY id`
    )
    .toArray();
