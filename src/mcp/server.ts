#!/usr/bin/env bun

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { formatSdkSearchResults, searchSdk } from "../sdk-search";

const server = new McpServer({
  name: "runewright",
  version: "0.1.0",
});

server.registerTool(
  "status",
  {
    description: "Confirm that the Runewright MCP server is running.",
  },
  async () => ({
    content: [
      {
        type: "text",
        text: "Runewright MCP is running.",
      },
    ],
  }),
);

server.registerTool(
  "search_sdk",
  {
    description: "Search documented bot.* and sdk.* APIs in the sibling rs-sdk repository.",
    inputSchema: {
      query: z.string().min(1).describe("API name or a natural-language description of the capability needed"),
    },
  },
  async ({ query }) => ({
    content: [
      {
        type: "text",
        text: formatSdkSearchResults(query, await searchSdk(query)),
      },
    ],
  }),
);

await server.connect(new StdioServerTransport());
