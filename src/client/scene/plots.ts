import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Vector3,
} from "three";
import type { Material } from "three";

/**
 * The reef cut into plots. What stands on the reef is built as a few big
 * forms, and a form is drawn whole or not at all: so all of the reef was
 * drawn in every frame, and again for the sun's shadows, however little of
 * it was in the picture. Cut into plots, each is left out by itself when it
 * is out of the picture, or out of reach of the shadows. Nothing looks any
 * different for it.
 */

/** How far across a plot is, in metres. */
export const PLOT = 24;

/**
 * How much further than its `sway` the wind can move a corner, at the most
 * (`wind.ts`). A plot is taken to reach that much further than it does at
 * rest, so that nothing blown into the picture is left out of it.
 */
const BLOWN_FURTHEST = 1.5;

/** A facet has three corners. */
const CORNERS = 3;

/** Plots are numbered across and down from a corner this many plots off. */
const OFFSET = 512;
const ACROSS = OFFSET * 2;

/** The number of the plot a spot on the sea floor is in. */
export const plotOf = (x: number, z: number): number =>
  (Math.floor(x / PLOT) + OFFSET) * ACROSS + Math.floor(z / PLOT) + OFFSET;

/** Puts something in with the rest of its plot. */
const sort = (plots: Map<number, number[]>, plot: number, it: number): void => {
  const held = plots.get(plot);

  if (held) {
    held.push(it);
  } else {
    plots.set(plot, [it]);
  }
};

/** How far the wind can move anything of a form, in metres. */
const blownFurthest = (form: BufferGeometry): number => {
  if (!form.hasAttribute("sway")) {
    return 0;
  }

  const sway = form.getAttribute("sway");
  let furthest = 0;

  for (let corner = 0; corner < sway.count; corner += 1) {
    furthest = Math.max(furthest, Math.abs(sway.getX(corner)));
  }

  return furthest * BLOWN_FURTHEST;
};

/**
 * Cuts a form into one for each plot, by where the middle of each facet is.
 * Everything known about a corner goes with it. `corners` is how many of the
 * form's corners to take, from the first, for a form whose last can be left
 * out.
 */
export const cutIntoPlots = (
  whole: BufferGeometry,
  corners = Number.POSITIVE_INFINITY
): BufferGeometry[] => {
  const position = whole.getAttribute("position");
  const taken = Math.min(position.count, corners);
  const plots = new Map<number, number[]>();

  for (let first = 0; first + CORNERS <= taken; first += CORNERS) {
    const x =
      (position.getX(first) +
        position.getX(first + 1) +
        position.getX(first + 2)) /
      CORNERS;

    const z =
      (position.getZ(first) +
        position.getZ(first + 1) +
        position.getZ(first + 2)) /
      CORNERS;

    sort(plots, plotOf(x, z), first);
  }

  return [...plots.values()].map((firsts) => {
    const cut = new BufferGeometry();

    for (const name of Object.keys(whole.attributes)) {
      const { array, itemSize } = whole.getAttribute(name);
      // How many numbers a facet has of this.
      const each = CORNERS * itemSize;
      const values = new Float32Array(firsts.length * each);
      let to = 0;

      for (const first of firsts) {
        const from = first * itemSize;

        for (let index = 0; index < each; index += 1) {
          values[to + index] = array[from + index] ?? 0;
        }

        to += each;
      }

      cut.setAttribute(name, new BufferAttribute(values, itemSize));
    }

    cut.computeBoundingSphere();

    if (cut.boundingSphere) {
      cut.boundingSphere.radius += blownFurthest(cut);
    }

    return cut;
  });
};

/**
 * Two forms as one, for two that are drawn with the same thing: a plot of
 * the one is then a single piece of work where it was two. The other has to
 * know of its corners all that the one does. Both are let go of.
 */
export const joined = (
  one: BufferGeometry,
  other: BufferGeometry
): BufferGeometry => {
  const whole = new BufferGeometry();

  for (const name of Object.keys(one.attributes)) {
    const first = one.getAttribute(name);
    const second = other.getAttribute(name);
    const values = new Float32Array(first.array.length + second.array.length);
    values.set(first.array);
    values.set(second.array, first.array.length);
    whole.setAttribute(name, new BufferAttribute(values, first.itemSize));
  }

  one.dispose();
  other.dispose();

  return whole;
};

export interface Standing {
  /** How many of the form's corners to stand, from the first. All, if left out. */
  corners?: number;
  /** What its shadow is drawn with, for a form that moves as it is drawn. */
  shade?: Material;
}

/**
 * Stands a form on the reef a plot at a time, each plot taking the sun's
 * shadows and throwing its own. The form itself is let go of.
 */
export const standInPlots = (
  whole: BufferGeometry,
  material: Material,
  { corners, shade }: Standing = {}
): Group => {
  const group = new Group();

  for (const cut of cutIntoPlots(whole, corners)) {
    const mesh = new Mesh(cut, material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;

    if (shade) {
      mesh.customDepthMaterial = shade;
    }

    group.add(mesh);
  }

  whole.dispose();

  return group;
};

/**
 * Sorts the many of one thing, such as the tufts of the sea grass, into one
 * lot for each plot, by where each of them is. Each lot is as the whole was,
 * and the whole is let go of.
 */
export const instancesIntoPlots = (whole: InstancedMesh): InstancedMesh[] => {
  const matrix = new Matrix4();
  const at = new Vector3();
  const colour = new Color();
  const plots = new Map<number, number[]>();

  for (let index = 0; index < whole.count; index += 1) {
    whole.getMatrixAt(index, matrix);
    at.setFromMatrixPosition(matrix);
    sort(plots, plotOf(at.x, at.z), index);
  }

  const blown = blownFurthest(whole.geometry);

  const lots = [...plots.values()].map((indices) => {
    const lot = new InstancedMesh(
      whole.geometry,
      whole.material,
      indices.length
    );

    for (const [place, index] of indices.entries()) {
      whole.getMatrixAt(index, matrix);
      lot.setMatrixAt(place, matrix);

      if (whole.instanceColor) {
        whole.getColorAt(index, colour);
        lot.setColorAt(place, colour);
      }
    }

    lot.receiveShadow = whole.receiveShadow;
    lot.castShadow = whole.castShadow;
    lot.computeBoundingSphere();

    if (lot.boundingSphere) {
      lot.boundingSphere.radius += blown;
    }

    return lot;
  });

  whole.dispose();

  return lots;
};
