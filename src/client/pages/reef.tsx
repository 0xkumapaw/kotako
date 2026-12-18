import { Share } from "lucide-react";
import { Suspense, lazy, useCallback, useMemo, useState } from "react";

import type { Calf } from "../../world/calf.ts";
import {
  advanceCalf,
  describeCalfDoing,
  describeCalfWaking,
} from "../../world/calf.ts";
import { dayPhase } from "../../world/clock.ts";
import type { Creature } from "../../world/creature.ts";
import { advanceCreature, dayNumber } from "../../world/creature.ts";
import {
  describeDoing,
  describeWaking,
  placeOf,
} from "../../world/describe.ts";
import { energyOf, moodOf } from "../../world/feelings.ts";
import { isGesture } from "../../world/fish.ts";
import type { FishAsk, VisitorFish } from "../../world/fish.ts";
import { waitingIn } from "../../world/gifts.ts";
import type { Room } from "../../world/home.ts";
import type { Point } from "../../world/map.ts";
import type { Needs } from "../../world/needs.ts";
import type { Resident } from "../../world/pages.ts";
import type { ViewerState } from "../../world/viewer.ts";
import { weatherAt } from "../../world/weather.ts";
import { Boundary } from "../hud/boundary.tsx";
import { ClimbKeys } from "../hud/climb-keys.tsx";
import { FishPad, FishSwitch } from "../hud/fish-keys.tsx";
import { Gauges } from "../hud/gauges.tsx";
import { InkFilters } from "../hud/ink.tsx";
import { InterfaceSwitch } from "../hud/interface-switch.tsx";
import { Menu } from "../hud/menu.tsx";
import { Panel } from "../hud/panel.tsx";
import { SoundNotice } from "../hud/sound-notice.tsx";
import { SoundSwitch } from "../hud/sound-switch.tsx";
import { Asleep, Doing, Time } from "../hud/status.tsx";
import { Stick } from "../hud/stick.tsx";
import { FOCUS, PANE, TIPPED } from "../hud/surface.ts";
import { Overhead } from "../hud/thought.tsx";
import type { Shown } from "../hud/thought.tsx";
import { Tip } from "../hud/tip.tsx";
import { PANEL_COVERS, useBeside } from "../hud/use-beside.ts";
import { useKeys } from "../hud/use-keys.ts";
import { usePanel } from "../hud/use-panel.ts";
import { useResting } from "../hud/use-resting.ts";
import { shownOf, useThought } from "../hud/use-thought.ts";
import { Welcome, useWelcome } from "../hud/welcome.tsx";
import { RESIDENT_NAMES, Who } from "../hud/who.tsx";
import type { PearlWord, You } from "../live/fish-messages.ts";
import { nameLookedAt, placeLookedAt } from "../live/looked-at.ts";
import type { LookedAt } from "../live/looked-at.ts";
import type { Holding } from "../live/use-holder.ts";
import { useKotako } from "../live/use-kotako.ts";
import { useNow } from "../live/use-now.ts";
import { usePlants } from "../live/use-plants.ts";
import { Brain } from "../panels/brain.tsx";
import { Diary } from "../panels/diary.tsx";
import { Gallery } from "../panels/gallery.tsx";
import { Gifts } from "../panels/gifts.tsx";
import { Memories } from "../panels/memories.tsx";
import type { PageProps } from "../panels/page.tsx";
import { Pocket } from "../panels/pocket.tsx";
import portrait from "../panels/stamps/kotako-portrait.webp?url";
import { Treasure } from "../panels/treasure.tsx";
import type { CardLine } from "../postcard/line.ts";
import { Postcard } from "../postcard/postcard.tsx";
import type { PanelId } from "../routes.ts";
import type { RideView } from "../scene/camera.ts";
import { createHelm } from "../scene/helm.ts";
import type { Climb, Helm, Push } from "../scene/helm.ts";
import type { Picked } from "../scene/stage.ts";
import { useTitle } from "../shell.tsx";
import { pop } from "../sound/sound.ts";

/**
 * The reef is drawn with a library big enough to be worth fetching apart
 * from the rest, so that the page's words are there first.
 */
