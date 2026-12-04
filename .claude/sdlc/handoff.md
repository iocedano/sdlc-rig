# Handoff format

Every stage of the staged flow ends by writing one handoff file. The next stage reads that file and the spec, never the conversation behind it. Keep it under 400 tokens; `npx sdlc handoff-check <file>` enforces the fields and the cap.

Path: `.sdlc/work/<task-id>/<NN>-<stage>.handoff.md`. Longer detail goes to `.sdlc/work/<task-id>/notes/<stage>.md` and is linked from Artifacts.

| Field | What it holds | Rule |
| --- | --- | --- |
| `confidence` (front matter) | high, medium or low | Low makes the orchestrator re-run the stage one tier up |
| `risk` (front matter) | low, medium or high | Medium or high makes the security stage run |
| Decision | What this stage concluded | One to three sentences |
| Artifacts | Files produced or changed | Paths and a few words, never contents |
| Open questions | What a human must answer | Shown to the user at checkpoints |
| Risks | What could go wrong next | Name any sensitive path touched |
| Next inputs | Exactly what the next stage should read | Paths and behaviors to cover |

Example (illustrative):

```markdown
---
stage: plan
task: add-login-rate-limit
tier_used: analyst
confidence: high
risk: medium
---
## Decision
Rate-limit login by IP and by account, with backoff after repeated lockouts.

## Artifacts
- .sdlc/work/add-login-rate-limit/plan.md (tasks and acceptance criteria)
- src/auth/rateLimiter.ts (planned, new file)

## Open questions
- Should a locked account notify its owner by email?

## Risks
- Touches src/auth/**, so the security stage is required
- Shared office IPs could lock out legitimate users

## Next inputs
- spec.md, plan.md and this file
- Behaviors to test: lockout, reset after the window, per-IP vs per-account
```
