/**
 * Deterministic checks for a repo's agent context: AGENTS.md and .context/.
 * No model is involved. Every problem carries a `fix` written for the agent that
 * will read it, so the error message doubles as the instruction.
 *
 * `sdlc status` lives here too: it reads the same files to say what is in flight.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

export const CONTEXT_DIR = ".context";
export const AGENTS_MAX_LINES = 100;
const ADR_STATUS = ["proposed", "accepted", "superseded"];
const TASK_STATUS = ["todo", "in-progress", "review", "done", "blocked"];

export type Problem = { file: string; message: string; fix: string };

/** `key: value` pairs from a leading `---` block. Values lose trailing `# comments`. */
export function frontmatter(text: string): Record<string, string> | undefined {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return undefined;
  const out: Record<string, string> = {};
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]!] = kv[2]!.replace(/\s+#.*$/, "").trim();
  }
  return out;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const rel = (root: string, p: string) => relative(root, p).split(sep).join("/");

/**
 * Relative Markdown links and backticked repo paths that no longer exist.
 * Plans and specs describe files that don't exist yet, so only their links are checked.
 */
function brokenRefs(root: string, file: string, text: string): Problem[] {
  const problems: Problem[] = [];
  const body = text.replace(/```[\s\S]*?```/g, ""); // code blocks show examples, not references
  const name = rel(root, file);

  for (const [, target] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:|^#/i.test(target!)) continue;
    const path = target!.split("#")[0]!;
    if (path && !existsSync(resolve(dirname(file), path))) {
      problems.push({ file: name, message: `link to ${path} is broken`, fix: `point the link at an existing file or remove it` });
    }
  }

  const forward = /^\.context\/(plans|specs)\//.test(name);
  for (const ref of forward ? [] : repoPaths(root, file, body)) {
    if (!ref.found) {
      problems.push({ file: name, message: `refers to \`${ref.path}\`, which does not exist`, fix: `update the path to where it lives now, or drop the reference if the thing is gone` });
    }
  }
  return problems;
}

/**
 * Backticked repo paths in a doc, and the repo-relative file each resolves to (if any).
 * Only paths whose first folder exists at the repo root (src/..., scripts/...) count, so
 * paths that describe other projects (.claude/... in a template) are left alone.
 */
function repoPaths(root: string, file: string, body: string): Array<{ path: string; found?: string }> {
  const refs: Array<{ path: string; found?: string }> = [];
  for (const [, token] of body.matchAll(/`([^`\s]+)`/g)) {
    if (/[<>*{}$]|NNNN/.test(token!) || !token!.includes("/")) continue;
    const path = token!.replace(/:\d+$/, "");
    const first = path.split("/")[0]!;
    if (!first || first === "." || first === ".." || !existsSync(join(root, first)) || !statSync(join(root, first)).isDirectory()) continue;
    const found = [join(root, path), resolve(dirname(file), path), join(root, CONTEXT_DIR, path)].find((c) => existsSync(c));
    refs.push({ path, found: found && rel(root, found) });
  }
  return refs;
}

export type Warning = { file: string; message: string };
export const STALE_COMMITS = 10;

const gitOut = (root: string, args: string[]) => {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

/**
 * Docs that describe code which has moved on: AGENTS.md and the descriptive files in
 * .context/ (not plans, specs, decisions or logs), when at least STALE_COMMITS commits
 * changed the paths they mention since the doc itself last changed. Warnings only:
 * the code may have changed in ways the doc never described.
 */
export function staleDocs(root: string, threshold = STALE_COMMITS): Warning[] {
  const ctx = join(root, CONTEXT_DIR);
  const docs = [join(root, "AGENTS.md"), ...walk(ctx)].filter((f) => {
    const name = rel(root, f);
    return name.endsWith(".md") && existsSync(f) && !/^\.context\/(plans|specs|decisions)\/|^\.context\/(README|progress|learnings)\.md$/.test(name);
  });
  const warnings: Warning[] = [];
  for (const doc of docs) {
    const name = rel(root, doc);
    const since = gitOut(root, ["log", "-1", "--format=%H", "--", name]);
    if (!since) continue;
    const paths = [...new Set(repoPaths(root, doc, readFileSync(doc, "utf8").replace(/```[\s\S]*?```/g, "")).flatMap((r) => (r.found && r.found !== name ? [r.found] : [])))];
    if (!paths.length) continue;
    const count = Number(gitOut(root, ["rev-list", "--count", `${since}..HEAD`, "--", ...paths]) || 0);
    if (count >= threshold) {
      warnings.push({ file: name, message: `${count} commits changed paths it describes (${paths.slice(0, 3).join(", ")}${paths.length > 3 ? ", ..." : ""}) since it was last updated; check it still matches` });
    }
  }
  return warnings;
}

/** Plain lines, or GitHub Actions annotations when running there. */
export function renderWarnings(warnings: Warning[]): string {
  if (!warnings.length) return "";
  if (process.env["GITHUB_ACTIONS"]) return warnings.map((w) => `::warning file=${w.file}::${w.message}`).join("\n") + "\n";
  return `sdlc check: ${warnings.length} doc${warnings.length === 1 ? "" : "s"} may be stale\n${warnings.map((w) => `- ${w.file}: ${w.message}`).join("\n")}\n`;
}

function checkDecisions(root: string, dir: string): Problem[] {
  const problems: Problem[] = [];
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{4}-.*\.md$/.test(f)) : [];
  const ids = new Set(files.map((f) => f.slice(0, 4)));
  for (const f of files) {
    const name = rel(root, join(dir, f));
    const fm = frontmatter(readFileSync(join(dir, f), "utf8"));
    if (!fm) {
      problems.push({ file: name, message: "has no frontmatter", fix: "copy the header from decisions/_template.md" });
      continue;
    }
    for (const key of ["id", "title", "status", "date"]) {
      if (!fm[key]) problems.push({ file: name, message: `frontmatter is missing \`${key}\``, fix: `add \`${key}:\` as in decisions/_template.md` });
    }
    if (fm["id"] && fm["id"] !== f.slice(0, 4)) {
      problems.push({ file: name, message: `id ${fm["id"]} does not match the file name`, fix: `set \`id: ${f.slice(0, 4)}\`` });
    }
    if (fm["status"] && !ADR_STATUS.includes(fm["status"])) {
      problems.push({ file: name, message: `status "${fm["status"]}" is not one of ${ADR_STATUS.join(", ")}`, fix: "use one of those values" });
    }
    if (fm["status"] === "superseded" && !ids.has(fm["superseded_by"] ?? "")) {
      problems.push({ file: name, message: "is superseded but `superseded_by` names no existing decision", fix: "set `superseded_by:` to the id of the decision that replaces it" });
    }
  }
  return problems;
}

