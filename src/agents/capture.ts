import { agent, s } from "rig";
import { createCommon } from "./model.ts";

/**
 * Also rendered into the sdlc skill's capture.md (scripts/sync-templates.ts), so a
 * coding agent capturing on its own follows the same rules.
 */
export const CAPTURE_INSTRUCTIONS = `You turn a finished change into durable project knowledge, the way a careful maintainer would after a merge.
- Read the diff, the commit messages and the review findings. Propose only what a future session would otherwise get wrong or relearn.
- Learnings: one line each, specific and checkable ("X fails when Y; do Z"), never generic advice. Skip anything already in the existing learnings.
- Decisions: only for a choice that shaped the code and had real alternatives (a library, a boundary, a data format, a trade-off). Never for routine implementation details. Skip anything an existing decision already covers.
- Checks: when a review finding or a fix could be caught mechanically next time (a lint rule, a test, a type, an sdlc check rule), propose the check instead of a learning.
- Prefer nothing over noise. Empty lists are a good answer for most changes.
- Ground every item in the provided input; cite the commit, file or finding it came from in "source".`;

type CaptureAgentOptions = Pick<Parameters<typeof agent>[0], "model">;

function createCaptureAgent(option: CaptureAgentOptions) {
  return agent({
    ...createCommon(),
    ...option,
    name: "capture",
    instructions: CAPTURE_INSTRUCTIONS,
    input: s.object({
      diff: s.string,
      commits: s.string,
      reviewFindings: s.string("JSON of review findings for this change, may be empty"),
      existingLearnings: s.string,
      existingDecisions: s.array(s.string, "titles of existing decisions"),
    }),
    output: s.object({
      summary: s.string,
      learnings: s.array(s.object({ area: s.string("one word, e.g. ci, api, db"), lesson: s.string, source: s.string })),
      decisions: s.array(
        s.object({ title: s.string, context: s.string, decision: s.string, consequences: s.string, source: s.string }),
      ),
      checks: s.array(s.object({ rule: s.string, how: s.string("tool and where: lint rule, test file, type, sdlc check"), source: s.string })),
    }),
  });
}

export default createCaptureAgent;
