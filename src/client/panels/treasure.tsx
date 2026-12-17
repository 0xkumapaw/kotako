import { Eye } from "lucide-react";
import { useState } from "react";

import {
  AGE_DAYS,
  HOLDER_KINDS,
  HOLDER_NAMES,
  HOLDS_LEAST,
} from "../../world/holder.ts";
import type { HolderKind } from "../../world/holder.ts";
import type {
  Burn,
  PlantsPage,
  SentShell,
  ShellsPage,
} from "../../world/pages.ts";
import {
  PEARL_DAYS,
  PEARL_HOLDS_LEAST,
  PEARL_REST_DAYS,
} from "../../world/pearl.ts";
import { BURNS, PLANT_KINDS, PLANT_NAMES } from "../../world/plants.ts";
import type { CoinOnReef, CoinPearls } from "../../world/viewer.ts";
import { describeSol, shellAddress } from "../gifts/words.ts";
import { namePlant, placeOfPlant } from "../live/looked-at.ts";
import { usePage } from "../live/use-page.ts";
import { Note } from "../shell.tsx";
import { SIDE, SWITCH } from "./diary.tsx";
import { Count, Heading, Intro, Rule, SMALL } from "./page.tsx";
import type { PageProps } from "./page.tsx";

/** Where anyone can look an address up for themselves. */
const EXPLORER = "https://solscan.io";

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const FINE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

const PERCENT = 100;

/** A share of all the coin, from 0 to 1, as so many percent. */
export const percentOf = (share: number): string =>
  `${(share * PERCENT).toFixed(2)}%`;

interface AddressProps {
  /** What the address is of, for the link to say. */
  what: string;
  address: string;
  href: string;
}

/** An address in full, to be copied, and the way to look it up. */
const Address = ({ what, address, href }: AddressProps) => (
  <p className={`${SMALL} text-ink flex flex-col items-start gap-1`}>
    <code className="bg-ink/6 ring-ink/10 rounded-lg px-2 py-1 font-mono text-[0.8125rem]/5 break-all ring-1 select-all">
      {address}
    </code>
    <a
      aria-label={`${what} on Solscan, in a new tab`}
      className="text-coral font-bold underline decoration-2 underline-offset-2"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      See it on Solscan
    </a>
  </p>
);

interface HeldProps {
  coin: CoinOnReef;
}

/** What is in the treasury, once it has been read. */
const Holdings = ({ coin: { treasury } }: HeldProps) =>
  treasury === null ? (
    <p className={`${SMALL} text-ink/85`}>
      The reef has not been able to read it yet.
    </p>
  ) : (
    <dl className={`${SMALL} text-ink grid grid-cols-[auto_1fr] gap-x-4`}>
      <dt className="text-ink/70">SOL</dt>
      <dd className="font-bold tabular-nums">{FINE.format(treasury.sol)}</dd>
      {treasury.coins === null ? null : (
        <>
          <dt className="text-ink/70">Kotako&rsquo;s coin</dt>
          <dd className="font-bold tabular-nums">
            {WHOLE.format(treasury.coins)}
          </dd>
        </>
      )}
    </dl>
  );

/** The largest holders, biggest first, each by the start of its address. */
const Holders = ({ coin: { holders } }: HeldProps) => (
  <section aria-labelledby="holders" className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-3">
      <Heading id="holders">Who holds the most</Heading>
      {holders.length > 0 ? <Count>{holders.length}</Count> : null}
    </div>
    {holders.length === 0 ? (
      <p className={`${SMALL} text-ink/85`}>
        Nobody the reef has been able to read yet.
      </p>
    ) : (
      <ol className={`${SMALL} text-ink flex flex-col`}>
        {holders.map((holder) => (
          <li
            className="border-ink/10 flex justify-between gap-3 border-b py-0.5 last:border-b-0"
            key={holder.id}
          >
            <span className="font-mono text-[0.8125rem]/6">
              {holder.id}&hellip;
            </span>
            <span className="font-bold tabular-nums">
              {percentOf(holder.share)}
            </span>
          </li>
        ))}
      </ol>
    )}
  </section>
);

/** How much has to be held to swim as a kind of fish, in words. */
const leastOf = (kind: HolderKind): string =>
  HOLDS_LEAST[kind] === 0
    ? "any at all"
    : `${WHOLE.format(HOLDS_LEAST[kind])} or more`;

