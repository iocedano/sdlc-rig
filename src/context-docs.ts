/**
 * Reads and writes the committed agent context in `.context/` (see src/check.ts for
 * the rules it must follow). Stages read architecture, conventions and accepted
 * decisions as input, and `plan` / `stories --spec` write their results here so the
 * next session builds on them instead of a throwaway report. `capture` appends
 * learnings (never rewrites them) and records decisions as `proposed`.
 *
 * Everything here is deterministic: the model's output is already schema-validated,
 * and file names, status fields and the index line are produced by code.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CaptureResult, PlanResult, StoriesResult } from "./agents.ts";
import { CONTEXT_DIR, frontmatter } from "./check.ts";
import { renderPlan, renderStories } from "./render.ts";

export const hasContext = (root: string) => existsSync(join(root, CONTEXT_DIR));

/** Repo-relative paths of the context a design stage should read: architecture, conventions, accepted decisions. */
export function contextInputs(root: string): string[] {
  if (!hasContext(root)) return [];
  const files = ["architecture.md", "conventions.md"].map((f) => `${CONTEXT_DIR}/${f}`);
  const decisions = join(root, CONTEXT_DIR, "decisions");
  if (existsSync(decisions)) {
    for (const f of readdirSync(decisions).filter((f) => /^\d{4}-.*\.md$/.test(f)).sort()) {
      const fm = frontmatter(readFileSync(join(decisions, f), "utf8"));
      if (fm?.["status"] === "accepted") files.push(`${CONTEXT_DIR}/decisions/${f}`);
    }
  }
  return files.filter((f) => existsSync(join(root, f)));
}

export function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return slug || "untitled";
}

const oneLine = (text: string, max = 120) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/** Adds one line for `entry` to .context/README.md unless it is already listed. Matches the index's style (table or list). */
async function addToIndex(root: string, entry: string, description: string): Promise<void> {
  const file = join(root, CONTEXT_DIR, "README.md");
  const index = existsSync(file) ? await readFile(file, "utf8") : "# .context index\n\n";
  if (index.includes(entry)) return;
  const row = /^\|.*\|\s*$/m.test(index) ? `| \`${entry}\` | ${description} |` : `- \`${entry}\`: ${description}`;
  await writeFile(file, `${index.replace(/\n*$/, "\n")}${row}\n`);
}

export class ContextExistsError extends Error {}

/** Writes `.context/plans/active/<slug>/plan.md` and `tasks.json`. Refuses to overwrite unless `force`. Returns the folder, repo-relative. */
export async function writePlan(root: string, feature: string, plan: PlanResult, opts: { force?: boolean; today?: string } = {}): Promise<string> {
  const slug = slugify(feature.split("\n")[0]!);
  const rel = `${CONTEXT_DIR}/plans/active/${slug}`;
  const dir = join(root, rel);
  if (existsSync(dir) && !opts.force) {
    throw new ContextExistsError(`${rel}/ already exists. Pass --force to replace it, or rename the feature`);
  }
  await mkdir(dir, { recursive: true });
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const header = [
    "---",
    `name: ${slug}`,
    `description: ${oneLine(plan.summary)}`,
    "status: draft",
    `started: ${today}`,
    "source: sdlc plan",
    "---",
    "",
    `Feature: ${oneLine(feature, 400)}`,
    "",
    "Draft from `sdlc plan`. Review it, edit what is wrong, and set `status: in-progress` when work starts. Task status lives in `tasks.json`.",
    "",
  ].join("\n");
  await writeFile(join(dir, "plan.md"), header + renderPlan(plan));
  const tasks = plan.tasks.map((t) => ({
    id: t.id,
    title: t.title,
    status: "todo",
    verify: t.verification,
    dependsOn: t.dependsOn,
    files: t.files,
    estimate: t.estimate,
  }));
  await writeFile(join(dir, "tasks.json"), JSON.stringify({ plan: slug, tasks }, null, 2) + "\n");
  await addToIndex(root, `plans/active/${slug}/`, `Plan (draft): ${oneLine(feature, 80)}`);
  return rel;
}

