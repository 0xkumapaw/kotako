import { describe, expect, it } from "bun:test";

import {
  listenForWallets,
  openWallet,
  signWords,
} from "../../../src/client/wallet/standard.ts";
import type { StandardWallet } from "../../../src/client/wallet/standard.ts";
import { encodeBase58 } from "../../../src/server/solana/base58.ts";
import { withPage } from "../page.ts";
import { pretendWallet, putForward } from "./pretend.ts";

withPage();

/** A wallet that can do nothing it would be asked for here. */
const USELESS: StandardWallet = {
  chains: ["solana:mainnet"],
  features: {},
  name: "Useless",
};

describe("the wallets in the browser", () => {
  it("are those for Solana that can sign, as they come and go", async () => {
    const told: string[][] = [];

    const stop = listenForWallets((wallets) => {
      told.push(wallets.map(({ name }) => name));
    });

    const { wallet } = pretendWallet();
    const leave = await putForward(wallet);
    await putForward(USELESS);
    await putForward({ ...wallet, chains: ["eip155:1"], name: "Elsewhere" });
    leave();
    stop();
    await putForward(pretendWallet("Late").wallet);

    expect(told).toStrictEqual([["Pretend"], ["Pretend"], ["Pretend"], []]);
  });

  it("are told that the page is ready, for those that were there first", () => {
    let ready = 0;

    const onReady = (): void => {
      ready += 1;
    };

    window.addEventListener("wallet-standard:app-ready", onReady);
    listenForWallets(() => {})();
    window.removeEventListener("wallet-standard:app-ready", onReady);

    expect(ready).toBe(1);
  });
});

describe("asking a wallet", () => {
  it("has it sign words, and gives the signature in base 58", async () => {
    const { signed, wallet } = pretendWallet();
    const account = await openWallet(wallet);

    const signature = await signWords(
      wallet,
      account ?? { address: "" },
      "some words"
    );

    expect(account?.address).toBe("a-wallet");
    expect(signed).toStrictEqual(["some words"]);
    expect(signature).toBe(encodeBase58(new Uint8Array(64).fill(1)));
  });

  it("comes to nothing with one that shows no account, or cannot sign", async () => {
    const { wallet } = pretendWallet("Shy", { accounts: [] });

    expect(await openWallet(wallet)).toBeNull();
    expect(await openWallet(USELESS)).toBeNull();
    expect(await signWords(USELESS, { address: "a" }, "words")).toBeNull();
  });
});
