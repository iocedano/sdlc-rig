# sdlc stages

Every stage writes `.sdlc/reports/<name>.md` and `.json`. MCP tools are on the `sdlc` server. The CLI fallback is `npx --no sdlc <stage>`.

| Stage | MCP tool and inputs | CLI fallback | Report |
|---|---|---|---|
| User stories | `sdlc_stories` `idea` | `stories "<idea>"` or `stories --file <path>` | `stories.md` |
| Technical plan | `sdlc_plan` `feature` (uses `stories.json` if present) | `plan "<feature>"` | `plan.md` |
| Code review | `sdlc_review` `base?` | `review [--base <branch>]` | `review.md` |
| Tests | `sdlc_test` `base?` (runs `SDLC_TEST_CMD` or the detected command) | `test [--cmd "<command>"]` | `tests.md` |
| Security | `sdlc_security` `base?` `compliance?` (e.g. `HIPAA,PCI-DSS`) | `security [--compliance <list>]` | `security.md` |
| Release notes | `sdlc_release` `from?` (a tag) | `release [--from <tag>]` | `release.md` |
| Pre-PR check | `sdlc_pr` `base?` (review + tests + security) | `pr [--base <branch>]` | `pr.md` |
| Onboarding | `sdlc_inception` (this repo only) | `inception [path]` | `inception.md` |

All tools also take `engine?` (`anthropic`, `codex`, `cursor`, `mock`). Leave it unset: the default comes from `SDLC_ENGINE`.
