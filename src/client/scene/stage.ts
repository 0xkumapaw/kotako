import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshDepthMaterial,
  MeshLambertMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { BufferGeometry, Material } from "three";

import type { GiftOnMap } from "../../world/gifts.ts";
import { FIRST_HOME, wear } from "../../world/home.ts";
import type { Displayed, Room } from "../../world/home.ts";
import type { Point } from "../../world/map.ts";
import type { Resident } from "../../world/pages.ts";
import type { PlantOnReef } from "../../world/plants.ts";
import type { ViewerState } from "../../world/viewer.ts";
import type { Weather } from "../../world/weather.ts";
import type { Year } from "../../world/year.ts";
import { isRoom } from "../live/looked-at.ts";
import type { LookedAt } from "../live/looked-at.ts";
import { createAdrift } from "./adrift.ts";
import { createAnimals } from "./animals.ts";
import {
  CALF_BACK,
  WIDEST,
  createRig,
  fieldFor,
  sideAt,
  sideBehind,
  sideFacing,
  sideOver,
  EYE_LEVEL,
  TILT_NEAR,
} from "./camera.ts";
import type { Framing, Rig, Subject } from "./camera.ts";
import { createCaustics } from "./caustics.ts";
import { createClouds } from "./clouds.ts";
import { createCritters } from "./critters.ts";
import type { FaceName, Feeling } from "./face.ts";
import type { Ferry } from "./ferry.ts";
import { FISH_SEEN, createFish, createRovers } from "./fish.ts";
import { grassMaterial, growGrass } from "./grass.ts";
import { TIDE_REACH, createGround } from "./ground.ts";
import type { Ear } from "./hearing.ts";
import { METRES_PER_UNIT, toGround, toMap } from "./island.ts";
import { createForm, toGeometry } from "./kit.ts";
import type { Vec } from "./kit.ts";
import { createKotako } from "./kotako.ts";
import { SHED, TARP, hauntWatchedFrom } from "./layout.ts";
import { createLife } from "./life.ts";
import { lightAt, shaftsAt, underWater } from "./light.ts";
import type { Light, MoonFace } from "./light.ts";
import { approach, clamp, mix, turnBetween } from "./maths.ts";
import { LAMP_GLASS } from "./palette.ts";
import type { Rgb } from "./palette.ts";
import { createPicture } from "./picture.ts";
import type { Moment } from "./picture.ts";
import { PLANT_TILT, buildPlanted, viewOfPlant } from "./planted.ts";
import { instancesIntoPlots, joined, standInPlots } from "./plots.ts";
import { QUALITIES } from "./quality.ts";
import type { Tier } from "./quality.ts";
import { clearingsFor } from "./rovers.ts";
import { buildScenery } from "./scenery.ts";
import { createSizing } from "./sizing.ts";
import { createSky } from "./sky.ts";
import type { Staged } from "./staging.ts";
import { createSurface } from "./surface.ts";
import { buildTerrain } from "./terrain.ts";
import { createVisitors } from "./visitors.ts";
import type { Ridden, VisitorView } from "./visitors.ts";
import { keptClear } from "./whale-room.ts";
import { createWhales, whalesAt } from "./whale.ts";
import type { CalfPose, Whale } from "./whale.ts";
import { createWind } from "./wind.ts";

/**
 * The reef as a scene: the sea floor, the water over it, the one sun that
 * comes down through that water, and Kotako. It is built once, and then each
 * frame it is told what the world is like and draws it.
 *
 * Everything is under the sea, so there is no sky: what is far off is lost
 * in the water, which is the colour the light has left in it. The top of the
 * water is drawn only where it is near enough to see, over the Shallows,
 * where it stands higher and lower with the tide.
 */

