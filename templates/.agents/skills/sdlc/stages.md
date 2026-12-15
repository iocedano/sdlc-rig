# sdlc stages

Every stage writes `.sdlc/reports/<name>.md` and `.json`. MCP tools are on the `sdlc` server. The CLI fallback is `npx --no sdlc <stage>`.

<!-- sdlc:stages:start -->
| Stage | MCP tool and inputs | CLI fallback | Report |
|---|---|---|---|
| User stories | `sdlc_stories` `idea` `spec?` (`spec` also writes `.context/specs/<slug>.md`; CLI also takes `--file <path>`) | `stories "<idea>"` | `stories.md` |
| Technical plan | `sdlc_plan` `feature` (uses `stories.json` and `.context/` if present; writes `.context/plans/active/<slug>/` when `.context/` exists) | `plan "<feature>"` | `plan.md` |
| Code review | `sdlc_review` `base?` | `review [--base <branch>]` | `review.md` |
| Tests | `sdlc_test` `base?` (runs `SDLC_TEST_CMD` or the detected command) | `test [--cmd "<command>"]` | `tests.md` |
| Security | `sdlc_security` `base?` `compliance?` (e.g. `HIPAA,PCI-DSS`) | `security [--compliance <list>]` | `security.md` |
| Release notes | `sdlc_release` `from?` (a tag) | `release [--from <tag>]` | `release.md` |
| Onboarding | `sdlc_inception` (this repo only) | `inception [path]` | `inception.md` |
| Pre-PR check | `sdlc_pr` `base?` (review + tests + security) | `pr [--base <branch>]` | `pr.md` |
| Capture | `sdlc_capture` `base?` (after a change; appends `.context/learnings.md`, writes proposed decisions) | `capture [--base <branch>]` | `capture.md` |

All tools also take `engine?` (`auto`, `cursor`, `anthropic`, `codex`, `gemini`, `copilot`, `mock`). Leave it unset: the default comes from `SDLC_ENGINE`.
<!-- sdlc:stages:end -->
