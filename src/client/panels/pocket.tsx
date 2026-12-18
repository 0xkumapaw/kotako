import type {
  HeldShell,
  PocketPage,
  PocketTrade,
  ShellNamed,
} from "../../world/pages.ts";
import { describeSol, shellAddress } from "../gifts/words.ts";
import { usePage } from "../live/use-page.ts";
import { Note } from "../shell.tsx";
import { Count, Heading, Intro, Rule, SMALL } from "./page.tsx";

/** How often the page asks how the pocket is doing, in real milliseconds. */
const POCKET_MS = 60_000;

/** Where anyone can look a coin up for themselves. */
const EXPLORER = "https://solscan.io/token";

const PERCENT = 100;

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const WHEN = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "short",
  timeZone: "UTC",
});

/** A moment as the page writes it, which is the moment it was in UTC. */
export const whenOf = (at: number): string => `${WHEN.format(at)} UTC`;

/** Some SOL over or under, with its sign: `+0.25 SOL`. */
export const overOf = (sol: number): string =>
  `${sol < 0 ? "\u2212" : "+"}${describeSol(Math.abs(sol))}`;

/** How far one amount is over or under another, in percent, with its sign. */
export const changeOf = (now: number, was: number): string => {
  const change = was > 0 ? ((now - was) / was) * PERCENT : 0;

  return `${change < 0 ? "\u2212" : "+"}${Math.abs(change).toFixed(1)}%`;
};

/** The size the pocket's line is drawn at, in the picture's own units. */
const LINE_WIDTH = 320;
const LINE_HEIGHT = 64;
const LINE_INSET = 4;

/** What the pocket came to at one moment. */
type Point = PocketPage["line"][number];

/** The pocket's line as the picture draws it. */
interface Drawn {
  /** Each moment's point, across and down, one after another. */
  path: string;
  /** How far down the picture what the pocket began with is. */
  seedAt: number;
}

/**
 * Where the pocket's line goes, for the picture to draw: each moment across
 * the page in order, and each amount up it, with what the pocket began with
 * always in the picture so that over and under it can be told apart.
 */
export const lineOf = (line: readonly Point[], seed: number): Drawn => {
  const worths = [seed, ...line.map(({ worth }) => worth)];
  const least = Math.min(...worths);
  const span = Math.max(...worths) - least || 1;
  const first = line[0]?.at ?? 0;
  const long = (line.at(-1)?.at ?? 0) - first || 1;

  const up = (worth: number): number =>
    LINE_HEIGHT -
    LINE_INSET -
    ((worth - least) / span) * (LINE_HEIGHT - 2 * LINE_INSET);

  return {
    path: line
      .map(
        ({ at, worth }) =>
          `${(((at - first) / long) * LINE_WIDTH).toFixed(1)},${up(worth).toFixed(1)}`
      )
      .join(" "),
    seedAt: Number(up(seed).toFixed(1)),
  };
};

interface PageShown {
  page: PocketPage;
}

/**
 * What the pocket has come to over time: one line in the page's ink, with a
 * dotted one across at what it began with. It is said in words as well, for
 * anyone who is read the page.
 */
const Line = ({ page: { line, seed, worth } }: PageShown) => {
  if (line.length < 2) {
    return null;
  }

  const { path, seedAt } = lineOf(line, seed);

  return (
    <figure className="flex flex-col gap-1">
      <svg
        aria-label={`What the pocket has come to since ${whenOf(line[0]?.at ?? 0)}: ${describeSol(worth)} now, from ${describeSol(seed)}.`}
        className="text-ink h-16 w-full"
        preserveAspectRatio="none"
        role="img"
        viewBox={`0 0 ${LINE_WIDTH} ${LINE_HEIGHT}`}
      >
        <line
          className="stroke-ink/30"
          strokeDasharray="2 4"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          x1="0"
          x2={LINE_WIDTH}
          y1={seedAt}
          y2={seedAt}
        />
        <polyline
          fill="none"
          points={path}
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <figcaption className="text-ink/70 flex justify-between text-[0.8125rem]/5">
        <span>{whenOf(line[0]?.at ?? 0)}</span>
        <span>The dotted line is what it began with</span>
      </figcaption>
    </figure>
  );
};

