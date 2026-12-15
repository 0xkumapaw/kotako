import type { AnimalKind } from "./animals.ts";
import { animalsAt, isAsleep } from "./animals.ts";
import type { DayPhase } from "./clock.ts";
import { SECOND, dayPhase } from "./clock.ts";
import { areLampsComingOn, isDark } from "./daylight.ts";
import type { LandmarkId } from "./landmarks.ts";
import { LANDMARKS, isUncovered, landmarksNear } from "./landmarks.ts";
import type { PlaceId } from "./map.ts";
import { isPlaceId } from "./map.ts";
import type { MoonPhase } from "./moon.ts";
import { moonAt } from "./moon.ts";
import { createRandom, hash32 } from "./random.ts";
import type { Tide, TideState } from "./tide.ts";
import { tideAt } from "./tide.ts";
import type { Weather } from "./weather.ts";
import { WEATHER_SLOT_MS, weatherAt } from "./weather.ts";
import type { Anemones, Fry, Grass, Spat } from "./year.ts";
import { yearAt } from "./year.ts";

/**
 * What there is to see from where Kotako is. The mind is told where it is
 * and what can be done there, and nothing of what the place looks like.
 * Having a look round tells it: the things that stand there, how the light
 * is, what the sea has left and what the animals are up to. Where the tide
 * shows it tells how the tide is, and after dark how the moon is. Where
 * something keeps the year, it tells how that is at this time of it.
 *
 * All of it is worked out from the place, the time and the world's seed, so
 * it is true of the reef as anyone watching sees it. These are plain
 * statements of what is there. What Kotako makes of them is Kotako's own.
 */

/**
 * The keys stay the same when the words change. A new key is something
 * new for Kotako to notice. Keep the order a look takes them in.
 */
type Surroundings = Readonly<Record<string, string>>;

/**
 * What stands at each place, as the scene draws it. Each is said as it
 * would follow "There is" or "There are": one thing begins with "a", "an"
 * or "the", and anything else is taken to be more than one. A change to
 * what is drawn there belongs here too.
 */
const STANDING: Readonly<Record<PlaceId, Surroundings>> = {
  clams: {
    sand: "a patch of pale sand with clams dug in all over it, showing only their lips",
    mussels: "mussels in bunches on the stones round the edge",
    rock: "a flat rock in the middle, good for cracking a shell on",
    shells: "a heap of empty shells beside the flat rock",
    grass: "sea grass along the far edge of the sand",
    cairn: "a pile of stones where the tracks meet",
    anemones: "a shelf of anemones a way off to the south",
  },
  den: {
    mouth: "the mouth of the den, a crevice under a shelf of coral",
    bed: "a bed of soft weed at the back of the crevice",
    curtain:
      "a curtain of weed hanging across the mouth, tied back at the sides",
    chest: "an old sea chest from the Wreck, for things made at the workbench",
    rug: "a rug of woven weed on the sand in front of the bed",
    doorstep:
      "a doorstep of stacked shells in front of it, where what visitors send down comes to rest",
    ledge:
      "a ledge inside, with a few good shells and a blue bottle top kept on it",
    worm: "a fan worm on the shelf, which shuts when anything goes by",
    whips: "sea whips standing in a ring round the den",
    coral: "a round boulder of brain coral beside the track to the Clam Garden",
  },
  dropoff: {
    lip: "the lip of the reef, and past it nothing but blue going down",
    ledge: "a ledge just under the lip, with an overhang above it",
    weed: "a long ribbon of weed growing from the lip and streaming out in the current",
    fan: "a great red sea fan off to the east",
    reef: "the whole reef laid out behind, as far as the light goes",
  },
  mooring: {
    block: "a block of concrete on the sand, grown over with weed, which hums",
    chain:
      "a chain going up from the block, out of sight, to the buoy at the top",
    hollow: "a hollow under one corner of the block, big enough to sit in",
    panel:
      "a small instrument panel bolted to the side of the block, with a light that blinks",
    cable: "a cable running from the panel up the chain",
    weights: "old mooring weights lying about in the sand",
  },
  pass: {
    gap: "a gap in the reef, with a wall of coral on either side and white sand between",
    ledge:
      "a worn ledge on the near wall, where the turtle rests on its way through",
    arch: "a stone arch off to one side",
    whips: "sea whips along the top of both walls, all bent the same way",
    cairn: "a pile of stones where the two tracks meet",
    water: "open water beyond the gap, going dark blue",
  },
  seep: {
    hollow:
      "a hollow of pale sand where warm water comes up and makes the grains dance",
    stones: "a ring of smooth stones round the hollow",
    slab: "a flat slab beside it, good for lying along",
    cairn: "a pile of stones where the tracks meet",
    bubbles: "threads of bubbles rising over to the east",
    anemones: "a shelf of anemones over to the west",
  },
  shallows: {
    sand: "a floor of pale sand with ripples of light moving over it",
    table: "a table coral with shade under it",
    anchor: "an old anchor lying in the sand at the west end",
    branch: "a sunken branch lying on the sand",
    heads: "coral heads at either end",
    surface: "the top of the water, close overhead",
  },
  wreck: {
    boat: "a small wooden boat lying on its side in the sand, open along the deck",
    hold: "the hold, with a plank across two ribs for a workbench and odds and ends on every ledge",
    heap: "a heap of rope, bottles and sea glass at the stern",
    net: "a length of net hanging from the rail, with things caught in it",
    cairn: "a pile of stones where the tracks meet",
  },
};