type Task = { id?: unknown; title?: unknown; status?: unknown; verify?: unknown; dependsOn?: unknown };

function readTasks(file: string): { tasks: Task[]; error?: string } {
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    if (!Array.isArray(data?.tasks)) return { tasks: [], error: "has no `tasks` array" };
    return { tasks: data.tasks };
  } catch (e) {
    return { tasks: [], error: `is not valid JSON (${(e as Error).message})` };
  }
}

function checkPlans(root: string, dir: string): Problem[] {
  const problems: Problem[] = [];
  if (!existsSync(dir)) return problems;
  for (const plan of readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const planDir = join(dir, plan.name);
    if (!existsSync(join(planDir, "plan.md"))) {
      problems.push({ file: rel(root, planDir), message: "has no plan.md", fix: "add plan.md with why, approach and phases" });
    }
    const tasksFile = join(planDir, "tasks.json");
    if (!existsSync(tasksFile)) {
      problems.push({ file: rel(root, planDir), message: "has no tasks.json", fix: 'add tasks.json: {"tasks": [{"id", "title", "status", "verify"}]}' });
      continue;
    }
    const name = rel(root, tasksFile);
    const { tasks, error } = readTasks(tasksFile);
    if (error) {
      problems.push({ file: name, message: error, fix: 'make it {"tasks": [{"id", "title", "status", "verify"}]}' });
      continue;
    }
    const ids = new Set(tasks.map((t) => t.id));
    for (const [i, t] of tasks.entries()) {
      const label = typeof t.id === "string" ? t.id : `task #${i + 1}`;
      for (const key of ["id", "title", "verify"] as const) {
        if (typeof t[key] !== "string" || !(t[key] as string).trim()) {
          problems.push({ file: name, message: `${label} has no \`${key}\``, fix: key === "verify" ? "add a command or observable check that proves the task is done" : `add \`${key}\`` });
        }
      }
      if (!TASK_STATUS.includes(t.status as string)) {
        problems.push({ file: name, message: `${label} has status ${JSON.stringify(t.status)}`, fix: `use one of ${TASK_STATUS.join(", ")}` });
      }
      for (const dep of Array.isArray(t.dependsOn) ? t.dependsOn : []) {
        if (!ids.has(dep)) problems.push({ file: name, message: `${label} depends on unknown task ${JSON.stringify(dep)}`, fix: "use an id from this file" });
      }
    }
  }
  return problems;
}

