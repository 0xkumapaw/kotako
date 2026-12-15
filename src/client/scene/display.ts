import {
  Group,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import type { Material, Raycaster, Texture } from "three";

import type { Displayed, Home, Mount, Spot } from "../../world/home.ts";
import type { Point } from "../../world/map.ts";
import type { ViewerState } from "../../world/viewer.ts";
import { CHEST_DEPTH, chestForm, denForm, nearBed, placeChest } from "./den.ts";
import type { Ground } from "./ground.ts";
import { METRES_PER_UNIT, toGround } from "./island.ts";
import { beam, box, createForm, toGeometry, triangle } from "./kit.ts";
import type { Form } from "./kit.ts";
import { SHED } from "./layout.ts";
import {
  CLAM_SHELL,
  HULL_DARK,
  PAPER,
  ROCK_WET,
  ROCK_WET_FACE,
  SEAWEED,
  SEAWEED_DARK,
  SHELL_EMPTY,
  STONE,
  STONE_FACE,
  TIMBER,
  vary,
} from "./palette.ts";
import { turnOf } from "./site.ts";

/**
 * The things Kotako has made and set out in the Den and the Wreck, each on
 * its spot and set up as Kotako chose, and how the Den is kept.
 */

/** Where a thing is set out, on the map, and which way round it faces. */
interface StandsAt {
  at: Point;
  /** How far round the upright it is turned, from facing south. */
  turn: number;
}

/**
 * A spot in the Wreck, given in metres along her from her middle and out
 * from her hold to its open side, facing out of it and turned a little.
 */
const inWreck = (along: number, out: number, turn: number): StandsAt => {
  const round = turnOf(SHED);
  // The wreck is built with her open side towards -z, before she is turned.
  const x = along * Math.cos(round) - out * Math.sin(round);
  const z = -along * Math.sin(round) - out * Math.cos(round);

  return {
    at: {
      x: SHED.at.x + x / METRES_PER_UNIT,
      y: SHED.at.y + z / METRES_PER_UNIT,
    },
    turn: round + Math.PI + turn,
  };
};

/**
 * Where each spot is. The two in the Den are beside the bed and just inside
 * its mouth, turned a little towards the bed, and the two in the Wreck are
 * beside the workbench and up by her stern, between her ribs.
 */
const STANDS: Readonly<Record<Spot, StandsAt>> = {
  bedside: { at: nearBed(-1.6, 0.3), turn: 0.3 },
  bench: inWreck(2.6, -0.35, -0.3),
  mouth: { at: nearBed(-1.3, 1.95), turn: 0.45 },
  stern: inWreck(-2.6, -0.2, 0.25),
};

/** What holds the board up, how high its foot is, and how far it leans back. */
interface Support {
  form: Form;
  base: number;
  lean: number;
}

/** A stand of three flat stones, one on another, with the board on top. */
const onStones = (wide: number): Support => {
  const form = createForm();
  let top = 0;

  for (const [index, high] of [0.11, 0.1, 0.09].entries()) {
    box(
      form,
      [0, top, 0],
      [wide * (0.95 - index * 0.12), high, 0.36 - index * 0.05],
      {
        side: vary(STONE_FACE, index / 3, 0.06),
        top: vary(STONE, index / 3, 0.06),
      },
      (index - 1) * 0.12
    );
    top += high;
  }

  return { base: top, form, lean: -0.1 };
};

/** Two sticks of driftwood with a strand of weed between, and it hanging. */
const fromWeed = (wide: number, high: number): Support => {
  const form = createForm();
  const top = 1.38;

  for (const side of [-1, 1]) {
    const x = side * (wide / 2 + 0.07);
    beam(form, [x, -0.03, 0], [x, top + 0.045, 0], 0.044, TIMBER);
    beam(form, [x, top, 0], [0, top - 0.1, 0], 0.014, SEAWEED_DARK);
    beam(
      form,
      [side * wide * 0.3, top - 0.08, 0.02],
      [side * wide * 0.3, top - 0.16, 0.02],
      0.03,
      SEAWEED
    );
  }

  return { base: top - 0.09 - high, form, lean: 0 };
};

/** A rock split across, and the board wedged down into the crack. */
const inCrack = (wide: number): Support => {
  const form = createForm();
  const look = { side: ROCK_WET_FACE, top: ROCK_WET };
  box(form, [0, 0, -0.13], [wide + 0.3, 0.42, 0.22], look, 0.04);
  box(form, [0, 0, 0.12], [wide + 0.22, 0.3, 0.2], look, -0.03);

  return { base: 0.2, form, lean: 0 };
};

/** How many ribs the big shell behind a propped board has. */
const SHELL_RIBS = 9;

/** A big scallop shell standing on its hinge, and the board leant against it. */
const againstShell = (high: number): Support => {
  const form = createForm();
  const reach = high * 0.85;
  const hinge: [number, number, number] = [0, 0, -0.34];

  for (let rib = 0; rib < SHELL_RIBS; rib += 1) {
    const from = (rib / SHELL_RIBS) * Math.PI;
    const to = ((rib + 1) / SHELL_RIBS) * Math.PI;

    const rim = (round: number): [number, number, number] => [
      Math.cos(round) * reach,
      Math.sin(round) * reach,
      -0.34 - Math.sin(round) * reach * 0.25,
    ];

    const colour = rib % 2 === 0 ? SHELL_EMPTY : CLAM_SHELL;
    // Seen from either side.
    triangle(form, hinge, rim(from), rim(to), colour);
    triangle(form, hinge, rim(to), rim(from), colour);
  }

  return { base: 0.015, form, lean: -0.3 };
};

/** What holds a thing up, set up as Kotako chose. */
const support = (mount: Mount, wide: number, high: number): Support => {
  if (mount === "weed") {
    return fromWeed(wide, high);
  }

  if (mount === "wedge") {
    return inCrack(wide);
  }

  return mount === "prop" ? againstShell(high) : onStones(wide);
};

/** A picture, keeping its own proportions. */
const printOf = (
  picture: Texture,
  width: number,
  height: number
): Mesh<PlaneGeometry, MeshLambertMaterial> => {
  picture.colorSpace = SRGBColorSpace;

  const print = new Mesh(
    new PlaneGeometry(width, height),
    new MeshLambertMaterial({ alphaTest: 0.5, map: picture })
  );

  print.receiveShadow = true;

  return print;
};

/** How big the longer side of a picture set out is, in metres. */
const PRINT_LONGEST = 0.64;

/** One thing set out, on its board and its support, on its spot. */
const setOut = (
  piece: Displayed,
  ground: Ground,
  matte: Material,
  picture: Texture
) => {
  const { at, turn } = STANDS[piece.spot];
  const spot = toGround(at);
  const mount = piece.mount ?? "stand";
  const group = new Group();
  group.position.set(spot.x, ground.heightAt(spot.x, spot.z), spot.z);
  group.rotation.y = turn;

  const scale = PRINT_LONGEST / Math.max(piece.width, piece.height);
  const width = piece.width * scale;
  const height = piece.height * scale;
  const wide = Math.max(width, 0.34) + 0.15;
  const high = Math.max(height, 0.28) + 0.15;
  const { form, base, lean } = support(mount, wide, high);
  const held = new Mesh(toGeometry(form), matte);
  held.castShadow = true;
  held.receiveShadow = true;

  // A board from the Wreck, or for one that hangs, the paper alone.
  const board = createForm();
  box(
    board,
    [0, 0, 0],
    [wide, high, 0.035],
    mount === "weed" ? PAPER : HULL_DARK
  );
  box(board, [0, 0.026, 0.018], [wide - 0.052, high - 0.052, 0.01], PAPER);
  const frame = new Mesh(toGeometry(board), matte);
  frame.rotation.x = lean;
  frame.position.set(0, base, -Math.sin(lean) * high * 0.74);
  frame.castShadow = true;
  frame.receiveShadow = true;
  const print = printOf(picture, width, height);
  print.position.set(0, high / 2, 0.025);
  frame.add(print);
  group.add(held, frame);

  return {
    dispose: () => {
      group.removeFromParent();
      held.geometry.dispose();
      frame.geometry.dispose();
      print.geometry.dispose();
      print.material.dispose();
      picture.dispose();
    },
    group,
    id: piece.id,
    mount: piece.mount,
  };
};

/** What a ray met among the things set out: which, and how far along. */
export interface Hit {
  id: number;
  distance: number;
}

/**
 * The things set out. Each stays up through every frame and snapshot in
 * which it is where it was, set up as it was: only a change brings down
 * one picture and puts up another.
 */
export const createDisplay = (
  ground: Ground,
  matte: Material,
  load: (id: number) => Texture
) => {
  const group = new Group();
  const standing = new Map<Spot, ReturnType<typeof setOut>>();

  const show = (pieces: readonly Displayed[]): void => {
    for (const [spot, current] of standing) {
      const still = pieces.some(
        (piece) =>
          piece.spot === spot &&
          piece.id === current.id &&
          piece.mount === current.mount
      );

      if (!still) {
        current.dispose();
        standing.delete(spot);
      }
    }

    for (const piece of pieces) {
      if (!standing.has(piece.spot)) {
        const added = setOut(piece, ground, matte, load(piece.id));
        standing.set(piece.spot, added);
        group.add(added.group);
      }
    }
  };

  /** The nearest thing set out that a ray meets, if it meets any. */
  const hit = (ray: Raycaster): Hit | null => {
    const [first] = ray.intersectObject(group);

    if (!first) {
      return null;
    }

    const picked = [...standing.values()].find(({ group: one }) =>
      one.getObjectById(first.object.id)
    );

    return picked ? { distance: first.distance, id: picked.id } : null;
  };

  return { group, hit, show };
};

/** How big the longer side of a picture showing in the chest is, in metres. */
const IN_CHEST_LONGEST = 0.41;

/**
 * The soft things in the Den and the chest beside the bed, with the two
 * pictures on top of what is in it showing over its edge. The weed is made
 * again only when the Den changes, and the pictures only when what is on
 * top does.
 */
export const createDen = (
  ground: Ground,
  matte: Material,
  load: (id: number) => Texture
) => {
  const group = new Group();
  const chest = new Group();
  const placed = placeChest(ground);
  chest.position.set(...placed.at);
  chest.rotation.y = placed.turn;
  const body = new Mesh(toGeometry(chestForm()), matte);
  body.castShadow = true;
  body.receiveShadow = true;
  chest.add(body);
  group.add(chest);
  let kept = "";
  let soft: Mesh | null = null;
  let ids = "";
  const prints: ReturnType<typeof printOf>[] = [];

  const clear = (): void => {
    for (const print of prints) {
      print.removeFromParent();
      print.geometry.dispose();
      print.material.map?.dispose();
      print.material.dispose();
    }

    prints.length = 0;
  };

  const show = (home: Home, pieces: ViewerState["chest"] = []): void => {
    const next = JSON.stringify(home);

    if (next !== kept) {
      kept = next;
      soft?.removeFromParent();
      soft?.geometry.dispose();
      soft = new Mesh(toGeometry(denForm(ground, home)), matte);
      soft.castShadow = true;
      soft.receiveShadow = true;
      group.add(soft);
    }

    const top = pieces.map(({ id }) => id).join(",");

    if (ids === top) {
      return;
    }

    ids = top;
    clear();

    for (const [index, piece] of pieces.entries()) {
      const scale = IN_CHEST_LONGEST / Math.max(piece.width, piece.height);

      const print = printOf(
        load(piece.id),
        piece.width * scale,
        piece.height * scale
      );

      // Leant back against the raised lid, a little askew.
      print.rotation.set(-0.39, 0, index === 0 ? 0.12 : -0.15);
      print.position.set(-0.2 + index * 0.4, CHEST_DEPTH + 0.18, -0.1);
      prints.push(print);
      chest.add(print);
    }
  };

  return {
    dispose: (): void => {
      clear();
      soft?.geometry.dispose();
      body.geometry.dispose();
      group.removeFromParent();
    },
    group,
    show,
  };
};
