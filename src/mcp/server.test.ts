import { afterAll, describe, expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client({ name: "runewright-test", version: "0.1.0" });
const transport = new StdioClientTransport({
  command: "bun",
  args: ["run", "src/mcp/server.ts"],
  stderr: "pipe",
});

afterAll(async () => {
  await client.close();
});

describe("Runewright MCP", () => {
  test("discovers and calls the status tool", async () => {
    await client.connect(transport);

    const tools = await client.listTools();
    expect(tools.tools.map((tool) => tool.name)).toContain("status");
    expect(tools.tools.find((tool) => tool.name === "search_sdk")?.inputSchema).toMatchObject({
      required: ["query"],
    });

    const result = await client.callTool({ name: "status", arguments: {} });
    expect(result.content).toContainEqual({
      type: "text",
      text: "Runewright MCP is running.",
    });

    const exact = await client.callTool({
      name: "search_sdk",
      arguments: { query: "walkTo" },
    });
    expect(exact.content).toContainEqual({
      type: "text",
      text: expect.stringMatching(/^bot\.walkTo\(x: number, z: number, tolerance:/),
    });

    const conceptual = await client.callTool({
      name: "search_sdk",
      arguments: { query: "how do I walk to a coordinate using the high-level API?" },
    });
    expect(conceptual.content).toContainEqual({
      type: "text",
      text: expect.stringContaining("bot.walkTo"),
    });
    expect(JSON.stringify(conceptual.content)).toContain("sdk.findPath");
    expect(JSON.stringify(conceptual.content)).toContain("sdk.sendWalk");
  });
});