const IslandScene = lazy(async () => {
  const scene = await import("../scene/island-scene.tsx");

  return { default: scene.IslandScene };
});

/** How often what is laid over the reef catches up with it, in real ms. */
const REFRESH_MS = 250;

/** A line on a pane of its own, for when something is up. */
const NOTICE = `px-4.5 py-2 text-center text-base/6 font-medium text-pretty [--pane-depth:0.88] [--pane-round:999px] sm:text-[0.9375rem]/6 ${PANE}`;

/**
 * How far up from the foot of the screen the row of ways reaches, which
 * is where whatever sits over it begins.
 */
const OVER_THE_BAR =
  "bottom-[calc(var(--edge-bottom)+--spacing(14.5))] sm:bottom-[calc(var(--edge-bottom)+--spacing(14))]";

const TITLES: Readonly<Record<PanelId, string>> = {
  brain: "Who Kotako is",
  diary: "Diary",
  gallery: "Gallery",
  gifts: "Gifts",
  memories: "Memories",
  pocket: "Kotako’s pocket",
  treasure: "Treasure",
};

/** The stamp printed beside a panel's name, for the one that has one. */
const STAMPS: Readonly<Partial<Record<PanelId, string>>> = {
  brain: portrait,
};

/**
 * What each page but the gallery is drawn by. Each is handed what the reef
 * knows of its coin, which only the page on the treasure looks at, and who
 * is being followed, which the diary opens at: the rest ask the server for
 * what they show. The gallery is handed what was chosen in the picture, and
 * a way to go and look round the rooms.
 */
const CONTENTS: Readonly<
  Record<Exclude<PanelId, "gallery">, (props: PageProps) => React.JSX.Element>
> = {
  brain: Brain,
  diary: Diary,
  gifts: Gifts,
  memories: Memories,
  pocket: Pocket,
  treasure: Treasure,
};

interface PanelPageProps extends PageProps {
  panel: PanelId;
  /** The thing chosen in the picture, for the gallery to bring into view. */
  selected: number | null;
  /** Goes to look round a room, from the gallery. */
  onVisit: (room: Room) => void;
}

/** What an open page shows: the gallery, or any other by what it is handed. */
const PanelPage = ({ panel, selected, onVisit, ...handed }: PanelPageProps) => {
  if (panel === "gallery") {
    return <Gallery onVisit={onVisit} selected={selected} />;
  }

  const Contents = CONTENTS[panel];

  return <Contents {...handed} />;
};

/**
 * The line a postcard would be of, of what is in the water over Kotako's
 * head: what it wrote, or else what it is thinking. Null when neither is
 * up, and for one that is fading.
 */
export const lineInWater = (
  said: Shown | null,
  thought: Shown | null,
  day: number
): CardLine | null => {
  if (said?.open === true) {
    return { day, text: said.text, written: true };
  }

  return thought?.open === true
    ? { day, text: thought.text, written: false }
    : null;
};

/** What the card says of whoever it is of. */
interface Carded {
  /** What it is doing, in the world's words. */
  doing: string;
  asleep: boolean;
  /** How long until it wakes, if it is asleep and that is known. */
  waking: string | null;
  mood: number;
  energy: number;
  needs: Needs;
}

/** Kotako, for the card. */
const cardOfKotako = (
  creature: Creature,
  now: number,
  clockScale: number
): Carded => ({
  asleep: creature.activity.kind === "sleeping",
  doing: describeDoing(creature.activity),
  energy: energyOf(creature),
  mood: moodOf(creature),
  needs: creature.needs,
  waking: describeWaking(creature.activity, now, clockScale),
});

/** The whale's calf, for the card. */
const cardOfCalf = (calf: Calf, now: number, clockScale: number): Carded => ({
  asleep: calf.doing.kind === "sleeping",
  doing: describeCalfDoing(calf.doing),
  energy: energyOf(calf),
  mood: moodOf(calf),
  needs: calf.needs,
  waking: describeCalfWaking(calf.doing, now, clockScale),
});