/** What stands at each landmark, and what can be seen from it. */
const STANDING_OUT: Readonly<Record<LandmarkId, Surroundings>> = {
  anchor: {
    anchor:
      "an old anchor lying on its side in the sand, grown over with weed and barnacles",
    head: "a coral head where the sand runs out",
    table: "the table coral, back along the sand",
    chain: "a few links of chain, going down into the sand",
  },
  anemones: {
    anemones:
      "anemones all over a shelf of rock, leaning the same way with the water",
    fish: "small striped fish keeping in among them",
    ring: "a bare ring of rock round the biggest one",
    shells: "a few empty shells lying at the foot of the shelf",
    claw: "a crab's claw sticking out of one of them",
    garden: "the pale sand of the Clam Garden, back the way you came",
  },
  arch: {
    arch: "an arch of rock, with open water on both sides of it",
    pass: "the gap of the Pass below, and the white sand in it",
    corals: "soft corals hanging from the underside of the arch",
    cairn: "a pile of stones back where the tracks meet",
  },
  coral: {
    coral: "a round boulder of brain coral, with grooves wandering all over it",
    track: "the track to the Clam Garden going by on the far side of it",
    whips: "the sea whips of the Den, back the way you came",
  },
  fan: {
    fan: "a great red sea fan, standing out flat from the lip of the drop",
    weed: "the long ribbon of weed, a little way along the lip",
    overhang: "the overhang of the ledge, back along the edge",
    blue: "the blue to the north, going down out of sight",
  },
  pools: {
    rock: "the top of the reef, dark and wet, with the sea left behind in the hollows of it",
    starfish: "a starfish in one of the pools",
    weed: "a strand of weed lying flat on the rock where the water left it",
    limpets: "limpets stuck fast to the rock",
    air: "the bright air over all of it, and no water to hold you up",
    shallows: "the Shallows, back down over the edge",
  },
  vents: {
    cracks: "cracks in the sand with threads of bubbles coming up out of them",
    crust: "a crust of yellow on the stones round the cracks",
    bubbles: "the bubbles going up in wobbling lines, all the way to the top",
    seep: "the hollow of the Warm Seep, back the way you came",
  },
};

/** Permanent things alone, independent of the sea, the hour and the year. */
export const standingAt = (where: PlaceId | LandmarkId): Surroundings =>
  isPlaceId(where) ? STANDING[where] : STANDING_OUT[where];

/** How many of the things that stand at a place a wander round it takes in. */
const SEEN_ON_A_WANDER = 3;

/**
 * How the light is at each time of day, as it comes down through the water.
 * The reef's evening is a long one, so the last two are not told by the
 * clock's own dusk and night: the small lights and the dark are told when
 * the picture has them (`lightSeen`).
 */
