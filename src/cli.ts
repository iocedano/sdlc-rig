import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createAgents } from "./agents.ts";
import {
  dependencyAudit,
  detectTestCommand,
  diffContext,
  externalScanners,
  git,
  isGitRepo,
  latestTag,
  readOptional,
  redactSecrets,
  releaseContext,
  repoSnapshot,
  runTests,
  scanDiffForSecrets,
} from "./context.ts";
import { checkContext, contextStatus, renderProblems, renderStatus, renderWarnings, staleDocs } from "./check.ts";
import { contextInputs, decisionTitles, hasContext, writeCapture, writePlan, writeSpec } from "./context-docs.ts";
import { loadProjectEnv } from "./dotenv.ts";
import { EMBEDDED_TEMPLATES } from "./embedded-templates.ts";
import { ENGINES, resolveEngineConfig, setupEngine } from "./engine.ts";
import { renderCapture, renderPlan, renderRelease, renderReview, renderSecurity, renderStories, renderTests } from "./render.ts";
import { buildInceptionReport, collectInception, renderInception } from "./inception.ts";

const HELP = `sdlc — AI SDLC assistant built on Rig

Usage: sdlc <command> [options]

Commands
  stories <idea> | --file req.md     Requirements -> epic + user stories with acceptance criteria
                                     --spec also writes .context/specs/<slug>.md (--force replaces it)
  plan <feature> | --file spec.md    Technical design + task breakdown grounded in this repo. Reads
                                     .context/ architecture, conventions and accepted decisions; when
                                     .context/ exists, writes .context/plans/active/<slug>/ (--force replaces it)
  review   [--base main]             Code review of the diff
  test     [--base main] [--cmd ..]  Run tests, explain failures, propose missing tests
  release  [--from v1.2.0]           Version bump + release notes since the last tag
  security [--base main] [--compliance HIPAA,PCI]
                                     Secure code review (secrets, deps, OWASP, compliance)
  pr       [--base main]             review + test + security in parallel (for CI)
  inception [path]                   Onboarding report: stack, structure, baseline security audit (read-only)
  capture  [--base main]             After a change: propose learnings, decisions and checks from the diff,
                                     commits and review.json. Appends learnings and writes proposed ADRs to .context/
  init     [--force] [--tool <t>]    Add agent commands/rules, MCP config and a GitHub Actions workflow
                                     --tool cursor (default) | claude | codex | all
  check  [--hook] [--stale]          Check AGENTS.md and .context/ (links, paths, ADRs, tasks.json, index); no model
                                     --stale also warns about docs whose described paths changed in 10+ commits since
  status [--hook]                    Active plans in .context/, the next task and the last session entry; no model
                                     --hook: run as a Claude Code Stop / SessionStart hook (silent without .context/)
  mcp                                Serve the stages as MCP tools over stdio (for Claude Code, Cursor, Codex)

Options
  --engine <${ENGINES.join("|")}>   default: $SDLC_ENGINE or auto
  --model <id>                      default: $SDLC_MODEL or per-engine default
  --out <dir>                       report directory (default .sdlc/reports)
  --json                            print JSON instead of Markdown
  --dotenv <path>                   load settings from this file instead of the project's .env
  --no-dotenv                       don't read .env files
  --fail-on <none|critical|high|medium>
                                    exit 1 when findings reach this level or tests fail (default none)
`;

const RANK: Record<string, number> = {
  blocker: 4, critical: 4, major: 3, high: 3, minor: 2, medium: 2, nit: 1, low: 1, info: 0,
};
const THRESHOLD: Record<string, number> = { none: Infinity, critical: 4, high: 3, medium: 2 };

const log = (msg: string) => process.stderr.write(`\x1b[2m[sdlc]\x1b[0m ${msg}\n`);

/**
 * `check --hook` / `status --hook`: Claude Code hooks (installed by `init --tool claude`).
 * Both stay silent in a repo without .context/. `status` runs at session start; its stdout
 * becomes context. `check` runs on Stop: problems go to stderr with exit 2, which keeps
 * the agent working on them. If the agent was already sent back once
 * (`stop_hook_active`), it may stop, so a problem it can't fix never loops.
 */
