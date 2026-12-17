import { describe, expect, it } from "bun:test";

import {
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Vector3,
} from "three";

import { heightAt } from "../../../src/client/scene/ground.ts";
import { createHelm } from "../../../src/client/scene/helm.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import { seenOver, surfaceAt } from "../../../src/client/scene/surface.ts";
import {
  colourFor,
  createVisitors,
  lookFor,
  placeVisitor,
} from "../../../src/client/scene/visitors.ts";
import type { VisitorView } from "../../../src/client/scene/visitors.ts";
import {
  GESTURE_SHOWN_MS,
  HIGHEST,
  RISE_SPEED,
  besideKotako,
} from "../../../src/world/fish.ts";
import type { FishAsk, Gesture, VisitorFish } from "../../../src/world/fish.ts";
import { HOLDER_KINDS } from "../../../src/world/holder.ts";
import { PLACES } from "../../../src/world/map.ts";

const KOTAKO = { x: 400, y: 300 };
const NOW = 10_000_000;

const FISH: VisitorFish = {
  follows: false,
  from: { x: 380, y: 300 },
  gesture: null,
  holder: null,
  hue: 0.3,
  id: "one",
  pattern: 0,
  rise: { at: 0, from: 0, to: 0 },
  setOff: NOW - 60_000,
  to: { x: 380, y: 300 },
};

const view = (
  fish: readonly VisitorFish[],
  yours: string | null = null
): VisitorView => ({
  fish,
  kotako: KOTAKO,
  now: NOW,
  yours,
});

/** A fish some way into doing something. */
const doing = (
  kind: Gesture,
  into = 0.5,
  fish: Partial<VisitorFish> = {}
): VisitorFish => ({
  ...FISH,
  gesture: { at: NOW - GESTURE_SHOWN_MS * into, kind },
  ...fish,
});

/** How many of a mesh's copies are drawn at a size. */
const showing = (mesh: InstancedMesh): number => {
  const matrix = new Matrix4();
  const size = new Vector3();
  let shown = 0;

  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getMatrixAt(index, matrix);
    size.setFromMatrixScale(matrix);
    shown += size.x > 0 ? 1 : 0;
  }

  return shown;
};

describe("a visitor's fish's colour", () => {
  it("is the colour round the wheel it was given, as light as asked", () => {
    const [red, green, blue] = colourFor(0, 0.5);
    const pale = colourFor(0, 0.8);

    expect(red).toBeGreaterThan(green);
    expect(green).toBeCloseTo(blue);
    expect(pale[1]).toBeGreaterThan(green);
  });

  it("goes all the way round the wheel", () => {
    const sides = [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, -1 / 6].map((hue) =>
      colourFor(hue + 0.05, 0.5).join(",")
    );

    expect(new Set(sides).size).toBe(6);
  });

  it("is in one of four builds, each with an eye", () => {
    const looks = [0, 1, 2, 3].map((pattern) => lookFor(0.4, pattern));

    expect(looks.every((look) => look.eyed)).toBeTruthy();
    expect(new Set(looks.map((look) => look.long)).size).toBe(4);
    expect(looks[1]?.band).toBeDefined();
    expect(looks[2]?.rings).toBeDefined();
  });
});

describe("where a visitor's fish is drawn", () => {
  it("is over the sand where it is, faced the way it was", () => {
    const placed = placeVisitor(FISH, view([FISH]), 0, 1.2);

    expect(placed.at).toStrictEqual(FISH.to);
    expect(placed.heading).toBe(1.2);
    expect(placed.moving).toBeFalsy();
    expect(placed.lift).toBeGreaterThan(heightAt(FISH.to));
  });

  it("faces the way it swims, and Kotako when it keeps by Kotako", () => {
    const going = { ...FISH, setOff: NOW - 100, to: { x: 380, y: 400 } };
    const by = { ...FISH, follows: true, from: besideKotako("one", KOTAKO) };

    expect(placeVisitor(going, view([going]), 0, 0).heading).toBeCloseTo(
      Math.PI / 2
    );
    expect(placeVisitor(going, view([going]), 0, 0).moving).toBeTruthy();
    expect(placeVisitor(by, view([by]), 0, 0).moving).toBeFalsy();
  });

  it("goes round in a loop, and up over the top of it", () => {
    const looping = doing("loop");
    const placed = placeVisitor(looping, view([looping]), 0, 0);
    const still = placeVisitor(FISH, view([FISH]), 0, 0);

    expect(placed.pitch).toBeCloseTo(Math.PI);
    expect(placed.lift).toBeGreaterThan(still.lift);
  });

  it("goes over to Kotako to nudge it, and back", () => {
    const nudging = doing("nudge", 0.4);
    const over = placeVisitor(nudging, view([nudging]), 0, 0);
    const done = doing("nudge", 0.95);

    expect(Math.abs(over.at.x - KOTAKO.x)).toBeLessThan(10);
    expect(placeVisitor(done, view([done]), 0, 0).at).toStrictEqual(FISH.to);
  });

  it("has nothing on once what it did is over", () => {
    const over = doing("loop", 1.5);

    expect(placeVisitor(over, view([over]), 0, 0).pitch).toBe(0);
  });
});