/** Writes `.context/specs/<slug>.md` from user stories. Refuses to overwrite unless `force`. Returns the file, repo-relative. */
export async function writeSpec(root: string, stories: StoriesResult, opts: { force?: boolean; today?: string } = {}): Promise<string> {
  const slug = slugify(stories.epic.title);
  const rel = `${CONTEXT_DIR}/specs/${slug}.md`;
  const file = join(root, rel);
  if (existsSync(file) && !opts.force) {
    throw new ContextExistsError(`${rel} already exists. Pass --force to replace it`);
  }
  await mkdir(join(root, CONTEXT_DIR, "specs"), { recursive: true });
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const header = [
    "---",
    `name: ${slug}`,
    `description: ${oneLine(stories.epic.goal)}`,
    "status: draft",
    `date: ${today}`,
    "source: sdlc stories",
    "---",
    "",
    "Draft from `sdlc stories --spec`. Answer the open questions before planning, then set `status: approved`.",
    "",
  ].join("\n");
  await writeFile(file, header + renderStories(stories));
  await addToIndex(root, `specs/${slug}.md`, `Spec (draft): ${oneLine(stories.epic.title, 80)}`);
  return rel;
}

const decisionFiles = (root: string) => {
  const dir = join(root, CONTEXT_DIR, "decisions");
  return existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{4}-.*\.md$/.test(f)).sort() : [];
};

/** "0003 Title (accepted)" for every decision, so capture doesn't propose one twice. */
export function decisionTitles(root: string): string[] {
  return decisionFiles(root).map((f) => {
    const fm = frontmatter(readFileSync(join(root, CONTEXT_DIR, "decisions", f), "utf8")) ?? {};
    return `${f.slice(0, 4)} ${fm["title"] ?? f} (${fm["status"] ?? "unknown"})`;
  });
}

/**
 * Appends capture results to `.context/`: one dated line per new learning (lines whose
 * lesson is already there are skipped), and one `proposed` decision file per decision,
 * numbered after the highest existing one. Returns the repo-relative files written.
 */
export async function writeCapture(root: string, capture: CaptureResult, opts: { today?: string } = {}): Promise<string[]> {
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const written: string[] = [];

  const learningsFile = join(root, CONTEXT_DIR, "learnings.md");
  const existing = existsSync(learningsFile) ? await readFile(learningsFile, "utf8") : "# Learnings\n";
  const fresh = capture.learnings.filter((l) => l.lesson.trim() && !existing.includes(oneLine(l.lesson, 400)));
  if (fresh.length) {
    const lines = fresh.map((l) => `- ${today} [${oneLine(l.area, 20)}] ${oneLine(l.lesson, 400)} (${oneLine(l.source, 120)})`);
    await writeFile(learningsFile, `${existing.replace(/\n*$/, "\n")}${lines.join("\n")}\n`);
    await addToIndex(root, "learnings.md", "One-line lessons, append only");
    written.push(`${CONTEXT_DIR}/learnings.md`);
  }

  let next = Math.max(0, ...decisionFiles(root).map((f) => Number(f.slice(0, 4)))) + 1;
  for (const d of capture.decisions.filter((d) => d.title.trim())) {
    const id = String(next++).padStart(4, "0");
    const name = `${id}-${slugify(d.title)}.md`;
    const body = [
      "---",
      `id: ${id}`,
      `title: ${oneLine(d.title)}`,
      "status: proposed",
      `date: ${today}`,
      "source: sdlc capture",
      "---",
      `# ${id}. ${oneLine(d.title)}`,
      "",
      "## Context",
      d.context.trim(),
      "",
      "## Decision",
      d.decision.trim(),
      "",
      "## Consequences",
      d.consequences.trim(),
      "",
      `Source: ${oneLine(d.source, 200)}`,
      "",
    ].join("\n");
    await mkdir(join(root, CONTEXT_DIR, "decisions"), { recursive: true });
    await writeFile(join(root, CONTEXT_DIR, "decisions", name), body);
    await addToIndex(root, `decisions/${name}`, `proposed: ${oneLine(d.title, 80)}`);
    written.push(`${CONTEXT_DIR}/decisions/${name}`);
  }
  return written;
}
