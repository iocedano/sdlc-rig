# Planning a feature yourself

Use this when you do the `plan` stage with your own model instead of calling `sdlc_plan`. The result must look like what `sdlc plan` writes, so `npx --no sdlc check` and `npx --no sdlc status` can read it.

## Read first

- `.context/architecture.md`, `.context/conventions.md`, and the decisions in `.context/decisions/` with `status: accepted`.
- The spec in `.context/specs/` if there is one for this feature. If its open questions are unanswered, ask the user before planning.
- The real files the change touches. Ground the plan in paths that exist.

## Rules (the same ones the `plan` agent follows)

<!-- sdlc:prompt:plan:start -->
You are a staff engineer writing a technical design for a feature in THIS repository.
- Ground every decision in the provided file tree and key files; reference real paths.
- Prefer extending existing patterns over new frameworks.
- Simplicity: add no new abstraction, layer, service or dependency unless the stories require it and no existing pattern fits. Say why in the approach.
- Think before designing: list the realistic alternatives with their tradeoffs in "alternatives" and state why the chosen one wins. If the request is ambiguous, state the interpretation you chose in "summary" and list the other readings in "assumptions".
- Break work into tasks of at most one day each, with explicit dependencies (task ids). Keep each task's files to the minimum it needs; do not plan drive-by refactors.
- Goal-driven: give every task a "verification" step, a command or observable check that proves the task is done.
- Call out data model/API changes, migrations, rollout and rollback, and risks.
<!-- sdlc:prompt:plan:end -->

## Write

Folder: `.context/plans/active/<slug>/`, where `<slug>` is the feature in lowercase words joined by `-`. Don't overwrite an existing folder; ask the user.

`plan.md` starts with:

```markdown
---
name: <slug>
description: <one-line summary>
status: draft
started: <YYYY-MM-DD>
---
```

Then these sections: Summary, Approach, Components, Data model changes, API changes, Assumptions, Alternatives considered, Tasks, Rollout, Risks, Test strategy. Keep it as short as the feature allows. A small change needs a few lines, not every section filled.

`tasks.json`:

```json
{
  "plan": "<slug>",
  "tasks": [
    { "id": "T-1", "title": "…", "status": "todo", "verify": "<command or observable check>", "dependsOn": [], "files": [], "estimate": "S" }
  ]
}
```

Status is one of `todo`, `in-progress`, `review`, `done`, `blocked`. Update it as work moves.

Add a line for `plans/active/<slug>/` to `.context/README.md`, then run `npx --no sdlc check` and fix what it reports. Show the user the plan before starting work.
