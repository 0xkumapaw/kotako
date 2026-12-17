import {
  Color,
  ConeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Material } from "three";

import {
  FISH_MOST,
  GESTURE_SHOWN_MS,
  besideKotako,
  fishAt,
  highAt,
} from "../../world/fish.ts";
import type { VisitorFish } from "../../world/fish.ts";
import type { Point } from "../../world/map.ts";
import type { RideView } from "./camera.ts";
import { createShoal, place } from "./fish.ts";
import type { Look, Party, Shoal } from "./fish.ts";
import { heightAt } from "./ground.ts";
import type { Helm } from "./helm.ts";
import {
  NOSES,
  REACHES,
  RIDES_BACK,
  STROKES,
  SWIMS_HIGHER,
  grownBy,
  holderParty,
} from "./holder-fish.ts";
import { METRES_PER_UNIT, toGround, toMap } from "./island.ts";
import { TAU, approach, clamp, mix, turnBetween } from "./maths.ts";
import {
  HOLDER_GOLD,
  PEARL,
  PEARL_SHELL,
  SEA_GLASS,
  TERRACOTTA,
} from "./palette.ts";
import type { Rgb } from "./palette.ts";
import { clearOf } from "./whale-room.ts";
import type { Whale } from "./whale.ts";

/**
 * The fish visitors swim as. Each is drawn in its own colour and in one of a
 * few builds, a little bigger than the reef's own fish so that it can be
 * picked out, and the viewer's own has a mark over it. Where each is comes
 * from what the server said of it and the time, as it does for everyone
 * watching. What it last did plays out over it: bubbles going up, a loop,
 * a bump against Kotako, or a bit of sea glass sinking to the sand.
 *
 * One whose visitor holds the reef's coin is the fish that makes of it, with
 * a few specks of gold going round it, and more of them as it gets older.
 * The pearl such a one has come near enough to see is drawn here too, for
 * its own visitor and nobody else.
 */

/** No colour at all, which no turn of the wheel comes to. */
const NONE: Rgb = [0, 0, 0];

/** The colour of a fish, from its turn round the colour wheel. */
export const colourFor = (hue: number, light: number): Rgb => {
  const saturation = 0.62;
  const chroma = (1 - Math.abs(2 * light - 1)) * saturation;
  const turn = (((hue % 1) + 1) % 1) * 6;
  const second = chroma * (1 - Math.abs((turn % 2) - 1));
  const least = light - chroma / 2;

  const sides: readonly Rgb[] = [
    [chroma, second, 0],
    [second, chroma, 0],
    [0, chroma, second],
    [0, second, chroma],
    [second, 0, chroma],
    [chroma, 0, second],
  ];

  const [red, green, blue] = sides[Math.floor(turn) % sides.length] ?? NONE;

  // Worked out as it is seen, and drawn in the light the rest are drawn in.
  const colour = new Color().setRGB(
    red + least,
    green + least,
    blue + least,
    SRGBColorSpace
  );

  return [colour.r, colour.g, colour.b];
};

/** How a visitor's fish of each pattern is built, given its colour. */
export const lookFor = (hue: number, pattern: number): Look => {
  const back = colourFor(hue, 0.56);
  const belly = colourFor(hue, 0.8);
  const other = colourFor(hue + 0.5, 0.5);

  if (pattern === 1) {
    // Banded, in a darker shade of its own colour.
    return {
      back,
      band: colourFor(hue, 0.36),
      belly,
      crest: 1.2,
      deep: 0.5,
      eyed: true,
      long: 0.5,
      wide: 0.2,
    };
  }

  if (pattern === 2) {
    // Round, with a stub of a tail.
    return {
      back,
      belly,
      crest: 0.5,
      deep: 0.7,
      eyed: true,
      long: 0.46,
      rings: [
        [-0.3, 0.26, 0.26],
        [-0.16, 0.8, 0.8],
        [0.08, 1, 1],
        [0.32, 0.82, 0.84],
        [0.5, 0.22, 0.26],
      ],
      tail: 0.6,
      wide: 0.6,
    };
  }

  if (pattern === 3) {
    // Slim, with fins of the colour across the wheel from its own.
    return {
      back,
      belly,
      crest: 0.7,
      deep: 0.24,
      eyed: true,
      fins: other,
      long: 0.66,
      tail: 1.2,
      wide: 0.14,
    };
  }

  return {
    back,
    belly,
    deep: 0.4,
    eyed: true,
    fins: other,
    long: 0.52,
    wide: 0.16,
  };
};

