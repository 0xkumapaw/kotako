import { describe, expect, it } from "bun:test";

import { MeshLambertMaterial, Raycaster, Texture, Vector3 } from "three";

import { createDen, createDisplay } from "../../src/client/scene/display.ts";
import { createGround } from "../../src/client/scene/ground.ts";
import type { Displayed } from "../../src/world/home.ts";
import { FIRST_HOME, MOUNTS, SPOTS } from "../../src/world/home.ts";

describe("what is set out in the Den and the Wreck", () => {
  it("finds the picture set out, however it is set up, and nothing where there is none", () => {
    const matte = new MeshLambertMaterial();
    const display = createDisplay(createGround(), matte, () => new Texture());
    expect(display.hit(new Raycaster())).toBeNull();

    for (const mount of [...MOUNTS, undefined]) {
      display.show([
        {
          height: 500,
          id: 42,
          mount,
          shows: "A kite.",
          spot: "bedside",
          title: "Kite",
          width: 500,
        },
      ]);
      display.group.updateMatrixWorld(true);
      const [stand] = display.group.children;

      if (stand) {
        const origin = stand.localToWorld(new Vector3(0, 0.61, 2));

        const direction = stand
          .localToWorld(new Vector3(0, 0.61, 0))
          .sub(origin)
          .normalize();

        expect(display.hit(new Raycaster(origin, direction))?.id).toBe(42);
        // Looking away from it, nothing is met.
        expect(
          display.hit(new Raycaster(origin, direction.clone().negate()))
        ).toBeNull();
      }
    }

    display.show([]);
    matte.dispose();
  });

  it("changes the weed and wears the Den without fetching the same pictures in the chest twice", () => {
    const matte = new MeshLambertMaterial();
    const loaded: number[] = [];
    const freed: number[] = [];

    const den = createDen(createGround(), matte, (id) => {
      const texture = new Texture();
      loaded.push(id);
      texture.addEventListener("dispose", () => {
        freed.push(id);
      });

      return texture;
    });

    const pieces = [
      { height: 120, id: 3, width: 200 },
      { height: 500, id: 2, width: 300 },
    ];

    den.show(FIRST_HOME, pieces);
    const first = den.group.children.at(-1);
    den.show({ ...FIRST_HOME }, pieces);
    expect(den.group.children.at(-1)).toBe(first);
    den.show(
      {
        ...FIRST_HOME,
        curtain: { colour: "gold", pattern: "woven" },
        rests: 140,
      },
      pieces
    );
    expect(den.group.children.at(-1)).not.toBe(first);
    expect(loaded).toStrictEqual([3, 2]);
    den.show(FIRST_HOME);
    expect(freed).toStrictEqual([3, 2]);
    den.dispose();
    matte.dispose();
  });

  it("keeps each stand up across snapshots, and lets go of the pictures that came down", () => {
    const loaded: number[] = [];
    const freed: number[] = [];
    const matte = new MeshLambertMaterial();

    const display = createDisplay(createGround(), matte, (id) => {
      loaded.push(id);
      const picture = new Texture();
      picture.addEventListener("dispose", () => {
        freed.push(id);
      });

      return picture;
    });

    const things = SPOTS.map((spot, id): Displayed => ({
      height: 800,
      id,
      shows: "A print.",
      spot,
      title: "A print",
      width: 600,
    }));

    display.show(things);
    display.show(things.toReversed());
    expect(loaded).toStrictEqual([0, 1, 2, 3]);
    expect(display.group.children).toHaveLength(4);

    const places = display.group.children.map(({ position }) =>
      position.toArray().join(",")
    );

    expect(new Set(places).size).toBe(4);

    display.show([
      {
        height: 300,
        id: 4,
        shows: "A square.",
        spot: "stern",
        title: "A new one",
        width: 300,
      },
    ]);
    expect(freed).toStrictEqual([0, 1, 2, 3]);
    expect(display.group.children).toHaveLength(1);
    display.show([]);
    expect(freed).toStrictEqual([0, 1, 2, 3, 4]);
    expect(display.group.children).toHaveLength(0);
    matte.dispose();
  });
});
