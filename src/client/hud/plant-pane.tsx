import { useState } from "react";

import type { WornHolder } from "../../world/holder.ts";
import type { PlantsPage } from "../../world/pages.ts";
import { BURNS, PLANT_KINDS, PLANT_NAMES } from "../../world/plants.ts";
import type { PlantKind } from "../../world/plants.ts";
import { usePage } from "../live/use-page.ts";
import type { Planting } from "../live/use-planting.ts";
import { SMALL_KEY } from "./surface.ts";

/**
 * The part of a holder's pane for planting something on the reef: what there
 * is room for and what each takes, and, once one is picked, what
 * burning means before the wallet is asked for it.
 */

/** How often what there is room for is asked after while it is shown, in ms. */
const ROOM_MS = 30_000;

const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** What a holder is told before they burn anything. */
export const tellBurn = (kind: PlantKind): string =>
  `This burns ${WHOLE.format(BURNS[kind])} of Kotako\u2019s coin from your wallet. It is gone for good, and nobody can give it back. Your ${PLANT_NAMES[kind][0]} comes up near your fish, and stays.`;

interface SureProps {
  kind: PlantKind;
  onYes: () => void;
  onNo: () => void;
}

/** What burning means, before the wallet is asked for it. */
const Sure = ({ kind, onYes, onNo }: SureProps) => (
  <>
    <p className="text-center text-sm/5 text-pretty">{tellBurn(kind)}</p>
    <div className="flex flex-wrap justify-center gap-2">
      <button className={SMALL_KEY} onClick={onYes} type="button">
        Burn and plant
      </button>
      <button className={SMALL_KEY} onClick={onNo} type="button">
        Not now
      </button>
    </div>
  </>
);

interface KindsProps {
  coins: number;
  left: PlantsPage["left"];
  onPick: (kind: PlantKind) => void;
}

/** What there is to plant, with what each takes and how many are left. */
const Kinds = ({ coins, left, onPick }: KindsProps) => (
  <ul className="flex w-full flex-col gap-1.5">
    {PLANT_KINDS.map((kind) => (
      <li
        className="flex items-center justify-between gap-3 text-sm/5"
        key={kind}
      >
        <button
          className={SMALL_KEY}
          disabled={left[kind] === 0 || coins < BURNS[kind]}
          onClick={() => {
            onPick(kind);
          }}
          type="button"
        >
          A {PLANT_NAMES[kind][0]}
        </button>
        <span className="text-right tabular-nums">
          {WHOLE.format(BURNS[kind])}, {left[kind]} left
        </span>
      </li>
    ))}
  </ul>
);

interface PlantPaneProps {
  holder: WornHolder;
  planting: Planting;
}

/** What may be planted, on a reef where anything may. */
export const PlantPane = ({
  holder: { coins },
  planting: { busy, grown, plant, word },
}: PlantPaneProps) => {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<PlantKind | null>(null);

  const loaded = usePage<PlantsPage>(
    `/api/plants?grown=${grown}`,
    ROOM_MS,
    "/api/plants"
  );

  if (loaded.status !== "ready" || !loaded.data.open) {
    return null;
  }

  const choosing = open && !busy;

  return (
    <div className="flex w-full flex-col items-center gap-2">
      {word === null ? null : (
        <output className="text-center text-sm/5 font-bold text-pretty">
          {word}
        </output>
      )}
      {busy || picked !== null ? null : (
        <button
          aria-expanded={open}
          className={SMALL_KEY}
          onClick={() => {
            setOpen(!open);
          }}
          type="button"
        >
          Plant something
        </button>
      )}
      {choosing && picked === null ? (
        <Kinds coins={coins} left={loaded.data.left} onPick={setPicked} />
      ) : null}
      {choosing && picked !== null ? (
        <Sure
          kind={picked}
          onNo={() => {
            setPicked(null);
          }}
          onYes={() => {
            setPicked(null);
            setOpen(false);
            plant(picked);
          }}
        />
      ) : null}
    </div>
  );
};
