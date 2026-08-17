import { describe, expect, test } from "bun:test";
import { searchSdk } from "./sdk-search";

async function methodsFor(query: string, limit = 8): Promise<string[]> {
  return (await searchSdk(query, { limit })).map(({ owner, method }) => `${owner}.${method}`);
}

describe("searchSdk natural-language intent ranking", () => {
  test.each([
    ["how do I walk to a coordinate using the high-level API?", "bot.walkTo"],
    ["how do I chop trees using the high-level API?", "bot.chopTree"],
    ["how do I bank items using the high-level API?", "bot.depositItem"],
    ["how do I mine rocks using the high-level API?", "bot.interactLoc"],
    ["how do I fish with a net using the high-level API?", "bot.interactLoc"],
  ])("ranks a relevant high-level API first for %s", async (query, expected) => {
    expect((await methodsFor(query))[0]).toBe(expected);
  });

  test("combines movement, banking, and inventory intent", async () => {
    const methods = await methodsFor(
      "how do I walk to a bank and deposit my inventory using the high-level API?",
      500,
    );

    expect(methods).toContain("bot.walkTo");
    expect(methods).toContain("bot.depositItem");
    expect(methods).toContain("bot.openBank");
    expect(methods.indexOf("bot.walkTo")).toBeLessThan(methods.indexOf("sdk.sendWalk"));
    expect(methods.indexOf("bot.depositItem")).toBeLessThan(methods.indexOf("sdk.sendBankDeposit"));
  });

  test("combines fishing, inventory, and object-interaction intent", async () => {
    const methods = await methodsFor(
      "how do I use a net on a fishing spot using the high-level API?",
      500,
    );

    expect(methods[0]).toBe("bot.interactLoc");
    expect(methods).toContain("bot.useItemOnLoc");
    expect(methods.indexOf("bot.interactLoc")).toBeLessThan(methods.indexOf("sdk.sendInteractLoc"));
    expect(methods.indexOf("bot.useItemOnLoc")).toBeLessThan(methods.indexOf("sdk.sendUseItemOnLoc"));
  });
});
