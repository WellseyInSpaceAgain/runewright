import { describe, expect, test } from "bun:test";
import { searchSdk } from "./sdk-search";

async function methodsFor(query: string, limit = 8): Promise<string[]> {
  return (await searchSdk(query, { limit })).map(({ owner, method }) => `${owner}.${method}`);
}

describe("searchSdk natural-language intent ranking", () => {
  test.each([
    ["how do I walk to a coordinate?", "bot.walkTo"],
    ["how do I chop trees?", "bot.chopTree"],
    ["how do I bank my inventory?", "bot.depositItem"],
    ["how do I mine rocks?", "bot.interactLoc"],
    ["how do I fish with a net?", "bot.interactLoc"],
  ])("ranks a relevant high-level API first for %s", async (query, expected) => {
    expect((await methodsFor(query))[0]).toBe(expected);
  });

  test.each([
    ["how do I find a nearby NPC?", "sdk.findNearbyNpc"],
    ["what is my current position?", "sdk.getState"],
    ["how do I check whether I can path to a coordinate?", "sdk.findPath"],
  ])("ranks a relevant low-level API first for %s", async (query, expected) => {
    expect((await methodsFor(query))[0]).toBe(expected);
  });

  test("keeps explicit abstraction-level wording as a strong hint", async () => {
    expect((await methodsFor("show me the low-level walking API"))[0]).toBe("sdk.sendWalk");
    expect((await methodsFor("what is the high-level helper for banking?"))[0]).toBe("bot.openBank");
  });

  test("combines movement, banking, and inventory intent", async () => {
    const methods = await methodsFor(
      "how do I walk to a bank and deposit my inventory?",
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
      "how do I use a net on a fishing spot?",
      500,
    );

    expect(methods[0]).toBe("bot.interactLoc");
    expect(methods).toContain("bot.useItemOnLoc");
    expect(methods.indexOf("bot.interactLoc")).toBeLessThan(methods.indexOf("sdk.sendInteractLoc"));
    expect(methods.indexOf("bot.useItemOnLoc")).toBeLessThan(methods.indexOf("sdk.sendUseItemOnLoc"));
  });

  test("combines sdk discovery with a purpose-built bot action", async () => {
    const methods = await methodsFor("find a tree and chop it", 500);

    expect(methods).toContain("sdk.findNearbyLoc");
    expect(methods).toContain("bot.chopTree");
    expect(methods.indexOf("bot.chopTree")).toBeLessThan(methods.indexOf("bot.interactLoc"));
  });
});
