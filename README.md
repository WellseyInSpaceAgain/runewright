# Runewright

Runewright is an open-source agent harness for local models such as Gemma. OpenCode is currently used as the temporary development harness while Runewright grows toward its own model runtime.

The project uses Bun as its runtime and package manager. Its local OpenCode configuration exposes two independent MCP servers: Runewright's own server and the existing RS-SDK server.

RS-SDK is a separate third-party dependency and is not part of this repository. For local development, keep both repositories as siblings:

```text
wellseyinspace/
|-- rs-sdk/
`-- runewright/
```

## Development

```bash
bun install
bun run typecheck
bun test
bun run mcp
```

Run OpenCode from this directory to load `opencode.json`, including both MCP servers and the RS-SDK source reference.

Future work will add retrieval over SDK documentation, RuneScape knowledge, learnings, and playbooks before eventually replacing OpenCode with a custom model harness.

Runewright is licensed under the [MIT License](LICENSE).
