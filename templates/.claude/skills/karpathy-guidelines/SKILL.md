---
name: karpathy-guidelines
description: Four coding guidelines against common LLM mistakes: think before coding, simplicity first, surgical changes, goal-driven execution. Apply when writing, reviewing or changing code.
---
Source: multica-ai/andrej-karpathy-skills (MIT), summarized.

1. **Think before coding.** Do not assume and do not hide confusion. State your reading of the request and any assumptions. If several readings fit, name them and pick the narrowest that delivers value, or ask. Surface tradeoffs and say when something is unclear.
2. **Simplicity first.** Write the minimum code that solves the problem. No features, abstractions, configuration or error handling the request did not ask for. If 50 lines would do, do not write 200.
3. **Surgical changes.** Touch only what the request requires. Match the existing style. Do not refactor or reformat code you are not changing. Remove only the dead code your own change created, and mention other dead code instead of deleting it.
4. **Goal-driven execution.** Turn each task into a check you can run: a failing test that passes, a command with an expected output. For a bug, write the regression test first. Loop until the check passes, and report what you ran.

Signs it is working: small diffs, fewer rewrites, questions before the work instead of after, and every change traceable to the request.
