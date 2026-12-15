import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";

import type { CreatureAgent } from "../../../src/server/creature-agent.ts";
import { createFakeOffice } from "../../fake-post-office.ts";

/**
 * This lot's key for the post is something that is not a key, as one that
 * was pasted wrongly is not. Its Kotako has no post, and says why.
 */

const OFFICE = "https://mail.example";
const ME = "kotako.example";

describe("a Kotako whose key for the post is no key", () => {
  it("asks the post office nothing, and says why on the admin page", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});

    const office = createFakeOffice(OFFICE, [
      { domain: ME, name: "Kotako" },
      { domain: "other.example", name: "Moss" },
    ]);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-no-key"),
      async (agent: CreatureAgent) => {
        await agent.lifecycle.start();
        agent.useMail(office.ask);
        const asked = agent.checkMail();
        await agent.whenMail();

        return { asked, page: agent.readAdmin() };
      }
    );

    const said = warned.mock.calls.map(([line]) => String(line));
    warned.mockRestore();
    const why = "The key in MAIL_KEY is not the private half of a key.";

    expect(result.asked).toBeTruthy();
    expect(office.sent).toStrictEqual([]);
    expect(result.page?.mail).toMatchObject({
      creatures: [],
      domain: ME,
      listed: false,
      office: OFFICE,
      trouble: { at: expect.any(Number), why },
    });
    expect(said).toStrictEqual([`The post: ${why}`]);
  });

  it("shows no key at the address a post office would read one from", async () => {
    const answer = await exports.default.fetch(
      new Request("http://kotako.test/.well-known/post-office.json")
    );

    expect(answer.status).toBe(404);
  });
});