/**
 * Whom the page follows. It is Kotako unless the calf was asked for, on a
 * reef that has sent one.
 */
export const followedOn = (
  state: Pick<ViewerState, "calf"> | null,
  asked: Resident
): Resident => (state?.calf === undefined ? "kotako" : asked);

/** What hangs in the water over someone: what it thinks, and what it says. */
interface Lines {
  thought: Shown | null;
  said: Shown | null;
}

/**
 * Kotako's lines. A thought explains one activity, so it goes once that
 * activity is over, and what Kotako said goes with the thought of the turn
 * it was said on.
 */
const useKotakoLines = (state: ViewerState, creature: Creature): Lines => {
  const stillDoingIt =
    creature.activity.startedAt === state.creature.activity.startedAt;

  const thought = shownOf(
    useThought(state.thought, state.creature.activity.startedAt, stillDoingIt)
  );

  const said = shownOf(
    useThought(state.said?.text ?? null, state.said?.at ?? 0, stillDoingIt)
  );

  return { said, thought };
};

/** The calf's lines, which are up from one turn of its to the next. */
const useCalfLines = (calf: ViewerState["calf"]): Lines => {
  const thought = shownOf(
    useThought(calf?.thought ?? null, calf?.turnedAt ?? 0, true)
  );

  const said = shownOf(
    useThought(calf?.said?.text ?? null, calf?.said?.at ?? 0, true)
  );

  return { said, thought };
};

interface CardProps {
  /** Whose card it is. */
  who: Resident;
  /** Follows the other of the two. Null on a reef with only Kotako. */
  onFollow: ((who: Resident) => void) | null;
  carded: Carded;
  /** Makes a postcard of the line in the water. Null when there is none. */
  onCard: (() => void) | null;
  /** Opens the diary over the reef. Null while the diary is open. */
  onDiary: (() => void) | null;
  /** Whether a page is open, which on a narrow screen covers the card. */
  reading: boolean;
}

/**
 * The card, in the top corner: Kotako's name and the calf's, either of
 * which can be pressed to follow that one, and of whichever is followed
 * what it is doing and a line to each need and feeling. While a line of
 * Kotako's is in the water, a small key beside the names makes a postcard
 * of it. While the one followed sleeps it says when it will wake. It has no
 * portrait, as they are there to be seen. On a narrow screen an open page
 * covers it.
 */
const Card = ({
  who,
  onFollow,
  carded,
  onCard,
  onDiary,
  reading,
}: CardProps) => (
  <section
    aria-label={`How ${RESIDENT_NAMES[who]} is`}
    className={`rests-a-little fixed top-(--edge-top) left-(--edge-left) flex w-[calc(100vw-var(--edge-left)-var(--edge-right)-10rem)] flex-col gap-2.5 px-4.5 pt-3 pb-3.5 [--pane-round:1.4rem] max-sm:gap-2 max-sm:px-3.5 max-sm:pt-2 max-sm:pb-2.5 max-sm:[--pane-round:1.1rem] data-open:max-sm:hidden sm:w-76 ${PANE} ${TIPPED}`}
    data-open={reading ? "" : undefined}
  >
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {onFollow === null ? (
          <p className="font-display text-[1.3125rem]/6 font-bold max-sm:text-[1.0625rem]/5">
            Kotako
          </p>
        ) : (
          <Who follows={who} onFollow={onFollow} />
        )}
        <Doing text={carded.doing} />
      </div>
      {onCard === null ? null : (
        <div className="group relative shrink-0">
          <button
            aria-label="Make a postcard of this line"
            className={`hover:bg-foam/15 -mt-0.5 -mr-1.5 grid size-8 place-items-center rounded-full ${FOCUS}`}
            onClick={onCard}
            type="button"
          >
            <Share aria-hidden="true" className="stroke-foam size-4 stroke-2" />
          </button>
          <Tip side="below">Make a postcard</Tip>
        </div>
      )}
    </div>
    <Asleep asleep={carded.asleep} onDiary={onDiary} waking={carded.waking} />
    <Gauges energy={carded.energy} mood={carded.mood} needs={carded.needs} />
  </section>
);