describe("the visitors' fish, drawn", () => {
  it("are none while there are none, and each once there are some", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    visitors.update(view([]), 0, 0);

    const meshes = (): number =>
      visitors.group.children.filter(
        (child) => child instanceof Mesh && !(child instanceof InstancedMesh)
      ).length;

    const before = meshes();
    visitors.update(view([FISH, { ...FISH, id: "two", pattern: 2 }]), 1, 0);
    const after = meshes();
    visitors.update(view([FISH]), 2, 0);
    visitors.dispose();

    // The mark over the viewer's own is a mesh of its own, and is always there.
    expect([before, after, meshes()]).toStrictEqual([1, 2, 2]);
  });

  it("marks the viewer's own fish, and no other", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const mark = visitors.group.children.find(
      (child) => child instanceof Mesh && child.geometry.type === "ConeGeometry"
    );

    visitors.update(view([FISH], "someone-else"), 0, 0);
    const notMine = mark?.visible;
    visitors.update(view([FISH], FISH.id), 0, 0);

    const mine = mark?.visible;
    visitors.update({ ...view([FISH], FISH.id), riding: "behind" }, 0, 0);

    // With the camera behind it, it needs no finding.
    expect([notMine, mine, mark?.visible]).toStrictEqual([false, true, false]);
  });

  it("give where the viewer's own fish is, for the camera to ride behind", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    const others = visitors.update(view([FISH], "someone-else"), 0, 0);
    const mine = visitors.update(view([FISH], FISH.id), 0, 0);

    expect(others).toBeNull();
    expect(mine?.y).toBeGreaterThan(0);
    expect(Number.isFinite(mine?.heading)).toBeTruthy();
  });

  it("are drawn as high as they have risen, nose up on the way and level after", () => {
    const rise = { at: NOW - 1000, from: 0, to: 5 };
    const look = view([FISH]);
    const low = placeVisitor(FISH, look, 0, 0);
    const rising = placeVisitor({ ...FISH, rise }, look, 0, 0);
    const sinking = { ...rise, from: 5, to: 0 };
    const down = placeVisitor({ ...FISH, rise: sinking }, look, 0, 0);
    const risen = { ...rise, at: 0 };
    const up = placeVisitor({ ...FISH, rise: risen }, look, 0, 0);

    expect(rising.lift - low.lift).toBeCloseTo(RISE_SPEED);
    expect(rising.climb).toBeGreaterThan(0.3);
    expect(down.climb).toBeLessThan(-0.3);
    expect(up.lift - low.lift).toBeCloseTo(5);
    expect(up.climb).toBeCloseTo(0);
  });

  it("slide round a whale that is where they are", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    const at = toGround(FISH.to);

    const whale = {
      at: [at.x, heightAt(FISH.to) + 1.1, at.z],
      heading: 0,
      long: 10,
      pitch: 0,
      roll: 0,
      stroke: 0,
    } as const;

    const frame = { elapsed: 0, looks: 0 };
    const own = view([FISH], FISH.id);
    const usual = visitors.update(own, 0, 0, frame);
    const moved = visitors.update(own, 0, 0, { ...frame, whales: [whale] });

    expect((usual?.y ?? 0) - (moved?.y ?? 0)).toBeGreaterThan(2);
  });

  it("never rise through the top of the water over the Shallows", () => {
    const high = { at: 0, from: HIGHEST, to: HIGHEST };

    const out = Array.from({ length: 60 * 40 }, (_, index) => ({
      x: PLACES.shallows.x - 300 + (index % 60) * 10,
      y: PLACES.shallows.y - 200 + Math.floor(index / 60) * 10,
    })).filter((at) => {
      const low = { ...FISH, from: at, to: at };
      const fish = { ...low, rise: high };
      const { lift } = placeVisitor(fish, view([fish]), 0, 0);
      const usual = placeVisitor(low, view([low]), 0, 0).lift;

      return seenOver(at) > 0 && lift > Math.max(usual, surfaceAt(-1) - 0.3);
    });

    expect(out).toStrictEqual([]);
  });

  it("come round to a new way a little at a time", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    const way = { ...FISH, setOff: NOW - 200, to: { x: 480, y: 300 } };
    const other = { ...way, to: { x: 380, y: 400 } };
    const frame = { elapsed: 0.016, looks: 0 };
    visitors.update(view([way], FISH.id), 0, 0, frame);
    const turned = visitors.update(view([other], FISH.id), 0.016, 0, frame);

    expect(turned?.heading).toBeGreaterThan(0);
    expect(turned?.heading).toBeLessThan(1);
  });

  it("draw the viewer's own where the helm has it, and nothing of it from its own eyes", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    const asked: FishAsk[] = [];

    const helm = createHelm((ask) => {
      asked.push(ask);
    });

    helm.push({ x: 0, y: 1 });

    const gold = { ...FISH, holder: { age: 1, kind: "manta" } } as const;
    const own = { ...view([gold], FISH.id), helm, riding: "eyes" } as const;
    visitors.update(own, 0, 0, { elapsed: 0.016, looks: Math.PI / 2 });

    const mark = visitors.group.children.find(
      (child) => child instanceof Mesh && child.geometry.type === "ConeGeometry"
    );

    const specks = visitors.group.children
      .filter((child): child is InstancedMesh => child instanceof InstancedMesh)
      .at(2);

    expect(asked).toHaveLength(1);
    expect(mark?.visible).toBeFalsy();
    expect(specks && showing(specks)).toBe(0);
  });

  it("show the pearl the viewer's own is near enough to see, on the sand", () => {
    const visitors = createVisitors(new MeshLambertMaterial());
    const at = { x: 400, y: 320 };

    const pearl = visitors.group.children.find(
      (child) => child.type === "Group"
    );

    visitors.update(view([FISH], FISH.id), 0, 0);
    const before = pearl?.visible;
    visitors.update({ ...view([FISH], FISH.id), pearl: at }, 1, 0);

    expect([before, pearl?.visible]).toStrictEqual([false, true]);
    expect(pearl?.position.y).toBeCloseTo(heightAt(at));
  });

  it("grow the viewer's own mark as the camera pulls back, to be found", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const mark = visitors.group.children.find(
      (child) => child instanceof Mesh && child.geometry.type === "ConeGeometry"
    );

    visitors.update(view([FISH], FISH.id), 0, 4);
    const near = mark?.scale.x;
    visitors.update(view([FISH], FISH.id), 0, 40);
    const far = mark?.scale.x;
    visitors.update(view([FISH], FISH.id), 0, 4000);

    expect([near, far, mark?.scale.x]).toStrictEqual([1, 5, 8]);
  });

  it("blow bubbles and leave sea glass that are seen while it lasts", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const [bubbles, glass] = visitors.group.children.filter(
      (child): child is InstancedMesh => child instanceof InstancedMesh
    );

    if (!(bubbles && glass)) {
      throw new Error("There are no bubbles or no sea glass.");
    }

    visitors.update(
      view([
        doing("bubbles", 0.3),
        doing("glass", 0.3, { id: "two" }),
        doing("loop", 0.3, { id: "three" }),
      ]),
      0,
      0
    );
    const blown = [showing(bubbles), showing(glass)];
    visitors.update(view([doing("bubbles", 1.2)]), 1, 0);

    expect(blown[0]).toBeGreaterThan(0);
    expect(blown[1]).toBe(1);
    expect([showing(bubbles), showing(glass)]).toStrictEqual([0, 0]);
  });

  it("draw a holder's fish as what it is, with more gold about an older one", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const specks = visitors.group.children
      .filter((child): child is InstancedMesh => child instanceof InstancedMesh)
      .at(2);

    if (!specks) {
      throw new Error("There is no gold.");
    }

    const gold = HOLDER_KINDS.map((kind, age) => {
      visitors.update(view([{ ...FISH, holder: { age, kind } }]), 1, 0);

      return showing(specks);
    });

    visitors.update(view([FISH]), 1, 0);

    expect(gold).toStrictEqual([3, 5, 7, 9]);
    expect(showing(specks)).toBe(0);
  });

  it("show no more of what they do than there is room for", () => {
    const visitors = createVisitors(new MeshLambertMaterial());

    const many = Array.from({ length: 12 }, (_, index) => [
      doing("bubbles", 0.3, { id: `b${index}` }),
      doing("glass", 0.3, { id: `g${index}` }),
    ]).flat();

    expect(() => {
      visitors.update(view(many), 0, 0);
    }).not.toThrow();
  });
});
