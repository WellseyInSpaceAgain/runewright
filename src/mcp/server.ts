#!/usr/bin/env bun

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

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

await server.connect(new StdioServerTransport());