interface WorldProps {
  state: ViewerState;
  /** Whom the card, the thoughts in the water and the camera are of. */
  follows: Resident;
  onFollow: (who: Resident) => void;
  connected: boolean;
  getNow: () => number;
  /** How much of the right of the screen a panel is covering, in pixels. */
  covered: number;
  /** Whether everything laid over the reef has been put away. */
  bare: boolean;
  /** Whether a page is open, which on a narrow screen covers the card. */
  reading: boolean;
  /** Opens the diary over the reef. Null while the diary is open. */
  onDiary: (() => void) | null;
  /**
   * Puts away the note for someone who has not been before. Null when the
   * note is not to show: it has been read, or a panel is open over it.
   */
  onMet: (() => void) | null;
  /**
   * The fish visitors swim as, and of this viewer's own, which it is, how
   * the camera rides with it, what steers it and the pearl it can see.
   */
  visitors: {
    fish: readonly VisitorFish[];
    yours: string | null;
    riding: RideView | null;
    helm: Helm;
    pearl: Point | null;
  };
  /** What a tap on the reef does, for a visitor who is a fish. */
  onTap: (picked: Picked) => void;
  /** Has the camera ride with the viewer's fish, or stop. */
  onRide: (view: RideView | null) => void;
  /** Pushes the viewer's fish one way or another. */
  onPush: (push: Push) => void;
  onClimb: (climb: Climb) => void;
  /** How their hunt for a pearl is going, if they are on one. */
  pearl: PearlWord | null;
  /** This viewer's fish, and a way to ask things of it. */
  you: You;
  ask: (ask: FishAsk) => void;
  /** Swimming as the fish a wallet's coins make of this viewer. */
  holding: Holding;
  /** What a visitor has gone to look at, or null to follow Kotako. */
  looked: LookedAt | null;
  /** Opens a thing set out in the picture on the gallery's page. */
  onPiece: (id: number) => void;
  /** Leaves it and goes back to following Kotako. */
  onReturn: () => void;
}

/** What hangs in the water over the head of whoever is followed, if anything. */
const overheadOf = (
  looked: LookedAt | null,
  { said, thought }: { said: Shown | null; thought: Shown | null },
  sung: boolean
): React.ReactNode => {
  // Gone to look at something, the camera is not on whoever is speaking.
  if (looked !== null || (thought === null && said === null)) {
    return null;
  }

  return <Overhead said={said} sung={sung} thought={thought} />;
};

interface BackProps {
  looked: LookedAt | null;
  onReturn: () => void;
}

/** The key that leaves what was gone to and follows Kotako again. */
const BackToKotako = ({ looked, onReturn }: BackProps) =>
  looked === null ? null : (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--edge-top)+--spacing(12.5))] z-10 flex justify-center px-(--edge-left) sm:top-(--edge-top)">
      <button
        className={`${NOTICE} ${FOCUS} pointer-events-auto`}
        onClick={onReturn}
        type="button"
      >
        <span className="font-bold">{nameLookedAt(looked)}</span>
        <span aria-hidden="true"> · </span>Back to Kotako
      </button>
    </div>
  );

interface FootProps extends Pick<
  WorldProps,
  | "ask"
  | "bare"
  | "connected"
  | "onMet"
  | "onClimb"
  | "onPush"
  | "onRide"
  | "pearl"
  | "reading"
  | "you"
> {
  holding: Holding | null;
  riding: RideView | null;
  /** Whether there is a fish for a thumb to steer. */
  steered: boolean;
}

/**
 * Over the foot of the screen, above the bar: the stick and the keys for a
 * visitor who is a fish, the note for a first visit, word that the sound is
 * off, and word of trouble, which is that touch with the reef has been lost.
 */