/** How a visitor's fish is built, whether or not they are a holder. */
export const partyFor = ({ holder, hue, pattern }: VisitorFish): Party => {
  const plain = lookFor(hue, pattern);

  return holder === null
    ? { count: 1, look: plain }
    : holderParty(
        holder,
        {
          back: colourFor(hue, 0.52),
          belly: colourFor(hue, 0.84),
          dark: colourFor(hue, 0.34),
          other: colourFor(hue + 0.4, 0.66),
          pale: colourFor(hue + 0.08, 0.82),
        },
        plain
      );
};

/** How many specks of gold go round a holder's fish, and how many more for each age. */
const SPECKS = 3;
const SPECKS_MORE = 2;
const SPECKS_MOST = 9;

/** How fast the specks go round, as an angle a second. */
const SPECK_RATE = 0.7;

/** How far over the sand a visitor's fish swims, in metres. */
const OVER_SAND = 1.1;

/** How far it rises and falls as it goes, in metres, and how often. */
const BOB = 0.12;
const BOB_RATE = 0.9;

/** How big it is drawn, beside its build, and how big the viewer's own is. */
const SIZE = 1.3;
const OWN_SIZE = 1.45;

/** How fast its tail goes, swimming and idling, as an angle a second. */
const STROKE_SWIMMING = 11;
const STROKE_IDLING = 4;

/** How high a loop goes, in metres. */
const LOOP_HIGH = 0.7;

/** How far into a nudge the fish is at Kotako, as a share of the gesture. */
const NUDGE_REACH = 0.85;

/** How many bubbles go up from a fish blowing them, and how high, in metres. */
const BUBBLES_EACH = 7;
const BUBBLES_RISE = 2.4;

/** How many fish may be blowing bubbles at once, as far as is drawn. */
const BLOWING_MOST = 8;

/** How far the viewer's own mark is over it, and how much it bobs. */
const MARK_HIGH = 0.8;
const MARK_BOB = 0.1;

/**
 * How far off the camera can be, in metres, before the viewer's own mark is
 * drawn bigger, so that it can still be found from far back, and the most
 * it is grown by.
 */
const MARK_FROM = 8;
const MARK_GROWN_MOST = 8;

/** How quickly a fish is seen to come round to the way it is going. */
const COMES_ROUND = 11;

/** How far over the sand a pearl is, how big, and how many specks go round it. */
const PEARL_HIGH = 0.34;
const PEARL_SIZE = 0.17;
const PEARL_SPECKS = 5;
const PEARL_SPECKS_OUT = 0.42;

/** How long before a fish's place is worked out is its heading looked at, in ms. */
const LOOK_BACK_MS = 120;

/** What a frame needs to know of the visitors' fish. */
export interface VisitorView {
  fish: readonly VisitorFish[];
  /** How the camera rides with the viewer's own fish, if it does. */
  riding?: RideView | null;
  /** What steers the viewer's own fish, if it can be steered. */
  helm?: Helm;
  /** The pearl the viewer's own fish is near enough to see, if any. */
  pearl?: Point | null;
  /** Which of them is this viewer's, if any. */
  yours: string | null;
  /** The world time now. */
  now: number;
  /** Where Kotako is drawn, on the map. */
  kotako: Point;
}

/** How far through its stroke a fish is, as an angle. Big ones are slower. */
const strokeOf = (
  { holder, hue }: VisitorFish,
  moving: boolean,
  seconds: number
): number => {
  const rate = moving ? STROKE_SWIMMING : STROKE_IDLING;
  const slower = holder === null ? 1 : STROKES[holder.kind];

  return seconds * rate * slower + hue * TAU;
};

/** How big a fish is drawn: the viewer's own a little bigger, and older ones. */
const sizeOf = ({ holder }: VisitorFish, own: boolean): number =>
  (own ? OWN_SIZE : SIZE) * grownBy(holder?.age ?? 0);

/** Where one of the fish is, at a moment, with what it is doing put in. */
interface Placed {
  at: Point;
  lift: number;
  heading: number;
  /** How far its nose is up for a loop, and how far for rising or sinking. */
  pitch: number;
  climb: number;
  moving: boolean;
}

/** How steeply a fish points up or down as it rises or sinks, as an angle. */
const STEEPEST = 0.6;

/** How far a fish has to be going along for it to point right up, in metres. */
const LEVELS_OUT = 0.12;