/** Everything a frame needs to know about the world. */
export interface View {
  /** The hour on Kotako's clock. */
  hour: number;
  weather: Weather;
  kotako: Staged;
  /** How Kotako feels, which shows on its face. */
  feeling: Feeling;
  /** A face for Kotako to wear whatever else, or null for its own. */
  face: FaceName | null;
  /** Where the ferry is and which way it points, or null when there is none. */
  ferry: Ferry | null;
  /** What visitors have left that is on the island now. */
  gifts: readonly GiftOnMap[];
  /** What Kotako has set out in the Den and the Wreck. */
  display: readonly Displayed[] | undefined;
  /** How the Den is kept. */
  home: ViewerState["home"];
  /** What shows of the things on top in the chest. */
  chest: ViewerState["chest"];
  /** The room or the plant a visitor is looking at, or null to follow Kotako. */
  looked: LookedAt | null;
  /** How high the tide is, from -1 at the lowest there is to 1 at the highest. */
  tide: number;
  /** The moon as it is tonight. */
  moon: MoonFace;
  /** What holders have planted, where anything has been. */
  planted?: readonly PlantOnReef[];
  /** The fish visitors swim as, where there are any. */
  visitors?: VisitorView;
  /**
   * Where the whale's calf is among its waters, and what it is at. Left
   * out, it is at its mother's side.
   */
  calf?: CalfPose;
  /**
   * Whom the camera follows and whose thoughts are hung in the water: Kotako
   * unless it is the calf.
   */
  follows?: Resident;
  /**
   * Whether the visitor's system asks for less motion. What is alive moves
   * all the same, since that is what there is to see, and a Kotako that
   * slides along with its legs still looks broken. What is held is what
   * moves all over the picture only to give the place its air: nothing
   * sways in the wind, the heat does not shimmer, the stars do not twinkle
   * and the camera does not drift back by itself.
   */
  calm: boolean;
}

/** Where a point on the map shows in the picture. */
export interface Seen {
  /** How far across and down the picture it is, from 0 to 1. */
  x: number;
  y: number;
  /** Whether it is in front of the camera and inside the picture. */
  inView: boolean;
  /** Whether it is in front of the camera at all. */
  ahead: boolean;
  /** How far the camera is from what it is looking at, in metres. */
  distance: number;
}

export interface Stage {
  /**
   * Takes it that the canvas has come to be another size on screen. The
   * picture is matched to it as its next frame is drawn, and never in
   * between, as that would leave the canvas empty until then.
   */
  resize: () => void;
  /**
   * Draws so many pixels for each one a page is measured in, or as many as
   * the screen and the tier allow if that is fewer. It is so from the next
   * frame drawn.
   */
  sharpen: (sharpness: number) => void;
  /**
   * Finds what the frame last drawn costs to draw, in seconds, by drawing
   * it a few times over and waiting for the graphics card to finish. The
   * picture stops for as long as that takes, so it is not for every frame.
   */
  time: () => number;
  /**
   * Draws one frame. `seconds` drives everything that moves on its own, and
   * has to keep going: held still, it stops the walk and shuts Kotako's eyes
   * for as long as it is held. `elapsed` is how long it has been since the
   * last frame.
   */
  render: (view: View, seconds: number, elapsed: number) => void;
  /** The camera, for a visitor to move. */
  rig: Rig;
  /**
   * The id of the thing set out that is at a spot in the picture, given as
   * how far across and down it is, from 0 to 1, if nothing stands before it.
   */
  pieceAt: (x: number, y: number) => number | null;
  /** Where a point on the map showed in the last frame drawn. */
  see: (point: Point, lift?: number) => Seen;
  /**
   * Where the water just over the head of whoever is followed showed in the
   * last frame drawn: Kotako's, or the calf's.
   */
  overhead: () => Seen;
  /**
   * What is at a spot in the picture, given as how far across and down it
   * is, from 0 to 1: Kotako, or a point on the sea floor, or nothing.
   */
  pick: (x: number, y: number) => Picked | null;
  /** What the camera was trained on in the last frame drawn, and from how far. */
  ear: () => Ear;
  /**
   * Keeps so many pixels down the right of the picture clear of Kotako, for
   * something laid over it there, by moving the whole picture over.
   */
  makeRoom: (right: number) => void;
  /** Lets go of everything the scene holds on the graphics card. */
  dispose: () => void;
}

/** What a tap on the picture found. */
export type Picked = { kotako: true } | { kotako: false; at: Point };

/** How near the line of a tap Kotako has to be for it to be on Kotako, in metres. */
const KOTAKO_REACH = 0.9;

