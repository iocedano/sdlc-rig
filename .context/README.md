# .context index

Committed knowledge for agents and maintainers. One line per file. Phase 2 of the `context-harness` plan will generate this file with `sdlc index`; until then, update it by hand when you add a file.

| File | What it holds |
| --- | --- |
| `architecture.md` | Module map, data flow and boundaries |
| `conventions.md` | Coding rules, including the Karpathy guidelines |
| `progress.md` | Session log, newest first |
| `learnings.md` | One-line lessons, append only |
| `decisions/_template.md` | ADR template |
| `decisions/0001-rig-agents-with-deterministic-context.md` | accepted: typed Rig agents fed by deterministic context |
| `decisions/0002-security-floors.md` | accepted: .env, redaction and `npx --no` floors |
| `decisions/0003-skill-mcp-and-permissions.md` | accepted: one skill over MCP tools, permissions over prose |
| `decisions/0004-no-models-in-repo-config.md` | proposed: committed config never names models |
| `decisions/0005-context-harness-kit.md` | accepted: sdlc-rig becomes a context harness kit |
| `decisions/0006-shelve-tiers-and-workflow-yaml.md` | proposed: no tier router or workflow YAML for now |
| `plans/active/context-harness/` | The six-phase plan for decision 0005 |