/** The way from one point on the map to another, as an angle. */
const towards = (from: Point, to: Point): number =>
  Math.atan2(to.y - from.y, to.x - from.x);

/** How far through its gesture a fish is, from 0 to 1, or null if it is not in one. */
const gestureShare = (fish: VisitorFish, now: number): number | null => {
  if (fish.gesture === null) {
    return null;
  }

  const into = (now - fish.gesture.at) / GESTURE_SHOWN_MS;

  return into >= 0 && into < 1 ? into : null;
};

/** Where a fish is, and how it holds itself, at a moment. */
export const placeVisitor = (
  fish: VisitorFish,
  view: VisitorView,
  seconds: number,
  last: number
): Placed => {
  const here = fishAt(fish, view.now, view.kotako);
  const before = fishAt(fish, view.now - LOOK_BACK_MS, view.kotako);
  const moved = Math.hypot(here.x - before.x, here.y - before.y);
  const high = highAt(fish, view.now, view.kotako);
  const rose = high - highAt(fish, view.now - LOOK_BACK_MS, view.kotako);
  const moving = moved > 0.01 || Math.abs(rose) > 0.001;
  const share = gestureShare(fish, view.now);
  const kind = share === null ? null : fish.gesture?.kind;

  // Swimming, it faces where it is going. Still, it faces Kotako if it
  // keeps by Kotako, and otherwise the way it was facing.
  let heading = last;

  if (moved > 0.01) {
    heading = towards(before, here);
  } else if (fish.follows) {
    heading = towards(here, view.kotako);
  }

  let at = here;
  let pitch = 0;
  let rise = 0;

  if (share !== null && kind === "loop") {
    pitch = share * TAU;
    rise = (1 - Math.cos(share * TAU)) * (LOOP_HIGH / 2);
  }

  if (share !== null && kind === "nudge") {
    // Over to Kotako and back.
    const reach = Math.sin(Math.PI * clamp(share / NUDGE_REACH, 0, 1));
    at = {
      x: mix(here.x, view.kotako.x, reach * 0.8),
      y: mix(here.y, view.kotako.y, reach * 0.8),
    };
    heading = towards(here, view.kotako);
  }

  return {
    at,
    climb: clamp(
      Math.atan2(rose, moved * METRES_PER_UNIT + LEVELS_OUT),
      -STEEPEST,
      STEEPEST
    ),
    heading,
    lift:
      heightAt(at) +
      OVER_SAND +
      high +
      (fish.holder === null ? 0 : SWIMS_HIGHER[fish.holder.kind]) +
      BOB * Math.sin(seconds * BOB_RATE + fish.hue * TAU) +
      rise,
    moving,
    pitch,
  };
};

/** Where the viewer's own fish is in the scene, for the camera to ride with. */
export interface Ridden {
  x: number;
  y: number;
  z: number;
  /** The way it faces, as an angle on the map. */
  heading: number;
  /** How far back the camera rides behind it, and how far ahead its eyes are. */
  back: number;
  nose: number;
}

/** What steering goes by: the way the camera looks, and how long the frame was. */
export interface Frame {
  looks: number;
  elapsed: number;
  /** The whale and her calf, for the fish to keep out of. */
  whales?: readonly Whale[];
}

/** How much room a fish keeps from a whale, in metres. */
const WHALE_ROOM = 0.6;

/** Where a fish is to be drawn, kept out of any whale that is there. */
const roundWhales = (placed: Placed, whales: readonly Whale[]): Placed => {
  const { x, z } = toGround(placed.at);
  const [east, lift, south] = clearOf([x, placed.lift, z], whales, WHALE_ROOM);

  return { ...placed, at: toMap(east, south), lift };
};

/** A frame that took no time, which turns nothing. */
const NO_FRAME: Frame = { elapsed: 0, looks: 0 };

/** How far back the camera rides behind a fish, and how far ahead its eyes are. */
const seatOn = ({ holder }: VisitorFish): Pick<Ridden, "back" | "nose"> => {
  const kind = holder?.kind ?? "reef_fish";
  const grown = grownBy(holder?.age ?? 0);

  return { back: RIDES_BACK[kind] * grown, nose: NOSES[kind] * grown };
};

export interface Visitors {
  group: Group;
  /**
   * Draws the fish as they are, with the camera so far off, in metres, and
   * gives where the viewer's own fish is, if there is one.
   */
  update: (
    view: VisitorView,
    seconds: number,
    far: number,
    frame?: Frame
  ) => Ridden | null;
  dispose: () => void;
}

