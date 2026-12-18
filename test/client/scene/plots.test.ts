import { describe, expect, it } from "bun:test";

import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  Vector3,
} from "three";

import { growGrass } from "../../../src/client/scene/grass.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import {
  PLOT,
  cutIntoPlots,
  instancesIntoPlots,
  joined,
  plotOf,
  standInPlots,
} from "../../../src/client/scene/plots.ts";
import { buildTerrain } from "../../../src/client/scene/terrain.ts";

/** How much further than its sway the wind can move a corner, at the most. */
const BLOWN_FURTHEST = 1.5;

/** A small facet lying flat on the sea floor, with its middle at a spot. */
const facetAt = (x: number, z: number): number[] => [
  x - 0.3,
  0,
  z - 0.3,
  x + 0.3,
  0,
  z - 0.3,
  x,
  0,
  z + 0.6,
];

/** A form of one facet at each spot, each a shade of its own. */
const formOf = (
  spots: readonly (readonly [number, number])[],
  sways?: readonly number[]
): BufferGeometry => {
  const form = new BufferGeometry();

  form.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array(spots.flatMap(([x, z]) => facetAt(x, z))),
      3
    )
  );

  form.setAttribute(
    "color",
    new BufferAttribute(
      new Float32Array(
        spots.flatMap((_spot, index) =>
          Array.from({ length: 9 }, () => index / 10)
        )
      ),
      3
    )
  );

  if (sways) {
    form.setAttribute("sway", new BufferAttribute(new Float32Array(sways), 1));
  }

  return form;
};

/** The middle of each facet of a form, and the shade it is. */
const facetsOf = (form: BufferGeometry): { at: string; shade: number }[] => {
  const position = form.getAttribute("position");
  const colour = form.getAttribute("color");
  const facets: { at: string; shade: number }[] = [];

  for (let first = 0; first < position.count; first += 3) {
    const x =
      (position.getX(first) +
        position.getX(first + 1) +
        position.getX(first + 2)) /
      3;

    const z =
      (position.getZ(first) +
        position.getZ(first + 1) +
        position.getZ(first + 2)) /
      3;

    facets.push({
      at: `${x.toFixed(2)} ${z.toFixed(2)}`,
      shade: Number(colour.getX(first).toFixed(2)),
    });
  }

  return facets;
};

/** How many facets a form has. */
const countOf = (form: BufferGeometry): number =>
  form.getAttribute("position").count / 3;

/** Something that says when it is let go of. */
interface Held {
  addEventListener: (type: "dispose", heard: () => void) => void;
}

/** Whether a form was let go of by what was done in `doing`. */
const letGoBy = (form: Held, doing: () => void): boolean => {
  let gone = false;

  form.addEventListener("dispose", () => {
    gone = true;
  });

  doing();

  return gone;
};

/** Many of a small box, one at each spot, each a shade of its own if asked. */
const manyAt = (
  spots: readonly (readonly [number, number])[],
  shaded: boolean,
  sway = 0
): InstancedMesh => {
  const box = new BoxGeometry(1, 1, 1);

  if (sway > 0) {
    const corners = box.getAttribute("position").count;

    box.setAttribute(
      "sway",
      new BufferAttribute(new Float32Array(corners).fill(sway), 1)
    );
  }

  const many = new InstancedMesh(box, new MeshBasicMaterial(), spots.length);
  const matrix = new Matrix4();

  for (const [index, [x, z]] of spots.entries()) {
    many.setMatrixAt(index, matrix.makeTranslation(x, index, z));

    if (shaded) {
      many.setColorAt(index, new Color(index / 10, 0, 0));
    }
  }

  return many;
};

/** Where each of a lot is, and its shade where it has one. */
const placedIn = (lot: InstancedMesh): { at: string; shade: number }[] => {
  const matrix = new Matrix4();
  const at = new Vector3();
  const colour = new Color();
  const placed: { at: string; shade: number }[] = [];

  for (let index = 0; index < lot.count; index += 1) {
    lot.getMatrixAt(index, matrix);
    at.setFromMatrixPosition(matrix);

    if (lot.instanceColor) {
      lot.getColorAt(index, colour);
    }

    placed.push({
      at: `${at.x} ${at.y} ${at.z}`,
      shade: Number(colour.r.toFixed(2)),
    });
  }

  return placed;
};

