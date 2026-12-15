import { Eye } from "lucide-react";
import { useEffect, useRef } from "react";

import type { Room } from "../../world/home.ts";
import type { GalleryPage, MadeThing } from "../../world/pages.ts";
import {
  countMade,
  describeMade,
  describeSpot,
  describeStay,
} from "../gallery/words.ts";
import { usePage } from "../live/use-page.ts";
import { Note } from "../shell.tsx";
import { Intro, LINE, SMALL, Stamp } from "./page.tsx";
import workbench from "./stamps/workbench.webp?url";

const REFRESH_MS = 60_000;

/** The four photo corners that hold a picture to the page. */
const Corners = () => (
  <>
    <i aria-hidden="true" className="photo-corner top-0 left-0" />
    <i aria-hidden="true" className="photo-corner top-0 right-0 rotate-90" />
    <i aria-hidden="true" className="photo-corner bottom-0 left-0 -rotate-90" />
    <i
      aria-hidden="true"
      className="photo-corner right-0 bottom-0 rotate-180"
    />
  </>
);

interface ThingProps {
  thing: MadeThing;
  /** Whether it was chosen in the picture, to be brought into view. */
  selected: boolean;
}

const Thing = ({ thing, selected }: ThingProps) => {
  const entry = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (selected) {
      entry.current?.scrollIntoView({ block: "start" });
      entry.current?.focus({ preventScroll: true });
    }
  }, [selected]);

  return (
    <li
      aria-current={selected || undefined}
      className="focus-visible:outline-forest flex scroll-mt-4 flex-col gap-3 rounded-lg"
      ref={entry}
      tabIndex={-1}
    >
      <div className="relative p-1.5">
        <img
          alt=""
          className="bg-ink/8 h-auto w-full"
          height={thing.height}
          loading={selected ? "eager" : "lazy"}
          src={`/api/gallery/${thing.id}.png`}
          width={thing.width}
        />
        <Corners />
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-ink text-[1.1875rem]/[1.25] font-bold text-balance">
          {thing.title}
        </h3>
        <span className={`${SMALL} text-ink/70 tabular-nums`}>
          {describeStay(thing)}
        </span>
        <p className={`${SMALL} text-forest font-semibold`}>
          {describeSpot(thing)}
        </p>
        <p className={`${LINE} text-ink`}>{thing.shows}</p>
        <p className={`${SMALL} text-ink/70 tabular-nums`}>
          {describeMade(thing)}
        </p>
      </div>
    </li>
  );
};

interface MadeProps {
  page: GalleryPage;
  selected: number | null;
}

const Made = ({ page, selected }: MadeProps) =>
  page.things.length === 0 ? (
    <div className="flex flex-col gap-4 pt-1.5">
      <div className="relative mx-0.75 grid min-h-65 place-items-center px-4 pt-7.5 pb-4.5">
        <Stamp className="h-41 w-43.5" src={workbench} />
        <Corners />
      </div>
      <output className={`${LINE} text-ink/85 block text-center font-semibold`}>
        Kotako has not made anything yet.
      </output>
    </div>
  ) : (
    <div className="flex flex-col gap-5">
      <p className={`${SMALL} text-forest font-semibold tabular-nums`}>
        {countMade(page.total, page.things.length)}
      </p>
      <ul className="grid gap-y-10">
        {page.things.map((thing) => (
          <Thing
            key={thing.id}
            selected={thing.id === selected}
            thing={thing}
          />
        ))}
      </ul>
    </div>
  );

/** The two rooms a visitor can look round, with their names. */
const ROOMS: readonly (readonly [Room, string])[] = [
  ["den", "the Den"],
  ["wreck", "the Wreck"],
];

interface GalleryProps {
  /** The thing chosen in the picture, to be brought into view. */
  selected?: number | null;
  /** Where the page is, a visitor can go and look round a room. */
  onVisit?: (room: Room) => void;
}

/** Everything Kotako has made at the workbench, newest first. */
export const Gallery = ({ selected = null, onVisit }: GalleryProps) => {
  const loaded = usePage<GalleryPage>("/api/gallery", REFRESH_MS);

  return (
    <>
      <Intro stamp={null}>
        Now and then Kotako makes something at the workbench in the Wreck, out
        of whatever is lying about. Kotako decides what to make, and a model
        draws a picture of it from Kotako&rsquo;s words. Some things are set out
        in the Den or the Wreck, and the rest go in the chest.
      </Intro>
      {onVisit ? (
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          {ROOMS.map(([room, name]) => (
            <button
              className="text-forest border-forest/25 hover:bg-forest/10 focus-visible:outline-forest flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-sm font-bold"
              key={room}
              onClick={() => onVisit(room)}
              type="button"
            >
              <Eye aria-hidden="true" size={16} />
              Look round {name}
            </button>
          ))}
        </div>
      ) : null}
      {loaded.status === "loading" ? <Note>Looking&hellip;</Note> : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <Note>The reef could not be reached. Try again in a moment.</Note>
      ) : null}
      {loaded.status === "ready" ? (
        <Made page={loaded.data} selected={selected} />
      ) : null}
    </>
  );
};