/** What tells one set of fish from another, as they are built. */
const keyOf = (fish: readonly VisitorFish[], yours: string | null): string =>
  `${yours ?? ""}|${fish.map((one) => `${one.id}:${one.hue}:${one.pattern}:${one.holder?.kind ?? ""}:${one.holder?.age ?? ""}`).join(",")}`;

const bubble = new IcosahedronGeometry(0.06, 0);
const shard = new OctahedronGeometry(0.11, 0);
const speck = new OctahedronGeometry(0.045, 0);
const pointer = new ConeGeometry(0.2, 0.42, 4);
const orb = new IcosahedronGeometry(PEARL_SIZE, 1);
const valve = new ConeGeometry(0.36, 0.16, 7);

pointer.rotateX(Math.PI);

valve.rotateX(Math.PI);

const matrix = new Matrix4();
const turn = new Quaternion();
const spot = new Vector3();
const scale = new Vector3();
const upright = new Vector3(0, 1, 0);

/** Hides every one of a mesh's copies from one on, as not wanted this frame. */
const hide = (mesh: InstancedMesh, from: number): void => {
  matrix.makeScale(0, 0, 0);

  for (let index = from; index < mesh.count; index += 1) {
    mesh.setMatrixAt(index, matrix);
  }

  mesh.instanceMatrix.needsUpdate = true;
};

/** A fish's bubbles, going up from it, written into the mesh from a slot on. */
const blow = (
  bubbles: InstancedMesh,
  slot: number,
  from: { x: number; y: number; z: number },
  share: number,
  seconds: number
): void => {
  for (let one = 0; one < BUBBLES_EACH; one += 1) {
    const late = one / BUBBLES_EACH / 2;
    const up = clamp((share - late) * 2, 0, 1);
    const showing = up > 0 && up < 1;
    spot.set(
      from.x + 0.12 * Math.sin(seconds * 4 + one),
      from.y + 0.1 + up * BUBBLES_RISE,
      from.z + 0.12 * Math.cos(seconds * 3 + one)
    );
    matrix.compose(
      spot,
      turn.identity(),
      scale.setScalar(showing ? 0.7 + 0.1 * ((one * 7) % 5) : 0)
    );
    bubbles.setMatrixAt(slot * BUBBLES_EACH + one, matrix);
  }
};

/** A bit of sea glass, sinking from a fish to the sand beside Kotako, turning as it goes. */
const drop = (
  glass: InstancedMesh,
  slot: number,
  from: { x: number; y: number; z: number },
  to: Point,
  share: number,
  seconds: number
): void => {
  const by = toGround(to);
  const sink = clamp(share * 1.6, 0, 1);
  spot.set(
    mix(from.x, by.x, sink),
    mix(from.y, heightAt(to) + 0.08, sink),
    mix(from.z, by.z, sink)
  );
  turn.setFromAxisAngle(upright, seconds * 2);
  matrix.compose(spot, turn, scale.setScalar(1));
  glass.setMatrixAt(slot, matrix);
};

/** The specks of gold about a holder's fish, written into the mesh from a slot on. */
const gild = (
  specks: InstancedMesh,
  from: number,
  fish: VisitorFish,
  at: { x: number; y: number; z: number },
  seconds: number
): number => {
  const { holder } = fish;

  if (holder === null) {
    return 0;
  }

  const count = Math.min(SPECKS_MOST, SPECKS + SPECKS_MORE * holder.age);
  const reach = REACHES[holder.kind] * grownBy(holder.age);

  for (let one = 0; one < count; one += 1) {
    const round = (one / count + fish.hue) * TAU + seconds * SPECK_RATE;
    spot.set(
      at.x + Math.cos(round) * reach,
      at.y + 0.3 * Math.sin(round * 2 + one),
      at.z + Math.sin(round) * reach
    );
    turn.setFromAxisAngle(upright, round * 2);
    matrix.compose(
      spot,
      turn,
      scale.setScalar(0.8 + 0.3 * Math.sin(seconds * 2 + one * 2))
    );
    specks.setMatrixAt(from + one, matrix);
  }

  return count;
};

/** A pearl in its shell on the sand, with specks of gold going round it. */
interface PearlDrawn {
  group: Group;
  update: (at: Point | null, seconds: number) => void;
  dispose: () => void;
}