const LIGHT: Readonly<Record<DayPhase, string>> = {
  afternoon: "The afternoon light comes down warm and slanting.",
  dawn: "The sun is only just up, and the light in the water is thin.",
  dusk: "The sun is low, and the light comes in long from one side.",
  midday: "The sun is high, and the light comes straight down.",
  morning: "The morning light is clear, and the water is bright.",
  night: "It is dark, and the small lights of the reef are lit.",
};

/**
 * How it is as the small lights come on, with the sun still up: the things
 * on the reef that glow of themselves begin to show as the water dims.
 */
const LAMPS_COMING_ON =
  "The sun is low, the water is going blue and the small lights of the reef are coming on.";

/**
 * How the light is at a moment. It is dark when the sun is down, and the
 * small lights come on a while before that, at the hours the scene draws
 * them.
 */
const lightSeen = (at: number): string => {
  if (isDark(at)) {
    return LIGHT.night;
  }

  return areLampsComingOn(at) ? LAMPS_COMING_ON : LIGHT[dayPhase(at)];
};

/** The moon as it looks through its month, on a night it can be seen. */
const MOON: Readonly<Record<MoonPhase, string>> = {
  "first quarter": "Half of the moon is lit, and it is growing.",
  full: "The moon is full, and its light comes right down to the sand.",
  "last quarter": "Half of the moon is lit, and it is shrinking.",
  new: "There is no moon, and the water overhead is black.",
  "waning crescent": "The moon is down to a thin crescent.",
  "waning gibbous": "The moon is a little past full.",
  "waxing crescent": "The moon is a thin crescent, and growing.",
  "waxing gibbous": "The moon is nearly full.",
};

/** How the sea looks at each part of a tide, from under it. */
const TIDE: Readonly<Record<TideState, string>> = {
  falling: "The tide is going out.",
  high: "The tide is high, and there is a good deal of water overhead.",
  low: "The tide is out, and the top of the water is close overhead.",
  rising: "The tide is coming in.",
};

/** The same at the biggest tides, where they are any different to see. */
const SPRING_TIDE: Readonly<Partial<Record<TideState, string>>> = {
  high: "The tide is very high, with more water overhead than most days.",
  low: "The tide is a long way out, and the top of the water is closer than most days.",
};

/**
 * The places and the landmarks where the tide shows: the reef top, where
 * the water thins, and the gap it runs in and out through.
 */
const BY_THE_SEA: ReadonlySet<PlaceId> = new Set(["shallows", "pass"]);

const OUT_BY_THE_SEA: ReadonlySet<LandmarkId> = new Set([
  "arch",
  "anchor",
  "pools",
]);

/** What each state of the sea does to what can be seen. */
const AIR: Readonly<Record<Weather, string | null>> = {
  calm: null,
  murky: "The water is cloudy with silt, and nothing far off can be made out.",
  surge:
    "A surge is running, and everything that can bend is swinging to and fro with it.",
  warm: "The water is warm and very still.",
};

/** Where each kind of animal is to be seen while it is up and about. */
const ABOUT: Readonly<Record<AnimalKind, string>> = {
  crabs: "The hermit crabs are picking about among the shells.",
  eels: "The garden eels are standing up out of the sand, swaying.",
  fish: "The silver fish are schooling near by.",
  shrimp: "The cleaner shrimp are out on the stones, waving their feelers.",
};

/** Keeps the choice of what a wander takes in apart from everything else that is hashed. */
const WANDER_SALT = 4421;

/** `count` of some things, chosen by a seed, in the order they were given. */
const some = <Thing>(
  things: readonly Thing[],
  count: number,
  seed: number
): Thing[] => {
  const random = createRandom(seed);
  const left = things.map((_thing, index) => index);
  const chosen: number[] = [];

  while (chosen.length < count && left.length > 0) {
    const [index] = left.splice(Math.floor(random() * left.length), 1);

    if (index !== undefined) {
      chosen.push(index);
    }
  }

  return things.filter((_thing, index) => chosen.includes(index));
};

/** A thing with a comma or a colon of its own in the naming of it. */
const HAS_PARTS = /[,:]/u;

