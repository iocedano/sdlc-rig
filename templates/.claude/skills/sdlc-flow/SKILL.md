---
name: sdlc-flow
description: Run a task through the staged flow, one sub-agent per stage on the cheapest model tier, with short handoff files and human checkpoints. Style: spec, tdd or bdd.
argument-hint: "<spec|tdd|bdd> <task>"
disable-model-invocation: true
allowed-tools: Bash(npx sdlc handoff-check *)
---
# SDLC: staged flow with sub-agents

Run a task through the stages below, one sub-agent per stage, passing only short handoff files between them. This saves tokens: each sub-agent does its reading in its own context, and I only see the conclusions.

My input: $ARGUMENTS

The first word picks the style: `spec`, `tdd` or `bdd`. If it is none of these, use `spec` and treat the whole input as the task.

1. Read `.claude/sdlc/workflows.md` for the stage order, tiers, sensitive paths, checkpoints and escalation rules. Read `.claude/sdlc/handoff.md` once so you know the format.
2. Pick a short kebab-case task id. Write the task to `.sdlc/work/<task-id>/spec.md`: goal, acceptance criteria, constraints, and what is out of scope. If my input is too thin to write acceptance criteria, ask me one question before starting.
3. For each stage in order, delegate to its sub-agent (named in workflows.md). The brief holds only the task id, the spec path, the previous handoff path, and the path to write this stage's handoff (`.sdlc/work/<task-id>/NN-<stage>.handoff.md`). Do not paste file contents, diffs or earlier results into the brief.
4. When a stage returns, run `npx sdlc handoff-check <handoff>`. If it fails, send the reasons back to the same sub-agent once. If it still fails, stop and show me.
5. Read only the handoff file, not the sub-agent's working. Run the stage's gate by command as described under Gates in workflows.md, and apply the escalation rules there. Decide whether the security stage runs from the changed-file list rules in workflows.md, not from the committed diff alone.
6. At a checkpoint, stop. Show me the handoff's Decision and Open questions, nothing else, and wait for my go-ahead before the next stage.
7. When the last stage is done, make the pre-merge stop from workflows.md: list the handoff paths, `git diff --stat`, the last test result, skipped stages and anything still open, then wait for my go-ahead. Do not commit, push or merge on my behalf. Do not recap the work.

If a stage cannot continue, say which one and why, and leave the handoffs in place so the flow can resume from there.