const createPearl = (): PearlDrawn => {
  const group = new Group();
  // Neither the pearl nor its specks are lit, so that they show by night.
  const lustre = new MeshBasicMaterial({ color: new Color(...PEARL) });
  const gold = new MeshBasicMaterial({ color: new Color(...HOLDER_GOLD) });
  const pink = new MeshLambertMaterial({ color: new Color(...PEARL_SHELL) });
  const pearl = new Mesh(orb, lustre);
  const shell = new Mesh(valve, pink);

  const specks = Array.from(
    { length: PEARL_SPECKS },
    () => new Mesh(speck, gold)
  );

  shell.position.y = 0.1;
  group.add(pearl, shell, ...specks);

  return {
    dispose: () => {
      lustre.dispose();
      gold.dispose();
      pink.dispose();
    },
    group,
    update: (at, seconds) => {
      group.visible = at !== null;

      if (at === null) {
        return;
      }

      const spotOn = toGround(at);
      group.position.set(spotOn.x, heightAt(at), spotOn.z);
      pearl.position.y = PEARL_HIGH + 0.05 * Math.sin(seconds * 2);

      for (const [index, one] of specks.entries()) {
        const angle = (index / PEARL_SPECKS) * TAU + seconds * 1.4;
        one.position.set(
          Math.cos(angle) * PEARL_SPECKS_OUT,
          PEARL_HIGH + 0.22 * Math.sin(seconds * 2.4 + index * 2),
          Math.sin(angle) * PEARL_SPECKS_OUT
        );
      }
    },
  };
};