const Foot = ({
  ask,
  bare,
  connected,
  holding,
  onMet,
  onClimb,
  onPush,
  onRide,
  pearl,
  reading,
  riding,
  steered,
  you,
}: FootProps) => (
  <div
    className={`pointer-events-none fixed left-0 z-10 flex max-w-full flex-col items-start gap-3 px-(--edge-left) *:pointer-events-auto max-sm:right-0 max-sm:items-center ${OVER_THE_BAR}`}
  >
    {steered ? (
      // Only what is in it takes a touch: between the two is the reef.
      <div className="pointer-events-none! flex items-end gap-4 max-sm:w-full max-sm:justify-between">
        <Stick onPush={onPush} />
        <ClimbKeys onClimb={onClimb} />
      </div>
    ) : null}
    {bare || reading ? null : (
      <FishPad
        ask={ask}
        holding={holding}
        onRide={onRide}
        pearl={pearl}
        riding={riding}
        you={you}
      />
    )}
    {onMet === null ? null : <Welcome onClose={onMet} />}
    <SoundNotice />
    {connected ? null : (
      <output className={NOTICE}>
        Lost touch with the reef. Trying again.
      </output>
    )}
  </div>
);

/**
 * The reef filling the screen, with a little laid over it on thin panes of
 * the green of Kotako's prints: Kotako's card in the top corner, with what
 * it is doing and a line to each thing about how it is, the clock in the
 * other, and word of anything that is up over the foot of the screen. With that
 * put away, three things stay. One is what Kotako is thinking and saying,
 * which is Kotako's and not the page's. One is the word that touch with the
 * reef has been lost, since from then on the picture may not be what is so.
 * The last is word that the reef's sound is off, which nobody would
 * otherwise know to turn on.
 */
const World = ({
  state,
  follows,
  onFollow,
  connected,
  getNow,
  covered,
  bare,
  reading,
  onDiary,
  onMet,
  visitors,
  onTap,
  onRide,
  onClimb,
  onPush,
  pearl,
  you,
  ask,
  holding,
  looked,
  onPiece,
  onReturn,
}: WorldProps) => {
  const now = useNow(getNow, REFRESH_MS);
  const { creature } = advanceCreature(state.creature, now, state.seed);
  const planted = usePlants(state.planted);
  const lookedPlace = looked === null ? null : placeLookedAt(looked);

  const kotakoLines = useKotakoLines(state, creature);
  const calfLines = useCalfLines(state.calf);

  const calf =
    follows === "calf" && state.calf !== undefined
      ? advanceCalf(state.calf.calf, now).calf
      : null;

  const who = calf === null ? "kotako" : "calf";
  const lines = calf === null ? kotakoLines : calfLines;

  // A postcard is of the line that was up when it was asked for, and stays
  // that line's however long it is looked at. They are of Kotako's lines.
  const inWater =
    calf === null
      ? lineInWater(lines.said, lines.thought, dayNumber(creature, now))
      : null;

  const [card, setCard] = useState<CardLine | null>(null);

  // The fish is steered while nothing is open over the reef it swims on.
  const steered = you.id !== null && !reading && card === null;
  useKeys(steered, onPush, onClimb);

  return (
    <>
      <div className="fixed inset-0">
        <Suspense fallback={<div className="bg-sea size-full" />}>
          <IslandScene
            activePlace={lookedPlace ?? placeOf(creature.activity).id}
            covered={covered}
            getNow={getNow}
            follows={who}
            onPiece={onPiece}
            overhead={overheadOf(looked, lines, calf !== null)}
            onTap={onTap}
            planted={planted}
            looked={looked}
            state={state}
            visitors={visitors}
            whole
          />
        </Suspense>
      </div>
      <BackToKotako looked={looked} onReturn={onReturn} />
      {bare || looked !== null ? null : (
        <Card
          carded={
            calf === null
              ? cardOfKotako(creature, now, state.clockScale)
              : cardOfCalf(calf, now, state.clockScale)
          }
          onCard={
            inWater === null
              ? null
              : () => {
                  setCard(inWater);
                }
          }
          onDiary={onDiary}
          onFollow={state.calf === undefined ? null : onFollow}
          reading={reading}
          who={who}
        />
      )}
      {/*
        The clock, beside the round keys in the other top corner, which the
        page itself lays down. On a narrow screen it is under them, and an
        open page covers it.
      */}
      {bare ? null : (
        <div
          className="rests fixed top-[calc(var(--edge-top)+--spacing(12.5))] right-(--edge-right) z-10 data-open:max-sm:hidden sm:top-(--edge-top) sm:right-[calc(var(--edge-right)+--spacing(37))]"
          data-open={reading ? "" : undefined}
        >
          <Time
            now={now}
            phase={dayPhase(now)}
            weather={weatherAt(now, state.seed)}
          />
        </div>
      )}
      <Foot
        ask={ask}
        bare={bare}
        connected={connected}
        holding={state.coin === undefined ? null : holding}
        onMet={onMet}
        onClimb={onClimb}
        onPush={onPush}
        onRide={onRide}
        pearl={pearl}
        reading={reading}
        riding={visitors.riding}
        steered={steered}
        you={you}
      />
      {card === null ? null : (
        <Postcard
          line={card}
          onClose={() => {
            setCard(null);
          }}
        />
      )}
    </>
  );
};