/** The pocket in a few figures: what it comes to, and how the swaps went. */
const Figures = ({ page }: PageShown) => (
  <section aria-labelledby="worth" className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <Heading id="worth">What it comes to</Heading>
      <Count>{changeOf(page.worth, page.seed)}</Count>
    </div>
    <dl className={`${SMALL} text-ink grid grid-cols-[1fr_auto] gap-x-4`}>
      <dt className="text-ink/70">In all, now</dt>
      <dd className="text-right font-bold tabular-nums">
        {describeSol(page.worth)}
      </dd>
      <dt className="text-ink/70">Began with</dt>
      <dd className="text-right tabular-nums">{describeSol(page.seed)}</dd>
      <dt className="text-ink/70">In no shell</dt>
      <dd className="text-right tabular-nums">{describeSol(page.sol)}</dd>
      <dt className="text-ink/70">On shells sold</dt>
      <dd className="text-right tabular-nums">{overOf(page.realised)}</dd>
      <dt className="text-ink/70">On shells held</dt>
      <dd className="text-right tabular-nums">{overOf(page.open)}</dd>
      <dt className="text-ink/70">Swaps made</dt>
      <dd className="text-right tabular-nums">{WHOLE.format(page.made)}</dd>
      <dt className="text-ink/70">Sold for more, for less</dt>
      <dd className="text-right tabular-nums">
        {page.wins}, {page.losses}
      </dd>
    </dl>
    <Line page={page} />
  </section>
);

interface NamedProps {
  shell: ShellNamed;
}

/**
 * A shell by the name Kotako knows it by, and beside it the coin it is, as
 * a way to look that coin up. A coin whose ticker is not plain letters is
 * shown by the start of its address.
 */
const Named = ({ shell: { mint, shell, symbol } }: NamedProps) => {
  const coin = symbol ?? `${mint.slice(0, 4)}\u2026`;

  return (
    <span className="min-w-0">
      <span className="font-bold">{shell}</span>{" "}
      <a
        aria-label={`${coin}, the coin the ${shell} is, on Solscan, in a new tab`}
        className="text-coral font-mono text-[0.8125rem]/6 font-bold underline decoration-2 underline-offset-2"
        href={`${EXPLORER}/${mint}`}
        rel="noopener noreferrer"
        target="_blank"
      >
        {coin}
      </a>
    </span>
  );
};

const ROW = "border-ink/10 flex flex-col border-b py-1.5 last:border-b-0";

interface HeldProps {
  held: HeldShell;
}

/** One shell Kotako holds: what it cost, what it is worth, and its ends. */
const Held = ({ held }: HeldProps) => (
  <li className={ROW}>
    <div className="flex items-baseline justify-between gap-3">
      <Named shell={held} />
      <span className="shrink-0 font-bold tabular-nums">
        {changeOf(held.worth, held.cost)}
      </span>
    </div>
    <p className="text-ink/70">
      Cost {describeSol(held.cost)}, worth {describeSol(held.worth)} now. The
      turtle takes it back {held.floor}% under or {held.target}% over.
    </p>
  </li>
);

/** What Kotako holds just now. */
const Holding = ({ page: { held } }: PageShown) => (
  <section aria-labelledby="held" className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <Heading id="held">Shells Kotako holds</Heading>
      {held.length > 0 ? <Count>{held.length}</Count> : null}
    </div>
    {held.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>None just now.</p>
    ) : (
      <ul className={`${SMALL} text-ink flex flex-col`}>
        {held.map((each) => (
          <Held held={each} key={each.mint} />
        ))}
      </ul>
    )}
  </section>
);

/** What the turtle carries just now, which is all Kotako may choose from. */
const Carried = ({ page: { carried } }: PageShown) => (
  <section aria-labelledby="carried" className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <Heading id="carried">What the turtle carries</Heading>
      {carried.length > 0 ? <Count>{carried.length}</Count> : null}
    </div>
    {carried.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>
        Nothing just now: nothing on the market passed the reef&rsquo;s checks.
      </p>
    ) : (
      <ul className={`${SMALL} text-ink flex flex-wrap gap-x-4 gap-y-0.5`}>
        {carried.map((each) => (
          <li key={each.mint}>
            <Named shell={each} />
          </li>
        ))}
      </ul>
    )}
  </section>
);

/** Why a swap was made, for one Kotako did not ask for. */
const UNASKED: Readonly<Record<PocketTrade["cause"], string | null>> = {
  asked: null,
  floor: "It fell to the floor Kotako set, and the turtle took it back.",
  target: "It reached the target Kotako set, and the turtle took it back.",
};