/** Builds the visitors' fish, with what they do and the viewer's own mark. */
export const createVisitors = (material: Material): Visitors => {
  const group = new Group();

  const bubbleMaterial = new MeshLambertMaterial({
    color: 0xe8_fb_ff,
    opacity: 0.7,
    transparent: true,
  });

  const glassMaterial = new MeshLambertMaterial({
    color: new Color(...SEA_GLASS),
    opacity: 0.85,
    transparent: true,
  });

  // The viewer's own mark is not lit, lost in the water or hidden behind
  // anything, so that it can always be found.
  const markMaterial = new MeshBasicMaterial({
    color: new Color(...TERRACOTTA),
    depthTest: false,
    fog: false,
    transparent: true,
  });

  const bubbles = new InstancedMesh(
    bubble,
    bubbleMaterial,
    BUBBLES_EACH * BLOWING_MOST
  );

  // Gold is not lit, so that it shows by night.
  const goldMaterial = new MeshBasicMaterial({
    color: new Color(...HOLDER_GOLD),
  });

  const specks = new InstancedMesh(
    speck,
    goldMaterial,
    SPECKS_MOST * FISH_MOST
  );

  const glass = new InstancedMesh(shard, glassMaterial, BLOWING_MOST);
  const pearl = createPearl();
  const mark = new Mesh(pointer, markMaterial);
  mark.renderOrder = 10;
  bubbles.frustumCulled = false;
  glass.frustumCulled = false;
  specks.frustumCulled = false;
  group.add(bubbles, glass, specks, mark, pearl.group);

  let shoal: Shoal | null = null;
  let drawnFor = "";
  const held = new Map<string, Pick<Placed, "climb" | "heading">>();

  /** Builds the mesh afresh for a new set of fish. */
  const rebuild = (
    fish: readonly VisitorFish[],
    yours: string | null
  ): void => {
    if (shoal) {
      group.remove(shoal.mesh);
      shoal.mesh.geometry.dispose();
    }

    shoal =
      fish.length === 0 ? null : createShoal(material, fish.map(partyFor));

    if (shoal) {
      group.add(shoal.mesh);
    }

    drawnFor = keyOf(fish, yours);
  };

  /** Lets go of the way the fish that have gone were facing. */
  const forgetGone = (fish: readonly VisitorFish[]): void => {
    for (const id of held.keys()) {
      if (!fish.some((one) => one.id === id)) {
        held.delete(id);
      }
    }
  };

  /** Puts the viewer's own mark over its fish. */
  const markOut = (
    at: { x: number; y: number; z: number },
    seconds: number,
    far: number
  ): void => {
    const grown = clamp(far / MARK_FROM, 1, MARK_GROWN_MOST);
    mark.visible = true;
    mark.scale.setScalar(grown);
    mark.position.set(
      at.x,
      at.y + (MARK_HIGH + MARK_BOB * Math.sin(seconds * 3)) * grown,
      at.z
    );
    mark.rotation.y = seconds;
  };

  /** The viewer's own fish as the helm has it, and any other as it was said to be. */
  const steered = (
    said: VisitorFish,
    view: VisitorView,
    seconds: number,
    { elapsed, looks }: Frame
  ): VisitorFish =>
    said.id === view.yours && view.helm
      ? view.helm.frame({
          elapsed,
          fish: said,
          heading: held.get(said.id)?.heading ?? 0,
          kotako: view.kotako,
          looks,
          now: view.now,
          seconds,
          within: view.riding === "eyes",
        })
      : said;

  /** Where a fish is to be drawn, come round a little to the way it is going. */
  const settle = (
    fish: VisitorFish,
    view: VisitorView,
    seconds: number,
    { elapsed, whales = [] }: Frame
  ): Placed => {
    const was = held.get(fish.id);

    const placed = roundWhales(
      placeVisitor(fish, view, seconds, was?.heading ?? 0),
      whales
    );

    if (was === undefined || elapsed <= 0) {
      held.set(fish.id, { climb: placed.climb, heading: placed.heading });

      return placed;
    }

    const round = approach(COMES_ROUND, elapsed);

    const now = {
      climb: mix(was.climb, placed.climb, round),
      heading: was.heading + turnBetween(was.heading, placed.heading) * round,
    };

    held.set(fish.id, now);

    return { ...placed, ...now };
  };

  // How many of the fish have been given bubbles, glass and specks so far
  // in this frame.
  const given = { blown: 0, dropped: 0, gilded: 0 };

  /** Draws what goes on about a fish: its gold, its bubbles and its sea glass. */
  const goOn = (
    fish: VisitorFish,
    from: { x: number; y: number; z: number },
    view: VisitorView,
    seconds: number
  ): void => {
    // From its own eyes, the viewer's fish has no gold in the way.
    if (fish.id !== view.yours || view.riding !== "eyes") {
      given.gilded += gild(specks, given.gilded, fish, from, seconds);
    }

    const share = gestureShare(fish, view.now) ?? -1;
    const kind = share < 0 ? null : fish.gesture?.kind;

    if (kind === "bubbles" && given.blown < BLOWING_MOST) {
      blow(bubbles, given.blown, from, share, seconds);
      given.blown += 1;
    }

    if (kind === "glass" && given.dropped < BLOWING_MOST) {
      const to = besideKotako(`${fish.id}:glass`, view.kotako);
      drop(glass, given.dropped, from, to, share, seconds);
      given.dropped += 1;
    }
  };

  const update = (
    view: VisitorView,
    seconds: number,
    far: number,
    frame: Frame = NO_FRAME
  ): Ridden | null => {
    if (keyOf(view.fish, view.yours) !== drawnFor) {
      rebuild(view.fish, view.yours);
    }

    pearl.update(view.pearl ?? null, seconds);
    // From its own eyes, the viewer's fish is not to be seen.
    const within = view.riding === "eyes";

    given.blown = 0;
    given.dropped = 0;
    given.gilded = 0;
    let ridden: Ridden | null = null;
    mark.visible = false;

    for (const [index, said] of view.fish.entries()) {
      const own = said.id === view.yours;
      const fish = steered(said, view, seconds, frame);
      const placed = settle(fish, view, seconds, frame);
      const drawn = shoal?.drawn[index];

      if (drawn && shoal) {
        place(
          drawn,
          {
            at: placed.at,
            heading: placed.heading,
            lift: placed.lift,
            pitch: placed.pitch + placed.climb,
            size: own && within ? 0 : sizeOf(fish, own),
            stroke: strokeOf(fish, placed.moving, seconds),
          },
          shoal.positions
        );
      }

      const ground = toGround(placed.at);
      const from = { x: ground.x, y: placed.lift, z: ground.z };

      if (own) {
        ridden = { ...from, ...seatOn(fish), heading: placed.heading };
      }

      // Ridden with, it is in the middle of the picture, and needs no finding.
      if (own && !view.riding) {
        markOut(from, seconds, far);
      }

      goOn(fish, from, view, seconds);
    }

    hide(bubbles, given.blown * BUBBLES_EACH);
    hide(glass, given.dropped);
    hide(specks, given.gilded);
    shoal?.moved();

    forgetGone(view.fish);

    return ridden;
  };

  return {
    dispose: () => {
      shoal?.mesh.geometry.dispose();
      bubbleMaterial.dispose();
      glassMaterial.dispose();
      goldMaterial.dispose();
      markMaterial.dispose();
      pearl.dispose();
    },
    group,
    update,
  };
};
