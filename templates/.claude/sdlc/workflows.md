# Staged flow: tiers, workflows and gates

Used by `/sdlc-flow`. Edit this file for each repo: the sensitive paths, checkpoints and tier models are yours to set.

## Tiers

Tiers are roles. Each stage runs on the cheapest tier that can do it well.

| Tier | Model alias | Stages |
| --- | --- | --- |
| scout | haiku | history, docs |
| analyst | sonnet | scenarios, plan, tests, implement, review |
| auditor | opus | security |

Each sub-agent file in `.claude/agents/sdlc-*.md` carries its alias on the `model:` line. To change a tier's model, change this table and those lines. To run one stage a tier up, pass a different `model` when you delegate (see Escalation).

The same tiers apply to the `sdlc` CLI, which reads `SDLC_MODEL_SCOUT`, `SDLC_MODEL_ANALYST` and `SDLC_MODEL_AUDITOR`.

## Stages and their sub-agents

| Stage | Sub-agent | Handoff file |
| --- | --- | --- |
| history | `sdlc-history-analyzer` | `NN-history.handoff.md` |
| scenarios | `sdlc-scenario-writer` | `NN-scenarios.handoff.md` |
| plan | `sdlc-story-planner` | `NN-plan.handoff.md` |
| tests | `sdlc-test-writer` | `NN-tests.handoff.md` |
| implement | `sdlc-implementer` | `NN-implement.handoff.md` |
| review | `sdlc-code-reviewer` | `NN-review.handoff.md` |
| security | `sdlc-security-reviewer` | `NN-security.handoff.md` |
| docs | `sdlc-docs-writer` | `NN-docs.handoff.md` |

`NN` is the stage's position in the chosen order, starting at 01.

## Workflows

**spec**: spec-driven. The spec is the source of truth.
Order: history, plan, implement, review, security, docs.
Gate after review: every acceptance criterion in `spec.md` maps to code or a test.

**tdd**: test-driven. The tests are the source of truth.
Order: history, plan, tests, implement, review, security, docs.
Gate after tests: new tests exist, and they fail for the expected reason.
Gate after implement: the new tests pass and the existing tests still pass. Run the repo's test command.

**bdd**: behavior-driven. The scenarios are the source of truth.
Order: history, scenarios, plan, tests, implement, review, security, docs.
Gate after scenarios: the user approves them in plain language.
Gate after tests: each test traces to exactly one scenario.

## Gates

Run gates by command, not by judgment, whenever a command can answer them. Get the test command from the repo (`package.json` scripts, `Makefile`, `pyproject.toml`, or the user) and branch on the exit code:

- tests exist and fail for the expected reason: run the new tests and read the failure output
- new tests pass and existing tests still pass: run the full suite
- every acceptance criterion maps to code or a test: write the mapping as `criterion -> path:line` into the review handoff's Artifacts notes and stop if any criterion has no entry

If no test command can be found, ask the user once instead of guessing.

## Checkpoints

Stop and wait for the user after: plan, scenarios (bdd only), security, and a final pre-merge stop once every stage is done. Show only the handoff's Decision and Open questions. At the pre-merge stop, also show `git diff --stat <base>`, the last test result and the stages that were skipped.

## When the security stage runs

Run it when any of these is true, otherwise skip it and say that you skipped it and why:

- a changed file matches a sensitive path below. List changed files with `git diff --name-only <base>` (working tree against the base branch, so uncommitted edits count) plus `git ls-files --others --exclude-standard` for new untracked files. Never rely on `<base>...HEAD` alone: the implementer leaves its edits uncommitted
- the review handoff has `risk: medium` or `risk: high`
- the user asked for it

Sensitive paths (edit for your repo):

- `**/auth/**`
- `**/payments/**`
- `**/migrations/**`
- `**/secrets/**`
- `**/pii/**`
- `**/*.env*`

## Escalation

Escalate by evidence, never by default.

- A handoff with `confidence: low`: run that stage once more, one tier up (scout to analyst, analyst to auditor), by delegating again with a `model` override. If it is already on the auditor tier, or the second run is still low, stop and ask the user.
- Implement fails the same tests twice: re-run implement one tier up.
- A handoff fails `npx sdlc handoff-check`: send the reasons back to the same sub-agent once, then stop.