/** How high Kotako's middle is over where it stands, in metres. */
const KOTAKO_MIDDLE = 0.45;

/** How far out a tap is looked along for the sea floor, and in what steps, in metres. */
const PICK_FURTHEST = 220;
const PICK_STEP = 0.2;

/** How quickly the picture moves over to make room, each second. */
const MOVE_RATE = 7;

/** Where a thought is hung: this far ahead of Kotako's middle, and this high. */
const HEAD_AHEAD = 0.34;
const HEAD_CLEAR = 1.18;

/** How high over the calf's middle a thought of its is hung, in metres. */
const CALF_CLEAR = 1.5;

/** How far off the water starts to hide things, and where it hides them. */
const HAZE_FROM = 8;
const HAZE_FULL = 140;

/** The same, when the water is as thick with silt as it gets. */
const MIST_FROM = 3;
const MIST_FULL = 60;

/** How thick murky water is, as a share of the thickest there is. */
const MURK = 0.8;

/** How much stronger the shafts of light are for coming down through water. */
const SHAFTS_UNDER = 1.7;

/** How much the water makes what is seen through it waver, from 0 to 1. */
const WAVER = 0.22;

/** A light is this many times its colour to light a thing its own colour. */
const FULL = Math.PI;

/** How brightly a lamp lights what is near it, and how far its light goes. */
const LAMP_POWER = 14;
const LAMP_REACH = 14;

/**
 * How many times a frame is drawn to find what it costs. A card left idle
 * runs slowly to save power, so the first few only wake it, and the rest
 * are the ones timed.
 */
const WAKING = 3;
const TIMED = 5;
const MS_PER_SECOND = 1000;

/** The time, in seconds, as frames are given it. */
const clock = (): number => performance.now() / MS_PER_SECOND;

/** How far the sun stands off from what it lights, in metres. */
const SUN_DISTANCE = 300;

/** How quickly Kotako turns to face a new way. */
const TURN_RATE = 5;

/** How much the lens has to be out by, in degrees, to be set afresh. */
const LENS_MOVES = 0.05;

/** How far ahead and behind the ground is felt for its slope, in metres. */
const SLOPE_REACH = 0.4;

/**
 * A room looked round: how much wider than its roof the picture takes in,
 * in metres, how near and how far the camera may stand as a share of that
 * and in metres, and how far over the floor it looks.
 */
const ROOM_MARGIN = 0.55;
const ROOM_NEAREST = 1.4;
const ROOM_FURTHEST = 18;
const ROOM_LIFT = 0.19;

/**
 * Which side of Kotako the camera stands on: beside it, or over its shoulder
 * while it is stood writing to the whale's calf.
 */
const sideOf = ({ at, heading, kind, stance }: Staged): number =>
  kind === "with_calf" && stance !== "walking"
    ? sideOver(at, heading)
    : sideAt(at, heading, stance === "walking");

/** How far ahead of Kotako the animals Kotako is sat watching are, in metres. */
const watchedAhead = (staged: Staged, tide: number): number => {
  const watched =
    staged.kind === "watching" && staged.stance !== "walking"
      ? hauntWatchedFrom(staged.at, tide)
      : null;

  return watched
    ? Math.hypot(
        watched.haunt.at.x - staged.at.x,
        watched.haunt.at.y - staged.at.y
      ) * METRES_PER_UNIT
    : 0;
};

