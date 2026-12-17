import type { Json, JsonObject } from "../../server/json.ts";
import { isList, isNumber, isText, readRecord } from "../../server/json.ts";
import { FISH_MESSAGE, LOW, YOU_MESSAGE, isGesture } from "../../world/fish.ts";
import type { Gesture, Rise, VisitorFish } from "../../world/fish.ts";
import type { HolderLook, WalletMessage } from "../../world/holder.ts";
import { WALLET_MESSAGE, isHolderKind } from "../../world/holder.ts";
import type { Point } from "../../world/map.ts";
import { isPlaceId } from "../../world/map.ts";
import { PEARL_MESSAGE, isHeat, isStanding } from "../../world/pearl.ts";
import type { Going, PearlMessage } from "../../world/pearl.ts";
import { PLANT_MESSAGE, isPlantKind } from "../../world/plants.ts";
import type { PlantMessage } from "../../world/plants.ts";

/**
 * What the server says of the fish visitors swim as, read with care: it is
 * the server's, but it comes over the wire like anything else, so each is
 * made afresh from the fields it should have, and anything amiss is passed
 * over.
 */

/** This viewer's fish, as far as the server has said. */
export interface You {
  /** Which fish is theirs, or null while they are not one. */
  id: string | null;
  /** Why what they last asked of it could not be done, if it could not. */
  why: string | null;
  /** How many more bits of sea glass they may leave today. */
  glass: number | null;
}

/** A number that can be drawn with. */
const isFinite = (value: Json | undefined): value is number =>
  isNumber(value) && Number.isFinite(value);

const readPoint = (value: Json | undefined): Point | null => {
  const fields = readRecord(value ?? null);

  return fields && isFinite(fields.x) && isFinite(fields.y)
    ? { x: fields.x, y: fields.y }
    : null;
};

const readGesture = (
  value: Json | undefined
): { kind: Gesture; at: number } | null => {
  const fields = readRecord(value ?? null);

  return fields &&
    isText(fields.kind) &&
    isGesture(fields.kind) &&
    isFinite(fields.at)
    ? { at: fields.at, kind: fields.kind }
    : null;
};

/** What a holder's fish looks like, or null for anyone else's. */
const readLook = (value: Json | undefined): HolderLook | null => {
  const fields = readRecord(value ?? null);

  return fields &&
    isText(fields.kind) &&
    isHolderKind(fields.kind) &&
    isFinite(fields.age)
    ? { age: fields.age, kind: fields.kind }
    : null;
};

/** How a fish is rising, which is not at all where nothing is said of it. */
const readRise = (value: Json | undefined): Rise => {
  const fields = readRecord(value ?? null);

  return fields &&
    isFinite(fields.at) &&
    isFinite(fields.from) &&
    isFinite(fields.to)
    ? { at: fields.at, from: fields.from, to: fields.to }
    : LOW;
};

const readFish = (value: Json): VisitorFish | null => {
  const fields = readRecord(value);
  const from = readPoint(fields?.from);
  const to = readPoint(fields?.to);

  if (
    !fields ||
    from === null ||
    to === null ||
    !isText(fields.id) ||
    !isFinite(fields.hue) ||
    !isFinite(fields.pattern) ||
    !isFinite(fields.setOff)
  ) {
    return null;
  }

  return {
    follows: fields.follows === true,
    from,
    gesture: readGesture(fields.gesture),
    holder: readLook(fields.holder),
    hue: fields.hue,
    id: fields.id,
    pattern: fields.pattern,
    rise: readRise(fields.rise),
    setOff: fields.setOff,
    to,
  };
};

/** How this viewer's asking about a wallet stands, as the server said. */
export type WalletWord = Omit<WalletMessage, "type">;

/** How this viewer's hunt for a pearl is going, as the server said. */
export type PearlWord = Omit<PearlMessage, "type">;

/** How this viewer's planting stands, as the server said. */
export type PlantWord = Omit<PlantMessage, "type">;

/** What the server said: the fish, this viewer's own, their wallet, their hunt, their planting, or none of them. */
export type Heard =
  | { type: "fish"; fish: VisitorFish[] }
  | { type: "you"; you: You }
  | { type: "wallet"; word: WalletWord }
  | { type: "pearl"; word: PearlWord }
  | { type: "plant"; word: PlantWord }
  | null;

const readYou = (fields: JsonObject): { type: "you"; you: You } | null => {
  const { glass, id, why } = fields;

  const fit =
    (id === null || isText(id)) &&
    (why === null || isText(why)) &&
    (glass === null || isFinite(glass));

  return fit ? { type: "you", you: { glass, id, why } } : null;
};

const textOr = (value: Json | undefined): string | null =>
  isText(value) ? value : null;

const readWallet = (fields: JsonObject): Heard => {
  const held = readRecord(fields.holder ?? null);
  const look = readLook(fields.holder);

  return {
    type: "wallet",
    word: {
      holder:
        held && look && isFinite(held.days) && isFinite(held.coins)
          ? { ...look, coins: held.coins, days: held.days }
          : null,
      once: textOr(fields.once),
      pass: textOr(fields.pass),
      why: textOr(fields.why),
    },
  };
};

const readGoing = (value: Json | undefined): Going =>
  value === "warmer" || value === "colder" ? value : null;

const readPearl = ({ at, found, going, heat, standing }: JsonObject): Heard =>
  isText(standing) && isStanding(standing)
    ? {
        type: "pearl",
        word: {
          at: readPoint(at),
          found: isFinite(found) ? found : null,
          going: readGoing(going),
          heat: isText(heat) && isHeat(heat) ? heat : null,
          standing,
        },
      }
    : null;

const readPlanted = (value: Json | undefined): PlantWord["planted"] => {
  const fields = readRecord(value ?? null);

  return fields &&
    isText(fields.kind) &&
    isPlantKind(fields.kind) &&
    isText(fields.place) &&
    isPlaceId(fields.place)
    ? { kind: fields.kind, place: fields.place }
    : null;
};

const readPlant = ({ planted, sign, why }: JsonObject): Heard => {
  const burn = readRecord(sign ?? null);

  return {
    type: "plant",
    word: {
      planted: readPlanted(planted),
      sign:
        burn && isText(burn.wallet) && isText(burn.wire)
          ? { wallet: burn.wallet, wire: burn.wire }
          : null,
      why: textOr(why),
    },
  };
};

/** Reads what the server sent about the fish. */
export const readHeard = (text: string): Heard => {
  const fields = readRecord(text);

  if (fields?.type === FISH_MESSAGE && isList(fields.fish)) {
    return {
      fish: fields.fish.flatMap((one) => readFish(one) ?? []),
      type: "fish",
    };
  }

  if (fields?.type === WALLET_MESSAGE) {
    return readWallet(fields);
  }

  if (fields?.type === PEARL_MESSAGE) {
    return readPearl(fields);
  }

  if (fields?.type === PLANT_MESSAGE) {
    return readPlant(fields);
  }

  return fields?.type === YOU_MESSAGE ? readYou(fields) : null;
};
