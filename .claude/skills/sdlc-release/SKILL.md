---
name: sdlc-release
description: Draft release notes and a proposed version from the commits since the last tag, using the sdlc CLI.
argument-hint: "[--from tag] [notes]"
disable-model-invocation: true
allowed-tools: Bash(npx sdlc release *)
---
# SDLC: release notes

Draft release notes. Notes from me, if any: $ARGUMENTS

1. Run: `npx sdlc release` (add `--from <tag>` if I named one).
2. Open `.sdlc/reports/release.md` and show me the proposed version and notes.
3. If I approve, add the notes to the top of `CHANGELOG.md`. Do not create tags or bump versions unless I ask.