/** Every file in .context/ (except the index itself) must be named in .context/README.md. */
function checkIndex(root: string, ctx: string, files: string[]): Problem[] {
  const indexFile = join(ctx, "README.md");
  if (!existsSync(indexFile)) {
    return [{ file: rel(root, indexFile), message: "is missing", fix: "add an index with one line per file in .context/" }];
  }
  const index = readFileSync(indexFile, "utf8");
  return files
    .map((f) => relative(ctx, f).split(sep).join("/"))
    .filter((f) => f !== "README.md" && !f.endsWith(".gitkeep"))
    .filter((f) => !index.includes(f) && !index.includes(dirname(f) + "/"))
    .map((f) => ({ file: rel(root, indexFile), message: `does not list ${f}`, fix: `add a line for ${f} with what it holds` }));
}

export function checkContext(root: string): Problem[] {
  const problems: Problem[] = [];
  const agents = join(root, "AGENTS.md");
  if (!existsSync(agents)) {
    problems.push({ file: "AGENTS.md", message: "is missing", fix: "add a short map of the repo that points into .context/" });
  } else {
    const text = readFileSync(agents, "utf8");
    const lines = text.split("\n").length;
    if (lines > AGENTS_MAX_LINES) {
      problems.push({ file: "AGENTS.md", message: `has ${lines} lines (limit ${AGENTS_MAX_LINES})`, fix: "keep it a map: move detail into a .context/ file and link to it" });
    }
    problems.push(...brokenRefs(root, agents, text));
  }

  const ctx = join(root, CONTEXT_DIR);
  if (!existsSync(ctx)) return problems;
  const files = walk(ctx);
  for (const f of files.filter((f) => f.endsWith(".md"))) problems.push(...brokenRefs(root, f, readFileSync(f, "utf8")));
  problems.push(...checkDecisions(root, join(ctx, "decisions")));
  problems.push(...checkPlans(root, join(ctx, "plans", "active")));
  problems.push(...checkIndex(root, ctx, files));
  return problems;
}

export function renderProblems(problems: Problem[]): string {
  if (!problems.length) return "sdlc check: context is consistent.\n";
  const lines = problems.map((p) => `- ${p.file}: ${p.message}. Fix: ${p.fix}.`);
  return `sdlc check: ${problems.length} problem${problems.length === 1 ? "" : "s"}\n${lines.join("\n")}\n`;
}

export type PlanStatus = { plan: string; counts: Record<string, number>; next?: { id: string; title: string; status: string } };
export type Status = { plans: PlanStatus[]; lastProgress?: string };

/** Active plans with task counts and the next task: the first one in progress or review, else the first todo whose dependencies are done. */
export function contextStatus(root: string): Status {
  const ctx = join(root, CONTEXT_DIR);
  const plansDir = join(ctx, "plans", "active");
  const plans: PlanStatus[] = [];
  if (existsSync(plansDir)) {
    for (const plan of readdirSync(plansDir, { withFileTypes: true }).filter((e) => e.isDirectory())) {
      const tasks = readTasks(join(plansDir, plan.name, "tasks.json")).tasks as Array<{ id: string; title: string; status: string; dependsOn?: string[] }>;
      const counts: Record<string, number> = {};
      for (const t of tasks) counts[t.status] = (counts[t.status] ?? 0) + 1;
      const done = new Set(tasks.filter((t) => t.status === "done").map((t) => t.id));
      const next =
        tasks.find((t) => t.status === "in-progress" || t.status === "review") ??
        tasks.find((t) => t.status === "todo" && (t.dependsOn ?? []).every((d) => done.has(d)));
      plans.push({ plan: plan.name, counts, next: next && { id: next.id, title: next.title, status: next.status } });
    }
  }
  const progressFile = join(ctx, "progress.md");
  const lastProgress = existsSync(progressFile) ? /^## (.+)$/m.exec(readFileSync(progressFile, "utf8"))?.[1] : undefined;
  return { plans, lastProgress };
}

export function renderStatus(s: Status): string {
  const out = [];
  out.push(s.lastProgress ? `Last session: ${s.lastProgress}` : "No .context/progress.md entries yet.");
  if (!s.plans.length) out.push("No active plans in .context/plans/active/.");
  for (const p of s.plans) {
    const counts = Object.entries(p.counts).map(([k, v]) => `${v} ${k}`).join(", ") || "no tasks";
    out.push(`Plan ${p.plan}: ${counts}`);
    out.push(p.next ? `  Next: ${p.next.id} ${p.next.title} (${p.next.status})` : "  Next: nothing ready");
  }
  return out.join("\n") + "\n";
}
