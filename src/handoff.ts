/**
 * Validates the handoff files that sub-agents pass between stages (see templates/.claude/sdlc/handoff.md).
 * A handoff is a short Markdown file: a front-matter block, then five fixed sections. The size cap is
 * what keeps stage-to-stage context small, so the check fails when a file is over it.
 */

export const DEFAULT_MAX_TOKENS = 400;
export const HANDOFF_SECTIONS = ["Decision", "Artifacts", "Open questions", "Risks", "Next inputs"] as const;
const CONFIDENCE = ["high", "medium", "low"];
const RISK = ["low", "medium", "high"];

/** Rough estimate (about 4 characters per token). Good enough for a cap; it is not a tokenizer. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

export function checkHandoff(text: string, maxTokens = DEFAULT_MAX_TOKENS): string[] {
  const problems: string[] = [];

  const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!front) {
    problems.push("missing front matter (a --- block with stage, task, confidence and risk)");
  } else {
    const meta = new Map<string, string>();
    for (const line of front[1]!.split(/\r?\n/)) {
      const m = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
      if (m) meta.set(m[1]!, m[2]!.trim());
    }
    for (const key of ["stage", "task"]) {
      if (!meta.get(key)) problems.push(`front matter needs "${key}"`);
    }
    if (!CONFIDENCE.includes(meta.get("confidence") ?? "")) {
      problems.push(`confidence must be one of ${CONFIDENCE.join(", ")}`);
    }
    if (!RISK.includes(meta.get("risk") ?? "")) {
      problems.push(`risk must be one of ${RISK.join(", ")}`);
    }
  }

  for (const name of HANDOFF_SECTIONS) {
    if (!new RegExp(`^## ${name}\\s*$`, "mi").test(text)) problems.push(`missing section "## ${name}"`);
  }

  const tokens = estimateTokens(text);
  if (tokens > maxTokens) problems.push(`about ${tokens} tokens; the cap is ${maxTokens}. Cut it down, and put detail in a notes file`);

  return problems;
}