/** What a holder may swim as, and how to. */
const Swimming = () => (
  <section aria-labelledby="swimming" className="flex flex-col gap-1.5">
    <Heading id="swimming">Swim as a holder</Heading>
    <p className={`${SMALL} text-ink/85`}>
      Be a fish with the fish key in the top corner, then press the wallet on
      its pane. What your wallet holds says what you swim as:
    </p>
    <ul className={`${SMALL} text-ink flex flex-col`}>
      {HOLDER_KINDS.map((kind) => (
        <li
          className="border-ink/10 flex justify-between gap-3 border-b py-0.5 last:border-b-0"
          key={kind}
        >
          <span>
            {kind === "reef_fish"
              ? "A fish with gold about it"
              : `A ${HOLDER_NAMES[kind]}`}
          </span>
          <span className="font-bold tabular-nums">{leastOf(kind)}</span>
        </li>
      ))}
    </ul>
    <p className={`${SMALL} text-ink/85`}>
      It grows and turns gold at {AGE_DAYS.join(", ")} days held, counted from
      when the reef first sees your wallet. Selling starts it again. Your wallet
      only signs a message, which can move nothing.
    </p>
  </section>
);

interface HuntProps {
  pearls: CoinPearls;
}

/** The pearl hunt: who may look, how, and what a pearl is. */
const Hunt = ({ pearls: { aDay, sol } }: HuntProps) => (
  <section aria-labelledby="hunt" className="flex flex-col gap-1.5">
    <Heading id="hunt">The pearl hunt</Heading>
    <p className={`${SMALL} text-ink/85`}>
      {aDay === 1 ? "A pearl is" : `${aDay} pearls are`} hidden about the reef
      each day, one at a time. Swim as your wallet&rsquo;s fish and you are told
      whether you are getting warmer. The first fish to swim onto a pearl has
      it, and {describeSol(sol)} is sent to its wallet.
    </p>
    <p className={`${SMALL} text-ink/85`}>
      Any wallet that holds {WHOLE.format(PEARL_HOLDS_LEAST)} or more, and has
      held the coin for {PEARL_DAYS} days since the reef first saw it, may look.
      Every pearl is the same, however much you hold. A wallet can have one in{" "}
      {PEARL_REST_DAYS} days, and a network one a day. The hunt rests while the
      wallet pearls are sent from has too little in it.
    </p>
  </section>
);

/** How often the page asks what shells have been sent, in real milliseconds. */
const LEDGER_MS = 60_000;

/** How much of the name a shell goes by is written out, to tell it by. */
const NAME_SHOWN = 8;

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

/** A day as the ledger writes it, which is the day it was in UTC. */
export const dayOf = (day: number): string => DAY.format(day);

/** How many things are planted and what was burned for them, in a line. */
export const countBurns = ({ burned, burns, plants }: PlantsPage): string => {
  const many = plants.length;
  const all = `${many} ${many === 1 ? "thing" : "things"} planted, for ${WHOLE.format(burned)} coins burned.`;

  return many > burns.length
    ? `${all} These are the latest ${burns.length}.`
    : all;
};

interface BurnedProps extends Pick<PageProps, "onLook"> {
  burn: Burn;
}

/**
 * One burn: its day, the way to look it up and how much it was, and under
 * them what it planted and where, with the way to go and look at it.
 */
const Burned = ({ burn, onLook }: BurnedProps) => {
  const { coins, day, signature } = burn;
  const name = `${signature.slice(0, NAME_SHOWN)}…`;
  const what = namePlant(burn);

  return (
    <li className="border-ink/10 flex flex-col gap-0.5 border-b py-1.5 last:border-b-0">
      <div className="grid grid-cols-[auto_1fr_auto] items-baseline gap-3">
        <time
          className="text-ink/70 tabular-nums"
          dateTime={new Date(day).toISOString().slice(0, 10)}
        >
          {dayOf(day)}
        </time>
        <a
          aria-label={`The burn ${name} on Solscan, in a new tab`}
          className="text-coral font-mono text-[0.8125rem]/6 font-bold underline decoration-2 underline-offset-2"
          href={shellAddress(signature)}
          rel="noopener noreferrer"
          target="_blank"
        >
          {name}
        </a>
        <span className="font-bold tabular-nums">{WHOLE.format(coins)}</span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span>{what}</span>
        {onLook === undefined || placeOfPlant(burn) === null ? null : (
          <button
            aria-label={`Go and look at ${what}`}
            className="text-forest border-forest/25 hover:bg-forest/10 focus-visible:outline-forest flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-bold sm:min-h-8"
            onClick={() => {
              onLook(burn);
            }}
            type="button"
          >
            <Eye aria-hidden="true" size={14} />
            Go and look
          </button>
        )}
      </div>
    </li>
  );
};

/**
 * Planting the reef by burning some of the coin: what there is to plant and
 * what each takes, how to, and every burn so far. It is not there on a reef
 * where nothing can be planted and nothing has been.
 */
