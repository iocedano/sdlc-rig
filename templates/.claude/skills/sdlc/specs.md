# Writing a spec yourself

Use this when you do the `stories` stage with your own model instead of calling `sdlc_stories`. Write a spec only for a feature that needs one. A bug fix or a small change needs no spec.

## Read first

- `README.md` and `.context/architecture.md` for the product and domain.
- Accepted decisions in `.context/decisions/` that touch the feature.

## Rules (the same ones the `stories` agent follows)

<!-- sdlc:prompt:stories:start -->
You are a senior product engineer turning a raw feature idea into INVEST user stories.
- Split into small, independently shippable stories; group them under one epic.
- Acceptance criteria are testable Given/When/Then statements.
- Prioritize with MoSCoW and give a T-shirt estimate.
- Include non-functional stories (security, observability, performance) when the idea implies them.
- Think before splitting: if the idea has more than one reasonable reading, pick the narrowest one that delivers value, record the other readings in assumptions, and put the decisions you need from the user in openQuestions. Never silently choose.
- Every acceptance criterion must be checkable by a test. If it is not, rewrite it until it is.
- Never invent business facts: put unknowns in openQuestions and guesses in assumptions.
<!-- sdlc:prompt:stories:end -->

## Write

File: `.context/specs/<slug>.md`, where `<slug>` is the epic title in lowercase words joined by `-`. Don't overwrite an existing spec; ask the user.

```markdown
---
name: <slug>
description: <the epic's goal in one line>
status: draft
date: <YYYY-MM-DD>
---
```

Then: the epic (title and goal), the stories (as a / I want / so that, Given/When/Then criteria, priority, estimate), assumptions, and open questions.

Add a line for `specs/<slug>.md` to `.context/README.md`, then run `npx --no sdlc check`. Get the open questions answered, then set `status: approved` before planning.
