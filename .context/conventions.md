---
name: conventions
description: Coding rules for this repo, including the Karpathy guidelines. Read before writing or reviewing code.
updated: 2026-12-15
---
# Conventions

## How to work (Karpathy guidelines)

Adapted from [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) (MIT). The same four rules are built into the stage prompts in `src/agents/`; see `docs/karpathy-guidelines-changes.md`.

1. **Think before coding.** State assumptions. If a request has several readings, say which one you chose. Ask when unsure instead of guessing.
2. **Simplicity first.** Write the least code that solves the problem. No new abstraction, layer or dependency unless the task needs it.
3. **Surgical changes.** Touch only what the request needs. Don't reformat or refactor nearby code. Clean up only what you made.
4. **Goal-driven.** Turn each task into a check you can run. For a bug, write the failing test first. Done means `scripts/verify` passes.

## Code

- TypeScript run by tsx, Node 20 or later, ES modules. Imports use the `.ts` extension.
- Tests use `node:test` in `test/*.test.ts`. Use `--engine mock` or `test/fixtures/` fakes; tests never call a real model.
- Context gathering stays deterministic and lives in `src/context.ts` or `src/inception.ts`, never inside a prompt.
- A new stage needs: an agent in `src/agents/`, a renderer in `src/render.ts`, a case in `src/cli.ts`, an entry in `TOOLS` in `src/mcp.ts`, then `npm run templates`.
- Comments explain why, not what. Keep the file-header comment that says what a module is for.

## Docs and context

- `.context/` is for agents and maintainers; `docs/` and `README.md` are for users.
- Decisions go in `.context/decisions/NNNN-<slug>.md` using `decisions/_template.md`. Once `accepted`, a decision is never edited; write a new one that supersedes it.
- `learnings.md` takes one dated line per lesson. Append; never rewrite the file wholesale.
- Keep `AGENTS.md` under about 100 lines. It points; it doesn't explain.
