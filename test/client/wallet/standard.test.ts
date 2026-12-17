import { describe, expect, it } from "bun:test";

import {
  keepWallet,
  listenForWallets,
  openWallet,
  sendFrom,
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

describe("having a wallet send a burn", () => {
  const WIRE = btoa("a burn");

  it("asks the wallet its holder signed with, for the account it is for", async () => {
    const first = pretendWallet("First");
    const second = pretendWallet("Second");
    const wallets = [first.wallet, second.wallet];
    keepWallet(second.wallet);
    const came = await sendFrom(wallets, "a-wallet", WIRE);
    localStorage.clear();
    // With nothing kept, the first there is has to do.
    await sendFrom(wallets, "a-wallet", WIRE);

    expect(came).toBe("sent");
    expect([first.sent, second.sent]).toStrictEqual([[WIRE], [WIRE]]);
  });

  it("asks nothing of one that shows another account, or cannot send", async () => {
    const other = pretendWallet("Other", {
      accounts: [{ address: "another" }],
    });

    const signsOnly = pretendWallet("Signs only", { sends: false });

    expect(await sendFrom([other.wallet], "a-wallet", WIRE)).toBe("elsewhere");
    expect(await sendFrom([signsOnly.wallet], "a-wallet", WIRE)).toBe("unable");
    expect(await sendFrom([], "a-wallet", WIRE)).toBe("unable");
    expect(other.sent).toStrictEqual([]);
  });

  it("is refused when its owner says no, or it gives nothing back", async () => {
    const came = await Promise.all(
      [{ refuses: true }, { silent: true }].map((manner) =>
        sendFrom([pretendWallet("Firm", manner).wallet], "a-wallet", WIRE)
      )
    );

    expect(came).toStrictEqual(["refused", "refused"]);
  });
});