async function runHook(command: "check" | "status", root: string): Promise<void> {
  if (!hasContext(root)) return;
  if (command === "status") {
    process.stdout.write(renderStatus(contextStatus(root)));
    return;
  }
  let input: { stop_hook_active?: boolean } = {};
  if (!process.stdin.isTTY) {
    let raw = "";
    for await (const chunk of process.stdin) raw += chunk;
    try {
      input = JSON.parse(raw || "{}");
    } catch {
      // Not hook JSON: run the check anyway.
    }
  }
  if (input.stop_hook_active) return;
  const problems = checkContext(root);
  if (!problems.length) return;
  process.stderr.write(`${renderProblems(problems)}Fix these before finishing (run \`npx --no sdlc check\` to re-check).\n`);
  process.exitCode = 2;
}

/** Findings from a saved review.json, as JSON text; empty when there is none or it doesn't parse. */
function reviewFindings(json: string): string {
  try {
    return json ? JSON.stringify(JSON.parse(json).findings ?? []).slice(0, 30_000) : "";
  } catch {
    return "";
  }
}

/** The git root, so .context/ is found from any subfolder; the current folder outside git. */
const repoRoot = async () => (await git(["rev-parse", "--show-toplevel"])) || process.cwd();

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      engine: { type: "string" },
      model: { type: "string" },
      out: { type: "string", default: ".sdlc/reports" },
      json: { type: "boolean", default: false },
      file: { type: "string" },
      stories: { type: "string" },
      base: { type: "string" },
      cmd: { type: "string" },
      from: { type: "string" },
      version: { type: "string" },
      compliance: { type: "string" },
      "dotenv": { type: "string" },
      "no-dotenv": { type: "boolean", default: false },
      "fail-on": { type: "string", default: "none" },
      force: { type: "boolean", default: false },
      spec: { type: "boolean", default: false },
      hook: { type: "boolean", default: false },
      stale: { type: "boolean", default: false },
      tool: { type: "string", default: "cursor" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command, ...rest] = positionals;
  if (!command || values.help || command === "help") {
    process.stdout.write(HELP);
    return;
  }
  if (command === "init") return init(values.force, values.tool!);
  if (command === "check" || command === "status") {
    const root = await repoRoot();
    if (values.hook) return runHook(command, root);
    if (command === "status") {
      const status = contextStatus(root);
      process.stdout.write(values.json ? JSON.stringify(status, null, 2) + "\n" : renderStatus(status));
      return;
    }
    const problems = checkContext(root);
    const stale = values.stale ? staleDocs(root) : [];
    process.stdout.write(values.json ? JSON.stringify({ problems, stale }, null, 2) + "\n" : renderProblems(problems) + renderWarnings(stale));
    if (problems.length) process.exitCode = 1;
    return;
  }
  if (command === "mcp") {
    const { serveMcp } = await import("./mcp.ts");
    return serveMcp();
  }

  // Before anything reads settings: pull sdlc keys from the project's .env.
  if (!values["no-dotenv"]) {
    const env = loadProjectEnv({ envFile: values["dotenv"] });
    if (env.files.length) {
      const where = env.files.map((f) => relative(process.cwd(), f) || f).join(", ");
      log(`env: ${env.loaded.length ? env.loaded.join(", ") : "nothing new"} from ${where}${env.skipped ? ` (${env.skipped} non-sdlc keys ignored)` : ""}`);
      if (env.blocked.length) log(`env: ignored ${env.blocked.join(", ")} from ${where}; set these in your shell, not in a .env file`);
    }
  }
  values.compliance ??= process.env["SDLC_COMPLIANCE"] ?? "";

  const failOn = values["fail-on"]!;
  if (!(failOn in THRESHOLD)) throw new Error(`--fail-on must be one of ${Object.keys(THRESHOLD).join(", ")}`);
  const engine = resolveEngineConfig(values.engine, values.model);
  await setupEngine(engine);
  const agents = createAgents(engine.model);
  log(`engine=${engine.engine} model=${engine.model}`);

  const outDir = values.out!;
  const emit = async (name: string, data: unknown, markdown: string) => {
    await mkdir(outDir, { recursive: true });
    await writeFile(join(outDir, `${name}.json`), JSON.stringify(data, null, 2));
    await writeFile(join(outDir, `${name}.md`), markdown);
    process.stdout.write(values.json ? JSON.stringify(data, null, 2) + "\n" : markdown);
    log(`saved ${join(outDir, name)}.md`);
  };

  const textArg = async () => {
    const text = values.file ? await readOptional(values.file) : rest.join(" ");
    if (!text.trim()) throw new Error(`"${command}" needs text or --file <path>`);
    return text;
  };

  if (["review", "test", "security", "pr", "release", "capture"].includes(command) && !(await isGitRepo())) {
    throw new Error(`"${command}" must run inside a git repository`);
  }

  // ---- individual steps (reused by `pr`) ----
  const doReview = async () => {
    const ctx = await diffContext(values.base);
    log(`review: ${ctx.changedFiles.length} changed files`);
    const result = await agents.review({ diff: redactSecrets(ctx.diff), changedFiles: ctx.changedFiles, commits: ctx.commits });
    return { result, markdown: renderReview(result), level: Math.max(0, ...result.findings.map((f) => RANK[f.severity] ?? 0)) };
  };

  const doTests = async () => {
    const ctx = await diffContext(values.base);
    const testCmd = values.cmd ?? process.env["SDLC_TEST_CMD"] ?? detectTestCommand();
    log(testCmd ? `test: running "${testCmd}"` : "test: no test command detected");
    const run = await runTests(testCmd);
    const result = await agents.tests({
      diff: redactSecrets(ctx.diff),
      changedFiles: ctx.changedFiles,
      testCommand: run.command,
      testExitCode: run.exitCode,
      testOutput: run.output,
    });
    return { result, markdown: renderTests(result, run.command), failed: run.ran && run.exitCode !== 0 };
  };

  const doSecurity = async () => {
    const ctx = await diffContext(values.base);
    const secretHits = scanDiffForSecrets(ctx.diff);
    log(`security: ${secretHits.length} possible secrets, running dependency audit and scanners`);
    const [audit, scanners] = await Promise.all([dependencyAudit(), externalScanners()]);
    const result = await agents.security({
      diff: redactSecrets(ctx.diff),
      changedFiles: ctx.changedFiles,
      secretHits,
      dependencyAudit: audit,
      scannerOutput: scanners,
      complianceFocus: values.compliance!,
    });
    return { result, markdown: renderSecurity(result), level: Math.max(0, ...result.findings.map((f) => RANK[f.severity] ?? 0)) };
  };

  let exitCode = 0;
  const gate = (level: number, testsFailed = false) => {
    if (level >= THRESHOLD[failOn]! || (testsFailed && failOn !== "none")) exitCode = 1;
  };

  switch (command) {
    case "stories": {
      const idea = await textArg();
      const result = await agents.stories({ idea, productContext: (await readOptional("README.md")).slice(0, 8000) });
      await emit("stories", result, renderStories(result));
      if (values.spec) log(`stories: wrote ${await writeSpec(await repoRoot(), result, { force: values.force })}`);
      break;
    }
    case "plan": {
      const feature = await textArg();
      const storiesPath = values.stories ?? join(outDir, "stories.json");
      const stories = await readOptional(storiesPath);
      if (stories) log(`plan: using stories from ${storiesPath}`);
      const root = await repoRoot();
      const context = contextInputs(root);
      if (context.length) log(`plan: reading ${context.length} .context/ files (architecture, conventions, accepted decisions)`);
      const snap = await repoSnapshot(context, root);
      const result = await agents.plan({ feature, stories, fileTree: snap.tree, keyFiles: snap.keyFiles });
      await emit("plan", result, renderPlan(result));
      if (hasContext(root)) log(`plan: wrote ${await writePlan(root, feature, result, { force: values.force })}/ (draft; run \`sdlc check\` after editing)`);
      break;
    }
    case "review": {
      const r = await doReview();
      await emit("review", r.result, r.markdown);
      gate(r.level);
      break;
    }
    case "test": {
      const r = await doTests();
      await emit("tests", r.result, r.markdown);
      gate(0, r.failed);
      break;
    }
    case "security": {
      const r = await doSecurity();
      await emit("security", r.result, r.markdown);
      gate(r.level);
      break;
    }
    case "release": {
      const ctx = await releaseContext(values.from);
      const pkg = JSON.parse((await readOptional("package.json")) || "{}");
      const previousVersion = values.version ?? ((await latestTag()) || pkg.version || "0.0.0");
      const result = await agents.release({ previousVersion, commits: ctx.commits, diffStat: ctx.diffStat });
      await emit("release", result, renderRelease(result, ctx.since));
      break;
    }
    case "pr": {
      const [review, tests, security] = await Promise.all([doReview(), doTests(), doSecurity()]);
      const markdown = `<!-- sdlc-rig-report -->\n# 🤖 SDLC report\n\n${review.markdown}\n---\n\n${tests.markdown}\n---\n\n${security.markdown}`;
      await emit("pr", { review: review.result, tests: tests.result, security: security.result }, markdown);
      gate(Math.max(review.level, security.level), tests.failed);
      break;
    }
    case "capture": {
      const root = await repoRoot();
      const ctx = await diffContext(values.base);
      const reviewPath = join(outDir, "review.json");
      const review = await readOptional(reviewPath);
      if (review) log(`capture: using review findings from ${reviewPath}`);
      const learnings = await readOptional(join(root, ".context", "learnings.md"));
      const result = await agents.capture({
        diff: redactSecrets(ctx.diff),
        commits: ctx.commits,
        reviewFindings: reviewFindings(review),
        existingLearnings: learnings.slice(-20_000),
        existingDecisions: decisionTitles(root),
      });
      const written = hasContext(root) ? await writeCapture(root, result) : [];
      await emit("capture", result, renderCapture(result, written));
      if (written.length) log(`capture: wrote ${written.join(", ")}. Review them; decisions stay proposed until a person accepts them`);
      break;
    }
    case "inception": {
      const root = resolve(rest[0] ?? ".");
      const { facts, input } = await collectInception(root);
      log(`inception: ${facts.fileCount} files, ${facts.manifests.length} manifests, ${facts.secretHits.length} possible secrets`);
      const repoName = basename(root);
      const result = await agents.inception({ repoName, ...input });
      const report = buildInceptionReport(facts, result, repoName);
      await emit("inception", report, renderInception(report));
      break;
    }
    default:
      throw new Error(`Unknown command "${command}". Run "sdlc --help".`);
  }
  if (exitCode) log(`failing: findings reached --fail-on ${failOn}`);
  process.exitCode = exitCode;
}

