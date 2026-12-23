# New BIM 5D MCP server

New BIM 5D for AI agents that run on your computer: **Claude Code**, **Claude Cowork / Claude Desktop**, **Codex**, Cursor or any MCP client.
Give it a Revit `.rvt` or an `.ifc` file on your computer and ask in your own words: quantities, a 5D budget, the 4D schedule with its critical path, what-ifs, price changes and an Excel file.

- Runs on your computer. The model is never uploaded, and no key or account is asked: your agent uses its own model.
- The same readers and maths as the web app at <https://zeromouseclicks.com/apps/new-bim-5d/> (rvt-rs and web-ifc in WebAssembly).
- Prices are a labelled **sample base** (United States USD or Colombia COP), not a quote.
- Needs Node.js 20 or newer.

## Install

**Claude Code**

```
claude mcp add new-bim-5d -- npx -y --package=https://zeromouseclicks.com/mcp/new-bim-5d-mcp-1.0.1.tgz new-bim-5d-mcp
```

**Claude Desktop / Cowork**: Settings › Developer › Edit config, add to `claude_desktop_config.json`:

```json
{ "mcpServers": { "new-bim-5d": { "command": "npx", "args": ["-y", "--package=https://zeromouseclicks.com/mcp/new-bim-5d-mcp-1.0.1.tgz", "new-bim-5d-mcp"] } } }
```

**Codex**: in `~/.codex/config.toml`:

```toml
[mcp_servers.new-bim-5d]
command = "npx"
args = ["-y", "--package=https://zeromouseclicks.com/mcp/new-bim-5d-mcp-1.0.1.tgz", "new-bim-5d-mcp"]
```

## Tools

| Tool | What it does |
|---|---|
| `open_model` | Read a `.rvt` or `.ifc` (absolute path); `add` to federate several models; sample price base `US` or `CO`; units; start date |
| `get_summary` | Budget totals, finish date, cost by category |
| `query` | How many, what they cost, their quantities or when they are built: "columns on level 3", "vigas" |
| `get_budget` | Budget by chapter or every item (WBS, quantity, unit price, total) |
| `get_schedule` | Activities, dates, float, critical path, predecessors |
| `what_if` | An activity takes N more (or fewer) working days: new finish |
| `set_value` | Change a unit price, quantity or duration (set, add or percent; "all" for every price) |
| `undo` | Undo the last change |
| `settings` | Price base, units, start date |
| `export_excel` | Summary, budget, schedule and every element to `.xlsx` |

Try: *"Open C:\models\tower.rvt with New BIM 5D. What do the columns cost, and what happens to the finish if the level 3 slab takes a week longer? Save it all to Excel."*

## Build

```
npm install
npm run build      # copies engine, prices, readers and wasm from docs/apps
npm pack           # new-bim-5d-mcp-<version>.tgz → docs/mcp/
```

Apache-2.0. Revit is a trademark of Autodesk, Inc.; this project is not affiliated with Autodesk.