/**
 * The mark the page wears while what is laid over the reef is drawn back:
 * once it has been left alone for a while, and not while a page is open,
 * which someone is reading.
 */
const restingMark = (resting: boolean, panel: PanelId | null): "" | undefined =>
  resting && panel === null ? "" : undefined;

/** How many gifts are on the doorstep, as far as is known yet. */
const inDoorstep = (state: ViewerState | null): number =>
  waitingIn(state?.gifts ?? []);

/**
 * What a tap on the reef does: a visitor who is a fish swims where they
 * tap, or after Kotako. For anyone else a tap is nothing.
 */
const swimOn =
  (ask: (ask: FishAsk) => void, yours: string | null) =>
  (picked: Picked): void => {
    if (yours !== null) {
      ask(picked.kotako ? { do: "follow" } : { do: "swim", to: picked.at });
    }
  };

interface IslandProps {
  /** The panel the address asked for, if it asked for one. */
  opened: PanelId | null;
}

/**
 * The viewer's own fish at their hand: how the camera rides with it, which
 * it can only while there is one, and the way to steer it. To steer it is to
 * want to see where it goes, so that has the camera ride behind it.
 */
const useOwnFish = (yours: string | null, ask: (ask: FishAsk) => void) => {
  const [view, setView] = useState<RideView | null>("behind");
  const helm = useMemo(() => createHelm(ask), [ask]);

  // Steering the fish has the camera go with it.
  const goWith = useCallback((): void => {
    if (helm.steering()) {
      setView((was) => was ?? "behind");
    }
  }, [helm]);

  const onPush = useCallback(
    (push: Push): void => {
      helm.push(push);
      goWith();
    },
    [goWith, helm]
  );

  const onClimb = useCallback(
    (climb: Climb): void => {
      helm.climb(climb);
      goWith();
    },
    [goWith, helm]
  );

  // Anything else that sends the fish somewhere has it out of the hand.
  const askOf = useCallback(
    (asked: FishAsk): void => {
      if (!isGesture(asked.do)) {
        helm.release();
      }

      ask(asked);
    },
    [ask, helm]
  );

  return {
    ask: askOf,
    helm,
    onClimb,
    onPush,
    onRide: setView,
    riding: yours === null ? null : view,
  };
};

/**
 * The reef, with Kotako on it, as it is right now. It is the whole page:
 * everything else there is to see opens over it.
 */
