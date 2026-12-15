import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import type { CreatureAgent } from "../../../src/server/creature-agent.ts";
import { saveCalf } from "../../../src/server/db/store.ts";
import { DEEPSEEK_URL } from "../../../src/server/deepseek.ts";
import type { Mind } from "../../../src/server/mind/mind.ts";
import { createFakeDeepSeek } from "../../fake-deepseek-api.ts";
import { begin, settledIn } from "../calf-reef.ts";
import { pretendClaude } from "./pretend.ts";

/**
 * The whale's calf in a world that takes itself to have a key for DeepSeek:
 * its mind is built from the world's settings, and is given a pretend
 * DeepSeek to ask.
 */

/** The key the tests' configuration sets for DeepSeek, which is not one. */
const KEY = "not-a-key-for-deepseek-either";

/** A mind for Kotako that does nothing, and checks words with what it is given. */
const idle = (moderate: Mind["moderate"]): Mind => ({
  moderate,
  takeTurn: () => Promise.resolve({ thought: null }),
});

describe("the whale's calf in a world with a key for DeepSeek", () => {
  it("takes its turns on DeepSeek, on the model the reef names, and each is checked and priced", async () => {
    const fake = createFakeDeepSeek([
      {
        text: '{"thought": "so much blue", "action": "sing", "text": "you are SO small"}',
      },
    ]);

    const checked: string[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("deep-song"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("edge", ten), nextTurnAt: ten });
        agent.useClient(pretendClaude(() => ({ text: "" })).client);
        agent.useDeepSeek(fake.service.ask);
        agent.useMind(
          idle((text) => {
            checked.push(text);

            return Promise.resolve(true);
          })
        );
        const began = agent.tendCalf(ten, Date.now());
        await agent.whenSung();

        return {
          began,
          shown: [agent.state?.calf?.thought, agent.state?.calf?.said?.text],
          turns: sql
            .exec(
              `SELECT ok, action, accepted, thought, model, input_tokens,
                      cached_tokens, output_tokens, dollars
               FROM calf_turns`
            )
            .toArray(),
        };
      }
    );

    expect(fake.asked).toMatchObject([
      {
        address: DEEPSEEK_URL,
        body: { model: "deepseek-flash", thinking: { type: "disabled" } },
        shown: `Bearer ${KEY}`,
      },
    ]);
    // What it thought and what it sang are each checked before they are kept.
    expect(checked.toSorted()).toStrictEqual([
      "so much blue",
      "you are SO small",
    ]);
    expect(result).toStrictEqual({
      began: true,
      shown: ["so much blue", "you are SO small"],
      turns: [
        {
          accepted: 1,
          action: "sing",
          cached_tokens: 40,
          // Sixty read, forty from the cache and twenty written, at
          // deepseek-flash's price.
          dollars: (60 * 0.3 + 40 * 0.006 + 20 * 1.2) / 1_000_000,
          input_tokens: 100,
          model: "deepseek-flash",
          ok: 1,
          output_tokens: 20,
          thought: "so much blue",
        },
      ],
    });
  });

  it("is refused the network like anything else, when it is given no pretend DeepSeek", async () => {
    const turns = await runInDurableObject(
      env.CreatureAgent.getByName("deep-and-silent"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const ten = await begin(agent, sql);
        saveCalf(sql, { ...settledIn("edge", ten), nextTurnAt: ten });
        agent.useClient(pretendClaude(() => ({ text: "" })).client);
        agent.useMind(idle(() => Promise.resolve(true)));
        agent.tendCalf(ten, Date.now());
        await agent.whenSung();

        return sql.exec("SELECT ok, error, dollars FROM calf_turns").toArray();
      }
    );

    expect(turns).toMatchObject([{ dollars: 0, ok: 0 }]);
    expect(turns[0]?.error).toContain("DeepSeek answered 403");
  });
});