const INIT_TOOLS = ["cursor", "claude", "codex", "all"];
const BLOCK_START = "<!-- sdlc:start -->";
const BLOCK_END = "<!-- sdlc:end -->";

// Which agent a template belongs to. "shared" files (the GitHub workflow, AGENTS.md, .context/,
// scripts/verify) install for every choice: AGENTS.md is the map that Codex, Cursor and Claude Code read.
function toolFor(rel: string): "cursor" | "claude" | "codex" | "shared" {
  const p = rel.replace(/\\/g, "/");
  if (p.startsWith(".cursor/")) return "cursor";
  if (p.startsWith(".claude/") || p === "CLAUDE.md" || p === ".mcp.json") return "claude";
  if (p.startsWith(".codex/") || p.startsWith(".agents/")) return "codex";
  return "shared";
}

// TOML has no HTML comments, so .codex/config.toml marks its block with "#" comments.
const TOML_START = "# sdlc:start";
const TOML_END = "# sdlc:end";

// AGENTS.md, CLAUDE.md and .codex/config.toml are shared with the user's own content:
// only the sdlc block is owned by sdlc.
function mergeManagedBlock(existing: string | undefined, template: string, start = BLOCK_START, end = BLOCK_END): string {
  const block = template.slice(template.indexOf(start), template.indexOf(end) + end.length);
  if (existing === undefined) return template;
  const s = existing.indexOf(start);
  const e = existing.indexOf(end);
  if (s !== -1 && e > s) return existing.slice(0, s) + block + existing.slice(e + end.length);
  return `${existing.trimEnd()}\n\n${block}\n`;
}