describe("the plots of the reef", () => {
  it("puts spots a plot across apart in plots of their own", () => {
    expect(plotOf(1, 1)).toBe(plotOf(PLOT - 1, PLOT - 1));
    expect(plotOf(1, 1)).not.toBe(plotOf(PLOT + 1, 1));
    expect(plotOf(1, 1)).not.toBe(plotOf(1, PLOT + 1));
    expect(plotOf(1, 1)).not.toBe(plotOf(-1, 1));
    expect(plotOf(1, 1)).not.toBe(plotOf(1, -1));
    expect(plotOf(-1, -1)).toBe(plotOf(1 - PLOT, 1 - PLOT));
  });

  it("gives no two plots of a reef many times this one's size the same number", () => {
    const numbers = new Set<number>();

    for (let across = -40; across < 40; across += 1) {
      for (let down = -40; down < 40; down += 1) {
        numbers.add(plotOf((across + 0.5) * PLOT, (down + 0.5) * PLOT));
      }
    }

    expect(numbers.size).toBe(80 * 80);
  });
});

describe("a form cut into plots", () => {
  const spots = [
    [2, 2],
    [PLOT + 2, 2],
    [5, 7],
    [-3, PLOT * 2 + 1],
    [PLOT + 9, 4],
    [9, 9],
  ] as const;

  it("makes one form for each plot that has any of it", () => {
    const cuts = cutIntoPlots(formOf(spots));

    expect(cuts.map(countOf).toSorted()).toEqual([1, 2, 3]);
  });

  it("keeps every facet, each with the shade it had", () => {
    const whole = formOf(spots);
    const cuts = cutIntoPlots(whole);

    const kept = cuts
      .flatMap(facetsOf)
      .toSorted((one, other) => one.shade - other.shade);

    expect(kept).toEqual(facetsOf(whole));
  });

  it("keeps the facets of a plot together", () => {
    for (const cut of cutIntoPlots(formOf(spots))) {
      const position = cut.getAttribute("position");
      const plots = new Set<number>();

      for (let first = 0; first < position.count; first += 3) {
        plots.add(plotOf(position.getX(first + 2), position.getZ(first)));
      }

      expect(plots.size).toBe(1);
    }
  });

  it("takes only as many corners as it is asked to, from the first", () => {
    const cuts = cutIntoPlots(formOf(spots), 9);

    expect(cuts.flatMap(facetsOf).map(({ shade }) => shade)).toEqual([
      0, 0.2, 0.1,
    ]);
  });

  it("takes every corner of a form that has fewer than it is asked for", () => {
    const cuts = cutIntoPlots(formOf(spots), 9000);

    expect(cuts.map(countOf).reduce((sum, count) => sum + count, 0)).toBe(
      spots.length
    );
  });

  it("knows how far each plot's part of it reaches", () => {
    const [cut] = cutIntoPlots(formOf([[2, 2]]));

    expect(cut?.boundingSphere?.center.x).toBeCloseTo(2, 5);
    expect(cut?.boundingSphere?.center.z).toBeCloseTo(2.15, 5);
    expect(cut?.boundingSphere?.radius).toBeCloseTo(0.541, 2);
  });

  it("takes what the wind can move to reach as far as the wind can move it", () => {
    const [still] = cutIntoPlots(formOf([[2, 2]]));
    const [blown] = cutIntoPlots(formOf([[2, 2]], [0, 0.2, -0.4]));
    const reach = (still?.boundingSphere?.radius ?? 0) + 0.4 * BLOWN_FURTHEST;

    expect(blown?.boundingSphere?.radius).toBeCloseTo(reach, 5);
    expect(blown?.getAttribute("sway").array).toEqual(
      new Float32Array([0, 0.2, -0.4])
    );
  });

  it("cuts the sea floor into plots and loses none of it", () => {
    const whole = buildTerrain(createGround());
    const cuts = cutIntoPlots(whole);

    expect(cuts.length).toBeGreaterThan(40);
    expect(cuts.map(countOf).reduce((sum, count) => sum + count, 0)).toBe(
      countOf(whole)
    );

    // No plot's part reaches much further than a plot does.
    for (const cut of cuts) {
      expect(cut.boundingSphere?.radius).toBeLessThan(PLOT);
    }
  });
});

describe("two forms as one", () => {
  const one = [
    [2, 2],
    [PLOT + 2, 2],
  ] as const;

  const other = [[5, 7]] as const;

  it("has every facet of both, the first form's first", () => {
    const whole = joined(
      formOf(one, [0.1, 0.2, 0.3, 0, 0, 0]),
      formOf(other, [0.4, 0.5, 0.6])
    );

    expect(facetsOf(whole).map(({ at }) => at)).toEqual([
      "2.00 2.00",
      `${(PLOT + 2).toFixed(2)} 2.00`,
      "5.00 7.00",
    ]);
    expect(
      [...whole.getAttribute("sway").array].map((sway) =>
        Number(sway.toFixed(1))
      )
    ).toEqual([0.1, 0.2, 0.3, 0, 0, 0, 0.4, 0.5, 0.6]);
    expect(whole.getAttribute("color").itemSize).toBe(3);
  });

  it("lets go of both", () => {
    const first = formOf(one);
    const second = formOf(other);
    let gone = false;

    expect(
      letGoBy(first, () => {
        gone = letGoBy(second, () => {
          joined(first, second);
        });
      })
    ).toBe(true);
    expect(gone).toBe(true);
  });

  it("is cut into plots as one form is", () => {
    const cuts = cutIntoPlots(joined(formOf(one), formOf(other)));

    expect(cuts.map(countOf).toSorted()).toEqual([1, 2]);
  });
});