/** What changed hands in a swap, in a line. */
export const describeSwap = (trade: PocketTrade): string => {
  const { coins, cost, floor, made, side, sol, target } = trade;

  if (!made || sol === null) {
    return side === "buy"
      ? "Kotako asked to buy it, and nothing changed hands."
      : "Kotako asked to sell it, and nothing changed hands.";
  }

  const many = coins === null ? "" : ` (${WHOLE.format(coins)} of the coin)`;

  if (side === "buy") {
    return `Bought for ${describeSol(sol)}${many}, to let go ${floor ?? 0}% under or ${target ?? 0}% over.`;
  }

  return cost === null
    ? `Sold for ${describeSol(sol)}${many}.`
    : `Sold for ${describeSol(sol)}${many}: ${overOf(sol - cost)} on what it cost.`;
};

interface SwapProps {
  trade: PocketTrade;
}

/**
 * One swap: when, which shell and coin, what changed hands, and why. The
 * reason is Kotako's own, as it gave it to the turtle.
 */
const Swap = ({ trade }: SwapProps) => {
  const unasked = UNASKED[trade.cause];

  return (
    <li className={ROW}>
      <div className="flex items-baseline justify-between gap-3">
        <Named shell={trade} />
        <time
          className="text-ink/70 shrink-0 text-[0.8125rem]/6 tabular-nums"
          dateTime={new Date(trade.at).toISOString()}
        >
          {whenOf(trade.at)}
        </time>
      </div>
      <p>{describeSwap(trade)}</p>
      {unasked === null ? null : <p className="text-ink/70">{unasked}</p>}
      {trade.why === null ? null : (
        <p className="text-ink/70">
          Kotako&rsquo;s reason: &ldquo;{trade.why}&rdquo;
        </p>
      )}
      {trade.signature === null ? null : (
        <a
          aria-label="This swap on Solscan, in a new tab"
          className="text-coral self-start font-bold underline decoration-2 underline-offset-2"
          href={shellAddress(trade.signature)}
          rel="noopener noreferrer"
          target="_blank"
        >
          See it on Solscan
        </a>
      )}
    </li>
  );
};

/** Every swap of late, newest first. */
const Swaps = ({ page: { made, trades } }: PageShown) => (
  <section aria-labelledby="swaps" className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <Heading id="swaps">Every swap</Heading>
      {made > 0 ? <Count>{made}</Count> : null}
    </div>
    {trades.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>
        Kotako has not asked the turtle for anything yet.
      </p>
    ) : (
      <ol className={`${SMALL} text-ink flex flex-col`}>
        {trades.map((trade) => (
          <Swap key={trade.id} trade={trade} />
        ))}
      </ol>
    )}
  </section>
);

/**
 * The page on Kotako's pocket: what it comes to beside what it began with,
 * the shells Kotako holds, what the turtle carries, and every swap with
 * Kotako's own reason for it. Here each shell is shown as the coin it is,
 * which Kotako is never told. The page only shows: nothing on it buys,
 * sells or sends anything.
 */
export const Pocket = () => {
  const loaded = usePage<PocketPage>("/api/pocket", POCKET_MS);

  if (loaded.status === "loading") {
    return <Note>Looking in Kotako&rsquo;s pocket&hellip;</Note>;
  }

  if (loaded.status === "missing") {
    return <Note>Kotako has no pocket on this reef.</Note>;
  }

  if (loaded.status === "failed") {
    return (
      <Note>
        The reef could not be asked about the pocket. Try again in a moment.
      </Note>
    );
  }

  const page = loaded.data;

  return (
    <div className="flex flex-col gap-5">
      <Intro stamp={null}>
        Kotako has a pocket of sand dollars, and swaps them with the turtle at
        the Pass for shells. Which shell, how much and when to let go are
        Kotako&rsquo;s own to choose. A sand dollar is one SOL and each shell is
        a coin on Solana, which Kotako is never told.
      </Intro>
      {page.practice ? (
        <p
          className={`${SMALL} text-ink border-terracotta/60 rounded-lg border px-3 py-2`}
        >
          <b>This is practice.</b> Every swap is worked out from what the market
          would really give at that moment, and nothing is bought or sold.
        </p>
      ) : null}
      <Figures page={page} />
      <Holding page={page} />
      <Swaps page={page} />
      <Carried page={page} />
      <Rule />
      <p className={`${SMALL} text-ink/70`}>
        The turtle carries only what passes the reef&rsquo;s checks, a buy is at
        most a tenth of the pocket, and there are a few swaps a day at most.
        Kotako can lose all of it. Nothing here is advice to buy anything.
      </p>
    </div>
  );
};