export const Reef = ({ opened }: IslandProps) => {
  const live = useKotako();
  const { connected, fish, getNow, holding, pearl, state, you } = live;
  const own = useOwnFish(you.id, live.ask);
  const { ask, helm, onClimb, onPush, onRide, riding } = own;

  const visitors = useMemo(
    () => ({ fish, helm, pearl: pearl?.at ?? null, riding, yours: you.id }),
    [fish, helm, pearl, riding, you.id]
  );

  const onTap = useMemo(() => swimOn(ask, you.id), [ask, you.id]);

  const [panel, show] = usePanel(opened);
  const [asked, setAsked] = useState<Resident>("kotako");
  const follows = followedOn(state, asked);
  // What a visitor has gone to look at, and a thing chosen in the picture.
  const [looked, setLooked] = useState<LookedAt | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  // Opening a panel and shutting one each make their own little pop.
  const open = useCallback(
    (next: PanelId | null): void => {
      setSelected(null);
      pop(next !== null);
      show(next);
    },
    [show]
  );

  // Gone to look at something, the page that showed the way is put away.
  const look = useCallback(
    (next: LookedAt): void => {
      setLooked(next);
      open(null);
    },
    [open]
  );

  const beside = useBeside();
  const [unmet, meet] = useWelcome();

  // A narrow screen has room for the reef or for what is laid over it,
  // and not for both, so it begins with only the reef. An open page brings
  // the rest back, to be read by.
  const [hidden, setHidden] = useState(!beside);
  const bare = hidden && panel === null;

  const resting = useResting();

  // A narrow screen has no note for a first visit: there it covered Kotako,
  // whom the visitor had come to see.
  const noted = unmet && beside && panel === null && !bare && looked === null;

  useTitle(panel === null ? null : TITLES[panel]);

  return (
    <div
      className="text-ink isolate"
      data-resting={restingMark(resting, panel)}
    >
      <h1 className="sr-only">Kotako&rsquo;s World</h1>
      <InkFilters />
      {state === null ? (
        <div className="bg-sea fixed inset-0 grid place-items-center p-6">
          <output className={NOTICE}>Looking for Kotako&hellip;</output>
        </div>
      ) : (
        <World
          bare={bare}
          connected={connected}
          covered={panel !== null && beside ? PANEL_COVERS : 0}
          follows={follows}
          getNow={getNow}
          onFollow={setAsked}
          onDiary={
            panel === "diary"
              ? null
              : () => {
                  open("diary");
                }
          }
          ask={ask}
          holding={holding}
          onMet={noted ? meet : null}
          onClimb={onClimb}
          onPush={onPush}
          onRide={onRide}
          pearl={pearl}
          onTap={onTap}
          onPiece={(id) => {
            if (panel !== "gallery") {
              open("gallery");
            }

            setSelected(id);
          }}
          onReturn={() => {
            setLooked(null);
          }}
          reading={panel !== null}
          looked={looked}
          state={state}
          visitors={visitors}
          you={you}
        />
      )}
      {/*
        The row of ways to the pages, along the foot of the screen. It stays
        where it is when a page opens, which stops short of it.
      */}
      {bare ? null : (
        <div
          className={`rests pointer-events-none fixed inset-x-0 bottom-(--edge-bottom) flex justify-center px-(--edge-left) *:pointer-events-auto ${TIPPED}`}
        >
          <Menu
            coin={state?.coin !== undefined}
            onOpen={open}
            pocket={state?.pocket === true}
            open={panel}
            waiting={inDoorstep(state)}
          />
        </div>
      )}
      {/*
        The round keys, in the top corner: being a fish, the reef's sound, and the one
        that puts everything else away, which is last and does not move when
        it is pressed, so that it can be pressed again.
      */}
      <div
        className={`rests fixed top-(--edge-top) right-(--edge-right) flex items-center gap-2 ${TIPPED}`}
      >
        {bare ? null : (
          <>
            <FishSwitch ask={ask} connected={connected} you={you} />
            <SoundSwitch />
          </>
        )}
        <InterfaceSwitch
          bare={bare}
          onSwitch={() => {
            if (bare) {
              setHidden(false);

              return;
            }

            setHidden(true);

            if (panel !== null) {
              open(null);
            }
          }}
        />
      </div>
      {panel === null ? null : (
        <Panel
          onClose={() => {
            open(null);
          }}
          stamp={STAMPS[panel] ?? null}
          title={TITLES[panel]}
        >
          {/* A new one for each page, so that one page's trouble is not the next's. */}
          <Boundary key={panel}>
            <PanelPage
              coin={state?.coin ?? null}
              onLook={look}
              onVisit={look}
              panel={panel}
              selected={selected}
              who={follows}
            />
          </Boundary>
        </Panel>
      )}
    </div>
  );
};
