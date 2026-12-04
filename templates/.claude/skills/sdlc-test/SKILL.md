---
name: sdlc-test
description: Run the project's tests through the sdlc CLI, diagnose failures and offer to add missing tests.
argument-hint: "[test command]"
disable-model-invocation: true
allowed-tools: Bash(npx sdlc test *)
---
# SDLC: tests

Run the tests. Test command from me, if any: $ARGUMENTS

1. Run: `npx sdlc test` (add `--cmd "<command>"` if I gave a test command).
2. Open `.sdlc/reports/tests.md`.
3. If tests fail, fix the most likely root cause first, then re-run the test command to confirm.
4. Offer to add the missing tests it lists, following the existing test style.
