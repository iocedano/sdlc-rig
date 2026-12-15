---
name: learnings
description: One-line lessons that would otherwise be relearned. Append only; humans prune.
---
# Learnings

Format: `- YYYY-MM-DD [area] lesson (source)`. Add a line when something cost real time to find out. Remove a line when a check or test now enforces it, and say so in the commit.

- 2026-10-11 [codex] OpenAI strict structured output rejects optional fields and `s.record`; `src/engines/strict-schema.ts` converts schemas, and records must be avoided in agent outputs (commit 0a761f4)
- 2026-10-11 [codex] Aborting a finished codex-sdk turn crashes Node with an unhandled AbortError; abort only in-flight turns (commit 0a761f4)
- 2026-10-11 [cli] Node intercepts `--env-file`, so sdlc's flag is `--dotenv` (commit 5ffc424)
- 2026-12-07 [npm] An unrelated npm package is named `sdlc`; plain `npx sdlc` installs it without asking when there's no TTY (PR 6)
- 2026-12-08 [ci] The repo's own `sdlc` PR check fails until an `ANTHROPIC_API_KEY` Actions secret exists; that failure says nothing about the PR
- 2026-12-08 [repo] `/.claude` is gitignored here, so anything `CLAUDE.md` imports from `.claude/` is missing on a fresh clone; committed guidance lives in `.context/`