export const createStage = (
  canvas: HTMLCanvasElement,
  tier: Tier,
  year: Year
): Stage => {
  const quality = QUALITIES[tier];
  // A worked picture smooths its own edges, so the canvas need not.
  const renderer = new WebGLRenderer({ antialias: !quality.worked, canvas });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // The world can be drawn twice in a frame, and its shadows are the same
  // both times, so they are asked for once a frame by hand.
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const backdrop = new Color();
  scene.background = backdrop;
  const haze = new Fog(0xff_ff_ff, HAZE_FROM, HAZE_FULL);
  scene.fog = haze;

  const camera = new PerspectiveCamera(fieldFor(1), 1, 0.3, 6000);
  let rig = createRig();
  // The room a visitor is looking round, as it was last framed.
  let visiting: LookedAt | null = null;

  const ground = createGround();
  // No cloud is drawn from down here. They are kept for the shade they
  // throw, which drifts over the reef as the light does under a swell.
  const clouds = createClouds();
  const caustics = createCaustics();

  /** Has a material take what falls from above: shade, and the waves' light. */
  const under = <Kind extends Material>(material: Kind): Kind =>
    caustics.light(clouds.shade(material));

  const matte = under(new MeshLambertMaterial({ vertexColors: true }));
  const scenery = buildScenery(ground, year);

  // The sea floor and what stands on it are drawn a plot at a time, so that
  // what is out of the picture is left out of the work. The floor and the
  // stone on it are drawn with the same thing, and so as one.
  const terrain = standInPlots(
    joined(buildTerrain(ground), scenery.solid),
    matte
  );

  scene.add(terrain);

  const lit = new MeshLambertMaterial({
    emissive: new Color(...LAMP_GLASS),
    emissiveIntensity: 0,
    vertexColors: true,
  });

  // What holders have planted, which is set out again when there is more.
  const planted = new Mesh(toGeometry(createForm()), matte);
  planted.receiveShadow = true;
  planted.castShadow = true;
  planted.visible = false;
  scene.add(planted);
  let plants: View["planted"];

  const setOut = (next: View["planted"]): void => {
    if (next !== plants) {
      plants = next;
      planted.geometry.dispose();
      planted.geometry = toGeometry(buildPlanted(ground, next ?? []));
      planted.visible = next !== undefined && next.length > 0;
    }
  };

  const glass = new Mesh(scenery.glass, lit);

  const lamps = scenery.lamps.map(([x, y, z]) => {
    const lamp = new PointLight(new Color(...LAMP_GLASS), 0, LAMP_REACH, 2);
    lamp.position.set(x, y, z);

    return lamp;
  });

  // What floated is left out: nothing rides on a surface down here.
  scene.add(glass, ...lamps);

  // What grows is drawn apart from the rest, as it moves in the current, and
  // so does the shadow it throws.
  const wind = createWind();

  // A machine that cannot draw every shrub draws a share of them.
  const shrubs =
    scenery.growing.getAttribute("position").count - scenery.rooted;

  const growth = standInPlots(
    scenery.growing,
    wind.sway(under(new MeshLambertMaterial({ vertexColors: true }))),
    {
      corners: scenery.rooted + Math.floor((shrubs * quality.growth) / 3) * 3,
      shade: wind.sway(new MeshDepthMaterial()),
    }
  );

  const grass = growGrass(
    ground,
    wind.sway(under(grassMaterial())),
    quality.growth
  );

  // The flower heads are few and small, and are quicker drawn all at once
  // than sorted into plots.
  scene.add(growth, ...instancesIntoPlots(grass.tufts), grass.flowers);

  const life = createLife(ground, matte);
  scene.add(life.group);

  const critters = createCritters(ground, year.fry);
  scene.add(critters.group);
  const surface = createSurface();
  scene.add(surface.mesh);
  const adrift = createAdrift(ground);
  scene.add(adrift.group);

  const animals = createAnimals(ground, matte);
  scene.add(animals.group);

  const fish = createFish(
    clouds.shade(
      new MeshLambertMaterial({
        opacity: FISH_SEEN,
        transparent: true,
        vertexColors: true,
      })
    )
  );

  scene.add(fish.mesh);

  // The fish that rove over the reef itself, and the whale that goes by
  // over it, are solid things, lit as the reef is.
  const rovers = createRovers(matte, tier);
  const whales = createWhales(matte);
  scene.add(rovers.mesh, whales.mesh);

  const sky = createSky();
  scene.add(sky.group);

  const glow = new HemisphereLight(0xff_ff_ff, 0xff_ff_ff, FULL);
  const sun = new DirectionalLight(0xff_ff_ff, FULL);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadows, quality.shadows);
  sun.shadow.radius = 2.5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(glow, sun, sun.target);

  const kotako = createKotako(under);
  scene.add(kotako.group);

  const visitors = createVisitors(matte);
  scene.add(visitors.group);
  const tapped = new Raycaster();
  const tappedAt = new Vector2();
  const middle = new Vector3();
  const along = new Vector3();

  const picture = createPicture(renderer, scene, camera, quality);
  // How many pixels are asked for to each of the page's. To begin with, all
  // there are.
  let sharpest = Number.POSITIVE_INFINITY;
  const pixel = new Uint8Array(4);
  // What the last frame was drawn with, to draw it again.
  let last: Moment | null = null;
  let heading: number | null = null;

  let looking: Pick<Framing, "distance" | "looks" | "target"> = {
    distance: 0,
    looks: 0,
    target: [0, 0, 0],
  };

  /** Where the point held in `seen` shows in the picture. */
  const inPicture = (): Seen => {
    seen.project(camera);

    return {
      ahead: seen.z < 1,
      distance: looking.distance,
      inView: seen.z < 1 && Math.abs(seen.x) < 1 && Math.abs(seen.y) < 1,
      x: (seen.x + 1) / 2,
      y: (1 - seen.y) / 2,
    };
  };

  const seen = new Vector3();

  const sizing = createSizing();
  const viewport = { covered: 0, height: 0, width: 0 };

  /** Makes the picture afresh for a size, which empties the canvas. */
  const remake = (width: number, height: number): void => {
    const sharpness = Math.min(
      window.devicePixelRatio || 1,
      quality.sharpness,
      sharpest
    );

    renderer.setPixelRatio(sharpness);
    renderer.setSize(width, height, false);
    picture.resize(canvas.width, canvas.height, sharpness);
  };

  /**
   * Takes up the size the canvas has come to be, as a frame is about to be
   * drawn into it. The camera always looks at the size the canvas is, so a
   * picture that is being stretched for now still has nothing squashed.
   */
  const fit = (): void => {
    const fitting = sizing.due(clock());
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (fitting === "same" || width === 0 || height === 0) {
      return;
    }

    viewport.width = width;
    viewport.height = height;
    camera.aspect = width / height;
    camera.fov = fieldFor(camera.aspect);
    camera.updateProjectionMatrix();

    if (fitting === "remake") {
      remake(width, height);
    }
  };

  const light = (view: View, seconds: number): Light => {
    const now = underWater(lightAt(view.hour, view.weather, view.moon));
    glow.color.setRGB(...now.sky);
    glow.groundColor.setRGB(...now.bounce);
    sun.color.setRGB(...now.sun);
    sky.update(now, view.calm ? 0 : seconds);
    haze.color.setRGB(...now.horizon);

    // Murky water is thick to look through at any hour.
    const thick =
      view.weather === "murky" ? Math.max(now.mist, MURK) : now.mist;

    haze.near = mix(HAZE_FROM, MIST_FROM, thick);
    haze.far = mix(HAZE_FULL, MIST_FULL, thick);

    lit.emissiveIntensity = now.lamps * 1.1;

    for (const lamp of lamps) {
      lamp.intensity = now.lamps * LAMP_POWER;
      lamp.visible = now.lamps > 0;
    }

    backdrop.setRGB(...now.horizon);
    const [x, y, z] = now.towardsSun;
    sun.position.set(
      sun.target.position.x + x * SUN_DISTANCE,
      sun.target.position.y + y * SUN_DISTANCE,
      sun.target.position.z + z * SUN_DISTANCE
    );

    return now;
  };

  const placeKotako = (view: View, seconds: number, elapsed: number): void => {
    const spot = toGround(view.kotako.at);
    const worn = wear(view.home ?? FIRST_HOME);
    const y = ground.standingAt(spot.x, spot.z, worn);
    // The scene turns the other way round the upright from the map.
    const wanted = -view.kotako.heading;
    heading =
      heading === null || elapsed <= 0
        ? wanted
        : heading + turnBetween(heading, wanted) * approach(TURN_RATE, elapsed);

    const ahead = ground.standingAt(
      spot.x + Math.cos(heading) * SLOPE_REACH,
      spot.z - Math.sin(heading) * SLOPE_REACH,
      worn
    );

    const behind = ground.standingAt(
      spot.x - Math.cos(heading) * SLOPE_REACH,
      spot.z + Math.sin(heading) * SLOPE_REACH,
      worn
    );

    kotako.group.position.set(spot.x, y, spot.z);
    kotako.group.rotation.y = heading;
    kotako.update(
      {
        face: view.face,
        feeling: view.feeling,
        kind: view.kotako.kind,
        sea: view.weather,
        slope: (ahead - behind) / (SLOPE_REACH * 2),
        stance: view.kotako.stance,
      },
      seconds,
      elapsed
    );
  };

  // The calf as it was last drawn, and whether it is the one followed.
  let calf: Whale | null = null;
  let followed = false;

  /**
   * What the camera follows: Kotako, the whale's calf, or the viewer's own
   * fish it rides with.
   */
  const subjectOf = (view: View, ridden: Ridden | null): Subject => {
    const riding = view.visitors?.riding ?? null;

    if (riding !== null && ridden !== null) {
      return {
        heading: ridden.heading,
        kept: view.calm,
        riding: {
          back: ridden.back,
          nose: ridden.nose,
          steered: view.visitors?.helm?.steering() === true,
          view: riding,
        },
        side: sideBehind(ridden.heading),
        x: ridden.x,
        y: ridden.y,
        z: ridden.z,
      };
    }

    if (followed && calf !== null) {
      return {
        back: CALF_BACK,
        heading: calf.heading,
        kept: view.calm,
        side: sideFacing(calf.heading, calf.at),
        x: calf.at[0],
        y: calf.at[1],
        z: calf.at[2],
      };
    }

    const at = kotako.group.position;

    return {
      ahead: watchedAhead(view.kotako, view.tide),
      heading: view.kotako.heading,
      picture: viewport,
      side: sideOf(view.kotako),
      kept: view.calm,
      x: at.x,
      y: at.y,
      z: at.z,
    };
  };

  /**
   * The front of the Den or the Wreck, framed with a little room either
   * side even on a phone. A fresh rig is started for it, so that a look
   * round never moves the camera that follows Kotako.
   */
  const roomOf = (visited: Room, isNew: boolean): Subject => {
    const roof = visited === "den" ? TARP : SHED;

    if (isNew) {
      const span = roof.width * METRES_PER_UNIT + ROOM_MARGIN;

      const across = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;

      const distance = (roof.depth * METRES_PER_UNIT) / 2 + span / across;
      rig = createRig(clamp(distance, span * ROOM_NEAREST, ROOM_FURTHEST));
      rig.hold();
    }

    const centre = toGround(roof.at);

    return {
      side: Math.atan2(roof.front.y, roof.front.x),
      x: centre.x,
      y: ground.heightAt(centre.x, centre.z) + ROOM_LIFT,
      z: centre.z,
    };
  };

  /** Whether nothing that stands on the reef is between two points. */
  const isClear = (from: Vec, to: Vec): boolean => {
    along.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    tapped.far = along.length();
    tapped.set(middle.set(...from), along.normalize());
    const before = tapped.intersectObjects([terrain, growth, planted]);
    tapped.far = Number.POSITIVE_INFINITY;

    return before.length === 0;
  };

  // How something planted is looked at, which is settled as it is gone to.
  let shown: Subject | null = null;

  /** Something a holder planted, from a side nothing stands in the way of. */
  const showPlant = (plant: PlantOnReef): void => {
    const seenFrom = viewOfPlant(ground, plant, isClear);
    shown = null;

    if (seenFrom !== null) {
      const [x, y, z] = seenFrom.at;
      shown = { side: seenFrom.side, x, y: y - EYE_LEVEL, z };
      rig = createRig(seenFrom.back);
      rig.swing(0, PLANT_TILT - TILT_NEAR);
      rig.hold();
    }
  };

  /** What a visitor has gone to look at, if they have. */
  const lookedAt = ({ looked }: View): Subject | null => {
    const isNew = visiting !== looked;
    visiting = looked;

    if (isNew) {
      shown = null;
      rig = createRig();
    }

    if (looked === null) {
      return null;
    }

    if (isRoom(looked)) {
      return roomOf(looked, isNew);
    }

    if (isNew) {
      showPlant(looked);
    }

    return shown;
  };

  const frame = (
    view: View,
    elapsed: number,
    ridden: Ridden | null,
    about: readonly Whale[]
  ): void => {
    const framed = rig.frame(
      lookedAt(view) ?? subjectOf(view, ridden),
      elapsed,
      ground.heightAt,
      view.tide * TIDE_REACH
    );

    const riding = ridden === null ? null : (view.visitors?.riding ?? null);

    const framing =
      riding === null ? framed : keptClear(framed, about, riding === "eyes");

    const field = fieldFor(camera.aspect);
    const lens = Math.max(field, Math.min(WIDEST, field + framing.wider));

    if (Math.abs(camera.fov - lens) > LENS_MOVES) {
      camera.fov = lens;
      camera.updateProjectionMatrix();
    }

    camera.position.set(...framing.position);
    camera.lookAt(...framing.target);
    camera.updateMatrixWorld();
    looking = framing;
    sky.group.position.copy(camera.position);

    // The sun's shadows are kept sharp around whatever is being looked at.
    const reach = clamp(framing.distance * 1.5 + 14, 22, 200);
    sun.target.position.set(...framing.target);
    const shade = sun.shadow.camera;
    shade.left = -reach;
    shade.right = reach;
    shade.top = reach;
    shade.bottom = -reach;
    shade.near = 1;
    shade.far = SUN_DISTANCE * 2;
    shade.updateProjectionMatrix();
  };

  // How much room is wanted down the right.
  let room = 0;

  /**
   * Moves the picture over by half the room wanted, so that what was in the
   * middle is in the middle of what is left. Nothing changes size.
   */
  const moveOver = (elapsed: number): void => {
    const { covered, height, width } = viewport;
    const gap = room - covered;
    viewport.covered =
      Math.abs(gap) < 0.5 ? room : covered + gap * approach(MOVE_RATE, elapsed);

    if (viewport.covered === 0 || height === 0) {
      if (camera.view?.enabled) {
        camera.clearViewOffset();
      }

      return;
    }

    camera.setViewOffset(width, height, viewport.covered / 2, 0, width, height);
  };

  /** Puts the world, as it has been set out, on the screen. */
  const draw = (moment: Moment): void => {
    renderer.shadowMap.needsUpdate = true;
    picture.draw(moment);
  };

  /** Waits for the card. Reading a pixel back is the one thing that does. */
  const settle = (): void => {
    const gl = renderer.getContext();
    renderer.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  };

  return {
    dispose: () => {
      visitors.dispose();
      life.dispose();
      clouds.dispose();
      critters.dispose();
      adrift.dispose();
      picture.dispose();
      renderer.dispose();
      scene.traverse((thing) => {
        if (thing instanceof Mesh) {
          const geometry: BufferGeometry = thing.geometry;
          geometry.dispose();
        }
      });
    },
    makeRoom: (right) => {
      room = Math.max(0, right);
    },
    render: (view, seconds, elapsed) => {
      fit();
      moveOver(elapsed);
      placeKotako(view, seconds, elapsed);
      setOut(view.planted);

      const about = whalesAt(seconds, view.hour, view.calf);

      const ridden = view.visitors
        ? visitors.update(view.visitors, seconds, looking.distance, {
            elapsed,
            looks: looking.looks,
            whales: about,
          })
        : null;

      visitors.group.visible = view.visitors !== undefined;
      // The calf is set down before the camera is, which may be following it.
      calf = whales.update(seconds, view.hour, view.calf);
      followed = view.follows === "calf";
      frame(view, elapsed, ridden, about);
      const now = light(view, seconds);

      // How bright the day is, for what is not lit as the rest is.
      const bright: Rgb = [
        Math.min(1, now.sky[0] + now.sun[0] * 0.5),
        Math.min(1, now.sky[1] + now.sun[1] * 0.5),
        Math.min(1, now.sky[2] + now.sun[2] * 0.5),
      ];

      surface.update({
        light: bright,
        seconds: view.calm ? 0 : seconds,
        tide: view.tide,
      });
      critters.update({
        dark: now.lamps,
        day: now.day,
        light: bright,
        scale: canvas.height / (2 * Math.tan((camera.fov * Math.PI) / 360)),
        seconds,
        weather: view.weather,
      });
      adrift.update({
        camera: [camera.position.x, camera.position.y, camera.position.z],
        dark: now.lamps,
        light: now.horizon,
        scale: canvas.height / (2 * Math.tan((camera.fov * Math.PI) / 360)),
        seconds: view.calm ? 0 : seconds,
        weather: view.weather,
      });
      caustics.update({
        day: now.day,
        seconds: view.calm ? 0 : seconds,
        weather: view.weather,
      });
      clouds.update(
        {
          cameraHeight: camera.position.y,
          day: now.day,
          towardsSun: now.towardsSun,
          weather: view.weather,
        },
        elapsed
      );
      animals.update({
        dark: now.lamps,
        hour: view.hour,
        kotako: view.kotako,
        seconds,
      });
      fish.update(seconds, now.lamps, view.tide);
      rovers.update(
        seconds,
        clearingsFor(kotako.group.position.toArray(), camera.position.toArray())
      );

      wind.update(view.weather, seconds, elapsed, view.calm);
      life.update({ ...view, display: view.display ?? [] }, seconds);
      last = {
        heat: view.calm ? 0 : WAVER,
        seconds,
        shafts: Math.min(1, shaftsAt(view.hour, view.weather) * SHAFTS_UNDER),
        sun: now.sun,
        towardsSun: now.towardsSun,
      };
      draw(last);
    },
    overhead: () => {
      if (followed && calf !== null) {
        seen.set(calf.at[0], calf.at[1] + CALF_CLEAR, calf.at[2]);
      } else {
        kotako.group.localToWorld(seen.set(HEAD_AHEAD, HEAD_CLEAR, 0));
      }

      return inPicture();
    },
    pick: (x, y) => {
      tappedAt.set(x * 2 - 1, 1 - y * 2);
      tapped.setFromCamera(tappedAt, camera);
      const { ray } = tapped;
      middle
        .copy(kotako.group.position)
        .setY(kotako.group.position.y + KOTAKO_MIDDLE);

      if (ray.distanceToPoint(middle) < KOTAKO_REACH) {
        return { kotako: true };
      }

      // Out along the line of the tap until it is under the sea floor.
      for (let out = PICK_STEP; out < PICK_FURTHEST; out += PICK_STEP) {
        ray.at(out, along);

        if (along.y <= ground.heightAt(along.x, along.z)) {
          return { at: toMap(along.x, along.z), kotako: false };
        }
      }

      return null;
    },
    resize: () => {
      sizing.changed(clock());
    },
    get rig() {
      return rig;
    },
    pieceAt: (x, y) => {
      tappedAt.set(x * 2 - 1, 1 - y * 2);
      tapped.setFromCamera(tappedAt, camera);
      tapped.far = Number.POSITIVE_INFINITY;
      const hit = life.hit(tapped);

      if (!hit) {
        return null;
      }

      // Only what can be seen: not a thing behind a rock or behind Kotako.
      tapped.far = hit.distance;

      const before = tapped.intersectObjects([
        terrain,
        growth,
        planted,
        kotako.group,
      ]);

      tapped.far = Number.POSITIVE_INFINITY;

      return before.length === 0 ? hit.id : null;
    },
    sharpen: (sharpness) => {
      if (sharpness !== sharpest) {
        sharpest = sharpness;
        sizing.press();
      }
    },
    ear: () => ({
      at: toMap(looking.target[0] ?? 0, looking.target[2] ?? 0),
      back: looking.distance,
    }),
    see: (point, lift = 0) => {
      const spot = toGround(point);
      seen.set(spot.x, ground.heightAt(spot.x, spot.z) + lift, spot.z);

      return inPicture();
    },
    time: () => {
      if (!last) {
        return 0;
      }

      for (let turn = 0; turn < WAKING; turn += 1) {
        draw(last);
      }

      settle();
      const began = performance.now();

      for (let turn = 0; turn < TIMED; turn += 1) {
        draw(last);
      }

      settle();

      return (performance.now() - began) / TIMED / MS_PER_SECOND;
    },
  };
};