/**
 * A few things as one list in words: "a, b and c". Where any of them has a
 * comma of its own they are set apart with semicolons, so that the list
 * cannot be read as a longer one.
 */
export const listed = (things: readonly string[]): string => {
  const last = things.at(-1) ?? "";

  if (things.length < 2) {
    return last;
  }

  const rest = things.slice(0, -1);

  return things.some((thing) => HAS_PARTS.test(thing))
    ? `${rest.join("; ")}; and ${last}`
    : `${rest.join(", ")} and ${last}`;
};

/** What the sea has left behind, if the last change was out of a surge. */
const leftBehind = (at: number, seed: number): string | null => {
  const wasSurging = weatherAt(at - WEATHER_SLOT_MS, seed) === "surge";

  return wasSurging && weatherAt(at, seed) !== "surge"
    ? "The surge has left sand and scraps of weed lying over everything."
    : null;
};

/**
 * What the animals that live beside a place are doing at a moment. The ones
 * that sleep have settled from the hour the scene settles them.
 */
const animalsSeen = (place: PlaceId, at: number): string | null => {
  const animals = animalsAt(place);

  if (animals === null) {
    return null;
  }

  return isAsleep(animals, at)
    ? `The ${animals} have settled for the night.`
    : ABOUT[animals];
};

/**
 * The light and the sea as they are at a moment, and what they have left.
 * On a night with no surge the top of the water is smooth enough to show
 * the stars through it, and the moon as it is.
 */
export const skySeen = (at: number, seed: number): string[] => {
  const weather = weatherAt(at, seed);
  const clear = weather !== "surge";
  const light = lightSeen(at);

  return [
    isDark(at) && clear
      ? `${light} The stars show through the top of the water. ${MOON[moonAt(at).phase]}`
      : light,
    AIR[weather],
    leftBehind(at, seed),
  ].flatMap((line) => line ?? []);
};

/** Where a look is had from: a place, or a landmark off the track from it. */
export interface Outlook {
  placeId: PlaceId;
  landmark?: LandmarkId;
}

/** Whether the tide shows from somewhere. */
export const isByTheSea = (from: Outlook): boolean =>
  from.landmark === undefined
    ? BY_THE_SEA.has(from.placeId)
    : OUT_BY_THE_SEA.has(from.landmark);

/** The tide where it can be seen from, or null where it cannot. */
export const tideSeenFrom = (
  from: Outlook,
  at: number,
  seed: number
): Tide | null => (isByTheSea(from) ? tideAt(at, seed) : null);

/** What the tide has left showing near by, of what the sea is mostly over. */
const leftShowing = (from: Outlook, at: number, seed: number): string[] =>
  landmarksNear(from.placeId)
    .filter((id) => id !== from.landmark && isUncovered(id, at, seed))
    .flatMap((id) => LANDMARKS[id].showing ?? []);

/**
 * How the tide looks from under it, in a sentence, and what it has left
 * out of the water that is under it most of the day.
 */
const tideSeen = (from: Outlook, at: number, seed: number): string | null => {
  const tide = tideSeenFrom(from, at, seed);

  if (tide === null) {
    return null;
  }

  return [
    (tide.spring ? SPRING_TIDE[tide.state] : undefined) ?? TIDE[tide.state],
    ...leftShowing(from, at, seed),
  ].join(" ");
};

/**
 * Whether a thing is one thing, by how it is named: "a ledge" and "the hold"
 * are, and "mussels" and "coral heads" are more than one.
 */
const ONE = /^(?:an?|the) /u;

/**
 * Everything that stands somewhere, as one sentence. A look tells all of it
 * every time: told only some, Kotako takes what is left out to have gone.
 */
const standingSeen = (standing: readonly string[]): string => {
  // The sentence agrees with the first thing in it.
  const opening = ONE.test(standing[0] ?? "") ? "There is" : "There are";

  return `${opening} ${listed(standing)}.`;
};

/** What a wander says of the things it did not take in. */
const REST_STANDS = " The rest of what stands here is where it always is.";

