/**
 * Writes generated blocks into the templates, between `<!-- sdlc:<name>:start -->` and
 * `<!-- sdlc:<name>:end -->`: the stage table from src/mcp.ts, and the plan, stories and
 * capture agent instructions, so the skill and the agents share one source.
 *
 *   npm run templates            # rewrite the generated blocks
 *   npm run templates -- --check # exit 1 if any block is out of date
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CAPTURE_INSTRUCTIONS } from "../src/agents/capture.ts";
import { PLAN_INSTRUCTIONS } from "../src/agents/plan.ts";
import { STORIES_INSTRUCTIONS } from "../src/agents/stories.ts";
import { stageTable } from "../src/mcp.ts";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");

const tidy = (prompt: string) => prompt.split("\n").map((l) => l.trim()).join("\n");

/** Each generated block: its marker name, its content, and the templates that embed it. */
const BLOCKS: Array<{ marker: string; content: () => string; files: string[] }> = [
  {
    marker: "stages",
    content: stageTable,
    files: ["templates/.agents/skills/sdlc/stages.md", "templates/.claude/skills/sdlc/stages.md", "templates/.cursor/rules/sdlc.mdc"],
  },
  {
    marker: "prompt:plan",
    content: () => tidy(PLAN_INSTRUCTIONS),
    files: ["templates/.agents/skills/sdlc/planning.md", "templates/.claude/skills/sdlc/planning.md"],
  },
  {
    marker: "prompt:stories",
    content: () => tidy(STORIES_INSTRUCTIONS),
    files: ["templates/.agents/skills/sdlc/specs.md", "templates/.claude/skills/sdlc/specs.md"],
  },
  {
    marker: "prompt:capture",
    content: () => tidy(CAPTURE_INSTRUCTIONS),
    files: ["templates/.agents/skills/sdlc/capture.md", "templates/.claude/skills/sdlc/capture.md"],
  },
];

/** Returns the files whose generated blocks are out of date; rewrites them when `write` is set. */
export async function syncTemplates(write: boolean): Promise<string[]> {
  const stale = new Set<string>();
  for (const block of BLOCKS) {
    const start = `<!-- sdlc:${block.marker}:start -->`;
    const end = `<!-- sdlc:${block.marker}:end -->`;
    for (const rel of block.files) {
      const path = join(ROOT, rel);
      const text = await readFile(path, "utf8");
      const s = text.indexOf(start);
      const e = text.indexOf(end);
      if (s === -1 || e < s) throw new Error(`${rel}: missing ${start} ... ${end}`);
      const next = `${text.slice(0, s + start.length)}\n${block.content()}\n${text.slice(e)}`;
      if (next === text) continue;
      stale.add(rel);
      if (write) await writeFile(path, next);
    }
  }
  return [...stale];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const stale = await syncTemplates(!check);
  for (const rel of stale) console.error(`${check ? "out of date" : "updated"} ${rel}`);
  if (check && stale.length) process.exitCode = 1;
}