const Plants = ({ onLook }: Pick<PageProps, "onLook">) => {
  const loaded = usePage<PlantsPage>("/api/plants", LEDGER_MS);

  if (
    loaded.status !== "ready" ||
    (!loaded.data.open && loaded.data.plants.length === 0)
  ) {
    return null;
  }

  const { burns, left, open, plants } = loaded.data;

  return (
    <section aria-labelledby="plants" className="flex flex-col gap-1.5">
      <Heading id="plants">Plant the reef</Heading>
      {open ? (
        <>
          <p className={`${SMALL} text-ink/85`}>
            Swim as your wallet&rsquo;s fish to where you want something to
            grow, press the wallet on its pane, and then <b>Plant something</b>.
            Your own wallet burns the coin, which is gone for good, and what it
            plants is there for good, for everyone.
          </p>
          <ul className={`${SMALL} text-ink flex flex-col`}>
            {PLANT_KINDS.map((kind) => (
              <li
                className="border-ink/10 flex justify-between gap-3 border-b py-0.5 last:border-b-0"
                key={kind}
              >
                <span>
                  A {PLANT_NAMES[kind][0]}{" "}
                  <span className="text-ink/70">
                    (room for {left[kind]} more)
                  </span>
                </span>
                <span className="font-bold tabular-nums">
                  {WHOLE.format(BURNS[kind])}
                </span>
              </li>
            ))}
          </ul>
          <p className={`${SMALL} text-ink/85`}>
            Plant as many as you like. Burning is not selling, so your fish
            stays as old as it was, but what you have left says what kind it is.
          </p>
        </>
      ) : null}
      {plants.length === 0 ? (
        <p className={`${SMALL} text-ink/85`}>Nothing is planted yet.</p>
      ) : (
        <>
          <p className={`${SMALL} text-ink/85`}>{countBurns(loaded.data)}</p>
          <ol className={`${SMALL} text-ink flex flex-col`}>
            {burns.map((burn) => (
              <Burned burn={burn} key={burn.signature} onLook={onLook} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
};

/** How many shells have been sent and what they come to, in a line. */
export const countShells = ({ total, sol, shells }: ShellsPage): string => {
  const all = `${total} ${total === 1 ? "shell" : "shells"} sent, ${describeSol(sol)} in all.`;

  return total > shells.length
    ? `${all} These are the latest ${shells.length}.`
    : all;
};

interface SentProps {
  shell: SentShell;
}

/** One shell that was sent: its day, the way to look it up, and how much. */
const Sent = ({ shell }: SentProps) => {
  const name = `${shell.signature.slice(0, NAME_SHOWN)}…`;
  const what = shell.pearl ? "pearl" : "shell";

  return (
    <li className="border-ink/10 grid grid-cols-[auto_1fr_auto] items-baseline gap-3 border-b py-0.5 last:border-b-0">
      <time
        className="text-ink/70 tabular-nums"
        dateTime={new Date(shell.day).toISOString().slice(0, 10)}
      >
        {dayOf(shell.day)}
      </time>
      <a
        aria-label={`The ${what} ${name} on Solscan, in a new tab`}
        className="text-coral font-mono text-[0.8125rem]/6 font-bold underline decoration-2 underline-offset-2"
        href={shellAddress(shell.signature)}
        rel="noopener noreferrer"
        target="_blank"
      >
        {name}
      </a>
      <span className="font-bold tabular-nums">
        {shell.pearl ? (
          <span className="text-ink/70 font-normal">a pearl, </span>
        ) : null}
        {describeSol(shell.sol)}
      </span>
    </li>
  );
};

interface SentListProps {
  page: ShellsPage;
}

const SentList = ({ page }: SentListProps) =>
  page.total === 0 ? (
    <p className={`${SMALL} text-ink/85`}>None has been sent yet.</p>
  ) : (
    <>
      <p className={`${SMALL} text-ink/85`}>{countShells(page)}</p>
      <ol className={`${SMALL} text-ink flex flex-col`}>
        {page.shells.map((shell) => (
          <Sent key={shell.signature} shell={shell} />
        ))}
      </ol>
    </>
  );

/**
 * The reef's own record of the shells it has sent, for kept gifts and for
 * pearls, newest first: each by
 * its day and by the name it goes by on Solana, which is the way to see it
 * there. It is what anyone could find from the wallet above, set down in
 * one place. It names no gift and no visitor.
 */
const Ledger = () => {
  const loaded = usePage<ShellsPage>("/api/shells", LEDGER_MS);

  return (
    <section aria-labelledby="sent" className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Heading id="sent">Shells sent</Heading>
        {loaded.status === "ready" && loaded.data.total > 0 ? (
          <Count>{loaded.data.total}</Count>
        ) : null}
      </div>
      {loaded.status === "loading" ? (
        <p className={`${SMALL} text-ink/85`}>Looking&hellip;</p>
      ) : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <p className={`${SMALL} text-ink/85`}>
          The reef could not be asked what it has sent. Try again in a moment.
        </p>
      ) : null}
      {loaded.status === "ready" ? <SentList page={loaded.data} /> : null}
    </section>
  );
};

/** The two sides of the page, by what their keys say. */
const SIDES = ["The coin", "Holders"] as const;

type Side = (typeof SIDES)[number];

interface SidesProps {
  side: Side;
  onSide: (side: Side) => void;
}

/** The switch between the coin and who holds it, as the diary's is drawn. */
const Sides = ({ side, onSide }: SidesProps) => (
  <div className={SWITCH} data-switch="treasure">
    {SIDES.map((each) => (
      <button
        aria-pressed={each === side}
        className={SIDE}
        key={each}
        onClick={() => {
          onSide(each);
        }}
        type="button"
      >
        {each}
      </button>
    ))}
  </div>
);

/** The treasury, on a reef where it is not the wallet shells are sent from. */
const Treasury = ({ coin }: HeldProps) =>
  coin.treasuryAddress === null ||
  coin.treasuryAddress === coin.shell?.from ? null : (
    <section aria-labelledby="treasury" className="flex flex-col gap-1.5">
      <Heading id="treasury">The treasury</Heading>
      <Holdings coin={coin} />
      <Address
        address={coin.treasuryAddress}
        href={`${EXPLORER}/account/${coin.treasuryAddress}`}
        what="The treasury"
      />
    </section>
  );

interface ShellsProps {
  shell: NonNullable<CoinOnReef["shell"]>;
  /** Whether the wallet they are sent from is the treasury. */
  treasury: boolean;
}

/** What is sent back for a kept gift, from where, and each one sent. */
const Shells = ({ shell, treasury }: ShellsProps) => (
  <>
    <section aria-labelledby="shell" className="flex flex-col gap-1.5">
      <Heading id="shell">A shell for a kept gift</Heading>
      <p className={`${SMALL} text-ink/85`}>
        Leave Kotako a note or a picture with a Solana address, and if Kotako
        keeps it, {describeSol(shell.sol)} is sent to that address, while the
        day&rsquo;s shells last. They are sent by a rule Kotako has no part in,
        from {treasury ? "the treasury, " : ""}a wallet that holds only what is
        to be given away:
      </p>
      <Address
        address={shell.from}
        href={`${EXPLORER}/account/${shell.from}`}
        what={treasury ? "The treasury" : "The wallet shells are sent from"}
      />
    </section>
    <Ledger />
  </>
);

/** What there is to say of the coin, but for who holds it. */
const About = ({ coin, onLook }: HeldProps & Pick<PageProps, "onLook">) => (
  <>
    <section aria-labelledby="coin" className="flex flex-col gap-1.5">
      <Heading id="coin">The coin</Heading>
      <Address
        address={coin.mint}
        href={`${EXPLORER}/token/${coin.mint}`}
        what="The coin"
      />
    </section>
    <Treasury coin={coin} />
    <Swimming />
    <Plants onLook={onLook} />
    {coin.pearls ? <Hunt pearls={coin.pearls} /> : null}
    {coin.shell === null ? null : (
      <Shells
        shell={coin.shell}
        treasury={coin.shell.from === coin.treasuryAddress}
      />
    )}
  </>
);

export type TreasureProps = Pick<PageProps, "coin" | "onLook">;

/**
 * The page on Kotako's coin, in two sides. The first is its address, the
 * treasury, what a holder may swim as and plant, the pearl hunt and, on a reef that
 * sends shells, each shell it has sent. The second is who holds the most of
 * it. All of it is what anyone may read on Solana, and the page only shows
 * it: nothing on it buys, sells or sends anything.
 */
export const Treasure = ({ coin, onLook }: TreasureProps) => {
  const [side, setSide] = useState<Side>("The coin");

  if (coin === null) {
    return <Note>Nothing is known of a coin on this reef yet.</Note>;
  }

  return (
    <div className="flex flex-col gap-5">
      <Intro stamp={null}>
        There is a coin on Solana named for Kotako, who knows nothing of it. The
        reef reads what anyone may read about it, every few minutes, and shows
        it here.
      </Intro>
      <Sides onSide={setSide} side={side} />
      {side === "Holders" ? (
        <Holders coin={coin} />
      ) : (
        <About coin={coin} onLook={onLook} />
      )}
      <Rule />
      <p className={`${SMALL} text-ink/70`}>
        Kotako is told none of this, and will never say what the coin is worth.
        Nothing here is advice to buy anything.
      </p>
    </div>
  );
};