/** The same selection for what the mind hears and what becomes familiar. */
export const takenIn = (
  place: PlaceId,
  at: number,
  seed: number
): [string, string][] =>
  some(
    Object.entries(STANDING[place]),
    SEEN_ON_A_WANDER,
    hash32(Math.floor(at / SECOND), seed + WANDER_SALT)
  );

/**
 * A few of the things that stand at a place, as a wander round it takes
 * them in. It is said as what the wander took in, and not as what is there,
 * so that the next wander can take in others. It says too that the rest has
 * gone nowhere: left unsaid, a thing the last wander took in and this one
 * did not is taken to have gone.
 */
const wanderSeen = (place: PlaceId, at: number, seed: number): string => {
  const taken = takenIn(place, at, seed).map(([, words]) => words);

  const rest =
    taken.length < Object.keys(STANDING[place]).length ? REST_STANDS : "";

  return `The wander took in ${listed(taken)}.${rest}`;
};

const ANEMONES: Readonly<Record<Anemones, string>> = {
  budding:
    "The anemones are budding, and small new ones have come up between the old.",
  closed: "Most of the anemones are drawn in tight, like knobs on the rock.",
  open: "The anemones are wide open, and the shelf is thick with them.",
  thinning: "The anemones are thinning out, and some have drawn in.",
};

const GRASS: Readonly<Record<Grass, string>> = {
  flower: "The sea grass is in flower.",
  over: "The sea grass has neither flower nor seed on it.",
  seed: "The sea grass is heavy with seed.",
};

const SPAT: Readonly<Record<Spat, string | null>> = {
  grown: "This year's young clams have grown fat in the sand.",
  none: null,
  settling:
    "Young clams no bigger than a grain of gravel have settled in the sand.",
};

const FRY: Readonly<Record<Fry, string>> = {
  few: "Only a few fry are about the vents.",
  none: "No fry are about, and the vents bubble on by themselves.",
  thick: "A cloud of fry is hanging in the warm water over the vents.",
};

/**
 * How the fry are at a moment. Whatever the time of year, they keep away
 * through the night and out of a surge.
 */
const frySeen = (at: number, seed: number): string => {
  const kept = isDark(at) || weatherAt(at, seed) === "surge";

  return FRY[kept ? "none" : yearAt(at).fry];
};

/**
 * How what keeps the year is where Kotako is, at this time of it: the
 * anemones out at the anemone field, the fry out at the bubble vents, and
 * the sea grass and the young clams at the Clam Garden. Nowhere else keeps
 * the year.
 */
const yearSeen = (from: Outlook, at: number, seed: number): string | null => {
  const year = yearAt(at);

  if (from.landmark === "anemones") {
    return ANEMONES[year.anemones];
  }

  if (from.landmark === "vents") {
    return frySeen(at, seed);
  }

  if (from.landmark !== undefined || from.placeId !== "clams") {
    return null;
  }

  return [GRASS[year.grass], SPAT[year.spat]]
    .flatMap((line) => line ?? [])
    .join(" ");
};

/**
 * What Kotako sees on having a look round, at a place or out at a landmark:
 * everything that stands there, and how the tide, the year, the light and the
 * animals are. It goes by when the look began, so the same look is always
 * told the same way, and a look at another hour or in another sea is told
 * differently. The animals keep to the places, so none are seen out at a
 * landmark.
 */
export const lookAround = (from: Outlook, at: number, seed: number): string =>
  [
    standingSeen(Object.values(standingAt(from.landmark ?? from.placeId))),
    tideSeen(from, at, seed),
    yearSeen(from, at, seed),
    ...skySeen(at, seed),
    from.landmark === undefined ? animalsSeen(from.placeId, at) : null,
  ]
    .flatMap((line) => line ?? [])
    .join(" ");

/**
 * What Kotako takes in on a wander round a place that goes nowhere in
 * particular: some of what stands there, and how the day is.
 */
export const lookAbout = (place: PlaceId, at: number, seed: number): string =>
  [
    wanderSeen(place, at, seed),
    tideSeen({ placeId: place }, at, seed),
    yearSeen({ placeId: place }, at, seed),
    ...skySeen(at, seed),
  ]
    .flatMap((line) => line ?? [])
    .join(" ");
