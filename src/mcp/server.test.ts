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

    const result = await client.callTool({ name: "status", arguments: {} });
    expect(result.content).toContainEqual({
      type: "text",
      text: "Runewright MCP is running.",
    });
  });
});
