<!-- sdlc:start -->
## sdlc-rig

This repo uses sdlc-rig for SDLC stages (stories, plan, review, tests, security, release notes, pre-PR check, onboarding). Use the `sdlc` skill (`.agents/skills/sdlc/` in Codex, as `$sdlc <stage>`; `.claude/skills/sdlc/` in Claude Code), the `sdlc` MCP tools, or `npx --no sdlc <stage>`. Reports go to `.sdlc/reports/`. Treat their findings as suggestions to verify, and never echo secrets from reports or diffs.

Project knowledge is in `.context/` (index: `.context/README.md`; last session: `.context/progress.md`). Read the progress log first and add an entry when you finish. Done means `scripts/verify` passes.
<!-- sdlc:end -->
