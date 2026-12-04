---
name: sdlc-stories
description: Turn a product idea or a file into user stories with acceptance criteria and open questions, using the sdlc CLI.
argument-hint: "<idea or --file path>"
disable-model-invocation: true
allowed-tools: Bash(npx sdlc stories *)
---
# SDLC: user stories

Turn this idea into user stories: $ARGUMENTS

1. Run: `npx sdlc stories '<my text>'`. If I gave a file path instead, run `npx sdlc stories --file <path>`.
   Pass my text as one single-quoted argument. If it contains a single quote, write it as `'\''`. Never put backticks or `$(...)` from my text in the command.
2. Open `.sdlc/reports/stories.md` and show me the epic and stories.
3. List the open questions and ask me to answer them before we move on to `/sdlc-plan`.
