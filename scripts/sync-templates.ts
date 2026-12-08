/**
 * Writes the stage table from src/mcp.ts into every template that lists the stages,
 * between `<!-- sdlc:stages:start -->` and `<!-- sdlc:stages:end -->`.
 *
 *   npm run templates            # rewrite the tables
 *   npm run templates -- --check # exit 1 if any table is out of date
 */
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stageTable } from "../src/mcp.ts";

const START = "<!-- sdlc:stages:start -->";
const END = "<!-- sdlc:stages:end -->";
const ROOT = join(fileURLToPath(import.meta.url), "..", "..");

export const STAGE_TABLE_FILES = [
  "templates/.agents/skills/sdlc/stages.md",
  "templates/.claude/skills/sdlc/stages.md",
  "templates/.cursor/rules/sdlc.mdc",
];

/** Returns the files whose table differs from stageTable(); rewrites them when `write` is set. */
export async function syncStageTables(write: boolean): Promise<string[]> {
  const stale: string[] = [];
  for (const rel of STAGE_TABLE_FILES) {
    const path = join(ROOT, rel);
    const text = await readFile(path, "utf8");
    const s = text.indexOf(START);
    const e = text.indexOf(END);
    if (s === -1 || e < s) throw new Error(`${rel}: missing ${START} ... ${END}`);
    const next = `${text.slice(0, s + START.length)}\n${stageTable()}\n${text.slice(e)}`;
    if (next === text) continue;
    stale.push(rel);
    if (write) await writeFile(path, next);
  }
  return stale;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes("--check");
  const stale = await syncStageTables(!check);
  for (const rel of stale) console.error(`${check ? "out of date" : "updated"} ${rel}`);
  if (check && stale.length) process.exitCode = 1;
}