// Appending the block is valid TOML only if the user's file does not define the sdlc server itself.
function mergeCodexConfig(existing: string | undefined, template: string): string {
  const outside = existing?.replace(/# sdlc:start[\s\S]*?# sdlc:end/, "") ?? "";
  if (/^\s*\[mcp_servers\.sdlc[\].]/m.test(outside)) {
    throw new Error("defines [mcp_servers.sdlc] outside the sdlc block; remove it and run init again");
  }
  return mergeManagedBlock(existing, template, TOML_START, TOML_END);
}

// .mcp.json and .cursor/mcp.json may hold the user's other servers: only the sdlc entry is set.
function mergeMcpConfig(existing: string | undefined, template: string): string {
  const wanted = JSON.parse(template) as { mcpServers: Record<string, unknown> };
  const base = existing === undefined ? {} : (JSON.parse(existing) as { mcpServers?: Record<string, unknown> });
  const merged = { ...base, mcpServers: { ...(base.mcpServers ?? {}), ...wanted.mcpServers } };
  return `${JSON.stringify(merged, null, 2)}\n`;
}

// .claude/settings.json may hold the user's own settings: only sdlc's permission rules and hooks
// are added, none removed. A hook whose command is already there is not added twice.
function mergeClaudeSettings(existing: string | undefined, template: string): string {
  type HookGroup = { matcher?: string; hooks: Array<{ command?: string }> };
  type Settings = { permissions?: Record<string, unknown>; hooks?: Record<string, HookGroup[]> };
  const wanted = JSON.parse(template) as Settings;
  const base = existing === undefined ? {} : (JSON.parse(existing) as Settings);
  const permissions: Record<string, unknown> = { ...(base.permissions ?? {}) };
  for (const [key, rules] of Object.entries(wanted.permissions ?? {})) {
    const have = Array.isArray(permissions[key]) ? (permissions[key] as string[]) : [];
    permissions[key] = [...have, ...(rules as string[]).filter((r) => !have.includes(r))];
  }
  const hooks: Record<string, HookGroup[]> = { ...(base.hooks ?? {}) };
  for (const [event, groups] of Object.entries(wanted.hooks ?? {})) {
    const have = Array.isArray(hooks[event]) ? hooks[event]! : [];
    const commands = new Set(have.flatMap((g) => (g.hooks ?? []).map((h) => h.command)));
    hooks[event] = [...have, ...groups.filter((g) => !g.hooks.every((h) => commands.has(h.command)))];
  }
  const merged: Settings = { ...base, permissions };
  if (Object.keys(hooks).length) merged.hooks = hooks;
  return `${JSON.stringify(merged, null, 2)}\n`;
}

// Files that older versions of `sdlc init` installed for Claude Code and that the sdlc skill replaces.
const LEGACY_CLAUDE_FILES = [
  ".claude/sdlc.md",
  ...["inception", "plan", "pr", "release", "review", "security", "stories", "test"].map((s) => `.claude/commands/sdlc-${s}.md`),
];

async function init(force = false, tool = "cursor") {
  if (!INIT_TOOLS.includes(tool)) throw new Error(`--tool must be one of ${INIT_TOOLS.join(", ")}`);
  // Standalone binary: templates are embedded. From source: read ./templates.
  let files = Object.entries(EMBEDDED_TEMPLATES);
  if (files.length === 0) {
    const templates = join(dirname(fileURLToPath(import.meta.url)), "..", "templates");
    files = await Promise.all(
      (await listFiles(templates)).map(async (file) => [relative(templates, file), await readFile(file, "utf8")] as [string, string]),
    );
  }
  for (const [rel, content] of files) {
    const owner = toolFor(rel);
    if (tool !== "all" && owner !== "shared" && owner !== tool) continue;
    const dest = join(process.cwd(), rel);
    const posix = rel.replace(/\\/g, "/");
    const merge = posix.endsWith("mcp.json")
      ? mergeMcpConfig
      : posix === ".claude/settings.json"
        ? mergeClaudeSettings
        : posix === ".codex/config.toml"
          ? mergeCodexConfig
          : undefined;
    if (merge) {
      const existing = existsSync(dest) ? await readFile(dest, "utf8") : undefined;
      try {
        const merged = merge(existing, content);
        if (merged === existing) {
          log(`up to date ${rel}`);
          continue;
        }
        await mkdir(dirname(dest), { recursive: true });
        await writeFile(dest, merged);
        log(`${existing === undefined ? "added" : "updated sdlc entries in"} ${rel}`);
      } catch (err) {
        const why = posix.endsWith(".json") ? "not valid JSON; fix it and run init again" : (err as Error).message;
        log(`skip ${rel} (${why})`);
      }
      continue;
    }
    if (content.includes(BLOCK_START)) {
      const existing = existsSync(dest) ? await readFile(dest, "utf8") : undefined;
      const merged = mergeManagedBlock(existing, content);
      if (merged === existing) {
        log(`up to date ${rel}`);
        continue;
      }
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, merged);
      log(`${existing === undefined ? "added" : "updated sdlc block in"} ${rel}`);
      continue;
    }
    // The project's own knowledge and checks: scaffolded once, never replaced, even with --force.
    const projectOwned = posix.startsWith(".context/") || posix === "scripts/verify";
    if (existsSync(dest) && (projectOwned || !force)) {
      log(`skip ${rel} (exists${projectOwned ? "; sdlc never replaces it" : "; use --force"})`);
      continue;
    }
    await mkdir(dirname(dest), { recursive: true });
    if (posix === "scripts/verify") {
      const testCommand = detectTestCommand();
      await writeFile(dest, content.replace("# sdlc:test-command", testCommand ?? "# Add your test command here."), { mode: 0o755 });
    } else {
      await writeFile(dest, content);
    }
    log(`added ${rel}`);
  }
  if (tool === "claude" || tool === "all") {
    const legacy = LEGACY_CLAUDE_FILES.filter((f) => existsSync(join(process.cwd(), f)));
    if (legacy.length) log(`note: the sdlc skill replaces these older files; delete them unless you changed them: ${legacy.join(", ")}`);
  }
  if ((tool === "claude" || tool === "all") && !process.env["ANTHROPIC_API_KEY"]) {
    log("note: the sdlc MCP tools call the Anthropic API themselves; set ANTHROPIC_API_KEY (a Claude Code login does not cover it). Planning and specs work without it: Claude does them from the skill");
  }
  if ((tool === "codex" || tool === "all") && !process.env["OPENAI_API_KEY"] && !process.env["CODEX_API_KEY"]) {
    log("note: Codex needs `codex login`, or OPENAI_API_KEY / CODEX_API_KEY");
  }
  log("done. Commit .context/, AGENTS.md and scripts/verify; add .sdlc/ to .gitignore if you don't want reports committed. Fill in .context/architecture.md, then run `npx --no sdlc check`.");
}

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? listFiles(join(dir, e.name)) : Promise.resolve([join(dir, e.name)]))),
  );
  return nested.flat();
}

main()
  .catch((err) => {
    log(`error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 2;
  })
  // Rig's timeout addon leaves an un-ref'd timer running, which would keep the
  // process alive until it fires. Flush stdout, then exit explicitly.
  .then(() => new Promise<void>((done) => process.stdout.write("", () => done())))
  .then(() => process.exit(process.exitCode ?? 0));
