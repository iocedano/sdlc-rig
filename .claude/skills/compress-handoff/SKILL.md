---
name: compress-handoff
description: Use before writing any stage handoff file or any message from one agent to another. Keeps handoffs inside the fixed fields and the token cap.
---

Follow these rules when you write a handoff (format: `.claude/sdlc/handoff.md`).

1. Fill only the fixed fields: `confidence` and `risk` in the front matter, then Decision, Artifacts, Open questions, Risks and Next inputs.
2. Replace code, logs and stack traces with `path:line` references.
3. Drop anything the next stage can read from `spec.md` or from files it will open anyway.
4. No preamble, no restating the task, no summary of your own inputs.
5. Stay under 400 tokens. If you are over, cut Decision prose and Risks first. Never cut Open questions.
6. If the detail matters, write it to `.sdlc/work/<task-id>/notes/<stage>.md` and link that path under Artifacts.
7. Run `npx sdlc handoff-check <your handoff file>` before you finish, and fix what it reports.
8. Your final message is one line: the handoff path, then `confidence` and `risk`. Nothing else.
