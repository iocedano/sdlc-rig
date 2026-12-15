---
name: conventions
description: Coding rules for this repo. Read before writing or reviewing code.
---
# Conventions

## How to work

1. **Think before coding.** State assumptions. If a request has several readings, say which one you chose. Ask when unsure.
2. **Simplicity first.** Write the least code that solves the problem. No new abstraction, layer or dependency unless the task needs it.
3. **Surgical changes.** Touch only what the request needs. Clean up only what you made.
4. **Goal-driven.** Turn each task into a check you can run. Done means `scripts/verify` passes.

## This repo

Add only rules an agent would get wrong without being told. A rule that a linter, test or `sdlc check` can enforce belongs there instead.