describe("a form stood on the reef in plots", () => {
  const spots = [
    [2, 2],
    [PLOT + 2, 2],
    [5, 7],
  ] as const;

  it("stands a mesh for each plot, which takes shadows and throws them", () => {
    const material = new MeshBasicMaterial();
    const group = standInPlots(formOf(spots), material);

    expect(group.children).toHaveLength(2);

    for (const child of group.children) {
      expect(child).toBeInstanceOf(Mesh);
      expect(child.castShadow).toBe(true);
      expect(child.receiveShadow).toBe(true);
      expect(child.customDepthMaterial).toBeUndefined();
      expect(child instanceof Mesh && child.material).toBe(material);
    }
  });

  it("draws the shadow of a form that moves with what it is given", () => {
    const shade = new MeshDepthMaterial();

    const group = standInPlots(formOf(spots), new MeshBasicMaterial(), {
      shade,
    });

    expect(group.children.map((child) => child.customDepthMaterial)).toEqual([
      shade,
      shade,
    ]);
  });

  it("stands only as many corners as it is asked to", () => {
    const group = standInPlots(formOf(spots), new MeshBasicMaterial(), {
      corners: 3,
    });

    expect(group.children).toHaveLength(1);
  });

  it("lets go of the form it was given", () => {
    const whole = formOf(spots);

    expect(
      letGoBy(whole, () => {
        standInPlots(whole, new MeshBasicMaterial());
      })
    ).toBe(true);
  });
});

describe("the many of a thing sorted into plots", () => {
  const spots = [
    [2, 2],
    [PLOT + 2, 2],
    [5, 7],
    [-3, PLOT * 2 + 1],
    [PLOT + 9, 4],
    [9, 9],
  ] as const;

  it("makes a lot for each plot that has any", () => {
    const lots = instancesIntoPlots(manyAt(spots, true));

    expect(lots.map((lot) => lot.count).toSorted()).toEqual([1, 2, 3]);
  });

  it("keeps each where it was, and the shade it was", () => {
    const whole = manyAt(spots, true);
    const before = placedIn(whole);

    const after = instancesIntoPlots(whole)
      .flatMap(placedIn)
      .toSorted((one, other) => one.shade - other.shade);

    expect(after).toEqual(before);
  });

  it("gives no shades to lots of a thing that had none", () => {
    const lots = instancesIntoPlots(manyAt(spots, false));

    expect(lots.map((lot) => lot.instanceColor)).toEqual([null, null, null]);
    expect(lots.flatMap(placedIn)).toHaveLength(spots.length);
  });

  it("draws each lot with what the whole was drawn with", () => {
    const whole = manyAt(spots, true);
    whole.receiveShadow = true;
    const lots = instancesIntoPlots(whole);

    for (const lot of lots) {
      expect(lot.geometry).toBe(whole.geometry);
      expect(lot.material).toBe(whole.material);
      expect(lot.receiveShadow).toBe(true);
      expect(lot.castShadow).toBe(false);
    }
  });

  it("knows how far each lot reaches, and the wind with it", () => {
    const [still] = instancesIntoPlots(manyAt([[2, 2]], true));
    const [blown] = instancesIntoPlots(manyAt([[2, 2]], true, 0.3));
    const reach = (still?.boundingSphere?.radius ?? 0) + 0.3 * BLOWN_FURTHEST;

    expect(still?.boundingSphere?.center.x).toBeCloseTo(2, 5);
    expect(still?.boundingSphere?.radius).toBeCloseTo(Math.sqrt(0.75), 5);
    expect(blown?.boundingSphere?.radius).toBeCloseTo(reach, 5);
  });

  it("lets go of the whole", () => {
    const whole = manyAt(spots, true);

    expect(
      letGoBy(whole, () => {
        instancesIntoPlots(whole);
      })
    ).toBe(true);
  });

  it("sorts the sea grass into plots and loses none of it", () => {
    const grass = growGrass(createGround(), new MeshBasicMaterial(), 0.3);
    const tufts = grass.tufts.count;
    const lots = instancesIntoPlots(grass.tufts);

    expect(lots.length).toBeGreaterThan(10);
    expect(lots.reduce((sum, lot) => sum + lot.count, 0)).toBe(tufts);

    for (const lot of lots) {
      expect(lot.boundingSphere?.radius).toBeLessThan(PLOT);
    }
  });
});
