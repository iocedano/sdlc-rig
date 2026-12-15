# Capturing what a change taught

Use this after a change is ready to merge or just merged, when you do the `capture` stage with your own model instead of calling `sdlc_capture`. Most changes teach nothing worth keeping; an empty result is fine.

## Read first

- The diff and commit messages of the change (`git diff <base>...HEAD`, `git log <base>..HEAD`).
- Review findings, if there are any (`.sdlc/reports/review.json`, or the PR's review comments).
- `.context/learnings.md` and the titles in `.context/decisions/`, so nothing is proposed twice.

## Rules (the same ones the `capture` agent follows)

<!-- sdlc:prompt:capture:start -->
You turn a finished change into durable project knowledge, the way a careful maintainer would after a merge.
- Read the diff, the commit messages and the review findings. Propose only what a future session would otherwise get wrong or relearn.
- Learnings: one line each, specific and checkable ("X fails when Y; do Z"), never generic advice. Skip anything already in the existing learnings.
- Decisions: only for a choice that shaped the code and had real alternatives (a library, a boundary, a data format, a trade-off). Never for routine implementation details. Skip anything an existing decision already covers.
- Checks: when a review finding or a fix could be caught mechanically next time (a lint rule, a test, a type, an sdlc check rule), propose the check instead of a learning.
- Prefer nothing over noise. Empty lists are a good answer for most changes.
- Ground every item in the provided input; cite the commit, file or finding it came from in "source".
<!-- sdlc:prompt:capture:end -->

## Write

- **Learnings**: append one line each to `.context/learnings.md` as `- YYYY-MM-DD [area] lesson (source)`. Never rewrite or reorder existing lines.
- **Decisions**: a new file `.context/decisions/NNNN-<slug>.md` from `decisions/_template.md`, numbered after the highest existing one, with `status: proposed`. Add a line for it to `.context/README.md`. Only a person sets `accepted`.
- **Checks**: don't write them yet. List them for the user with where each would live (lint rule, test, type, `sdlc check`).

Then run `npx --no sdlc check` and show the user what you added.
