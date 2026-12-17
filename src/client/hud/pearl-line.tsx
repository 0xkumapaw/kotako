import type { WornHolder } from "../../world/holder.ts";
import { PEARL_DAYS, PEARL_HOLDS_LEAST, HEATS } from "../../world/pearl.ts";
import type { Heat } from "../../world/pearl.ts";
import { describeSol } from "../gifts/words.ts";
import type { PearlWord } from "../live/fish-messages.ts";

/**
 * How a holder's hunt for a pearl is going, over the keys for what their
 * fish can do: how near the nearest is and whether they are getting nearer,
 * and that they have one, when they do.
 */

const NEAR: Readonly<Record<Heat, string>> = {
  cold: "Cold. The pearl is a long way off",
  cool: "Cool. There is a pearl over that way somewhere",
  hot: "Hot. It is very near",
  seen: "There it is! Swim down onto the pearl",
  warm: "Warm. You are on to something",
};

/** What a holder who is looking for a pearl is told. */
export const tellHunting = ({
  found,
  going,
  heat,
  standing,
}: PearlWord): string | null => {
  if (found !== null) {
    return `You found a pearl! ${describeSol(found)} is on its way to your wallet.`;
  }

  if (standing === "none") {
    return "No pearl is out just now. Another may turn up at any time.";
  }

  if (heat === null) {
    return null;
  }

  return going === null || heat === "seen"
    ? `${NEAR[heat]}.`
    : `${NEAR[heat]}, and getting ${going}.`;
};

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Why a holder is not looking for a pearl, or null if they are. */
export const tellWaiting = (
  { standing }: PearlWord,
  { days }: WornHolder
): string | null => {
  const left = PEARL_DAYS - days;

  switch (standing) {
    case "few": {
      return `Hold ${WHOLE.format(PEARL_HOLDS_LEAST)} or more to hunt for pearls.`;
    }

    case "young": {
      return `You can hunt for pearls in ${left} ${left === 1 ? "day" : "days"}.`;
    }

    case "had": {
      return "Your wallet has had its pearl for this week.";
    }

    case "shared": {
      return "A pearl has gone to your network today. Try again tomorrow.";
    }

    default: {
      return null;
    }
  }
};

interface PearlLineProps {
  word: PearlWord | null;
}

/** How the hunt is going, with a row of pips that fill as the fish gets near. */
export const PearlLine = ({ word }: PearlLineProps) => {
  const said = word === null ? null : tellHunting(word);

  if (word === null || said === null) {
    return null;
  }

  const near = word.heat === null ? -1 : HEATS.indexOf(word.heat);
  const lit = word.found !== null || word.heat === "seen";

  return (
    <div
      className="data-lit:bg-terracotta flex max-w-80 flex-col items-center gap-1 rounded-xl px-3 py-1.5"
      data-lit={lit ? "" : undefined}
    >
      {near < 0 ? null : (
        <span aria-hidden="true" className="flex gap-1">
          {HEATS.map((heat, index) => (
            <span
              className="bg-foam/25 data-on:bg-foam size-2 rounded-full"
              data-on={index <= near ? "" : undefined}
              key={heat}
            />
          ))}
        </span>
      )}
      <output className="text-center text-sm/5 font-bold text-pretty">
        {said}
      </output>
    </div>
  );
};
