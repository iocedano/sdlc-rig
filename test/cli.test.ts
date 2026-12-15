import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { scanDiffForSecrets, redactSecrets, repoSnapshot, runTests } from "../src/context.ts";

const BIN = resolve("bin/sdlc.mjs");

async function fixtureRepo() {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-repo-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "Test");
  await writeFile(join(dir, "README.md"), "# Demo\n");
  await writeFile(join(dir, "index.js"), "export const add = (a, b) => a + b;\n");
  git("add", ".");
  git("commit", "-qm", "feat: initial");
  git("tag", "v0.1.0");
  git("checkout", "-qb", "feature");
  await writeFile(join(dir, "index.js"), "export const add = (a, b) => a + b;\nexport const sub = (a, b) => a - b;\n");
  git("commit", "-qam", "feat: add sub");
  return dir;
}

const run = (dir: string, ...args: string[]) =>
  spawnSync(process.execPath, [BIN, ...args, "--engine", "mock"], { cwd: dir, encoding: "utf8" });

test("every command produces markdown + json reports with the mock engine", async () => {
  const dir = await fixtureRepo();
  for (const [args, report] of [
    [["stories", "Let users export invoices as PDF"], "stories"],
    [["plan", "Invoice PDF export"], "plan"],
    [["review", "--base", "main"], "review"],
    [["test", "--base", "main", "--cmd", "echo ok"], "tests"],
    [["security", "--base", "main", "--compliance", "HIPAA"], "security"],
    [["release"], "release"],
    [["pr", "--base", "main", "--cmd", "true"], "pr"],
  ] as const) {
    const res = run(dir, ...args);
    assert.equal(res.status, 0, `${args[0]} failed: ${res.stderr}`);
    assert.ok(existsSync(join(dir, ".sdlc/reports", `${report}.md`)), `${report}.md missing`);
    JSON.parse(await readFile(join(dir, ".sdlc/reports", `${report}.json`), "utf8"));
  }
  assert.match(await readFile(join(dir, ".sdlc/reports/pr.md"), "utf8"), /sdlc-rig-report/);
});

test("--fail-on gates on failing tests", async () => {
  const dir = await fixtureRepo();
  const res = run(dir, "test", "--cmd", "exit 3", "--fail-on", "critical");
  assert.equal(res.status, 1, res.stderr);
});

test("init installs Cursor commands and the workflow", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  const res = spawnSync(process.execPath, [BIN, "init"], { cwd: dir, encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  for (const f of [".cursor/commands/sdlc-review.md", ".cursor/rules/sdlc.mdc", ".github/workflows/sdlc.yml"]) {
    assert.ok(existsSync(join(dir, f)), f);
  }
});

const init = (dir: string, ...args: string[]) =>
  spawnSync(process.execPath, [BIN, "init", ...args], { cwd: dir, encoding: "utf8" });

test("init with no flag stays Cursor-only", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  assert.equal(init(dir).status, 0);
  assert.ok(!existsSync(join(dir, ".claude")));
  assert.ok(!existsSync(join(dir, "CLAUDE.md")));
  assert.ok(existsSync(join(dir, "AGENTS.md")), "AGENTS.md is the shared map");
});

test("init --tool claude installs the sdlc skill, CLAUDE.md and the workflow only", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  const res = init(dir, "--tool", "claude");
  assert.equal(res.status, 0, res.stderr);
  for (const f of [".claude/skills/sdlc/SKILL.md", ".claude/settings.json", "CLAUDE.md", ".github/workflows/sdlc.yml"]) {
    assert.ok(existsSync(join(dir, f)), f);
  }
  assert.ok(!existsSync(join(dir, ".cursor")));
  assert.ok(!existsSync(join(dir, ".agents")));
});

test("init --tool codex installs AGENTS.md, the shared .agents skill and the Codex config", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  assert.equal(init(dir, "--tool", "codex").status, 0);
  for (const f of [
    "AGENTS.md",
    ".agents/skills/sdlc/SKILL.md",
    ".agents/skills/sdlc/stages.md",
    ".codex/config.toml",
    ".codex/agents/sdlc-verifier.toml",
    ".codex/agents/sdlc-inception.toml",
  ]) {
    assert.ok(existsSync(join(dir, f)), f);
  }
  assert.ok(!existsSync(join(dir, ".claude")));
  assert.ok(!existsSync(join(dir, ".cursor")));
});

test("init --tool all installs every agent's files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  assert.equal(init(dir, "--tool", "all").status, 0);
  for (const f of [".cursor/rules/sdlc.mdc", ".claude/skills/sdlc/SKILL.md", "CLAUDE.md", "AGENTS.md"]) {
    assert.ok(existsSync(join(dir, f)), f);
  }
});

test("init rejects an unknown --tool", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  assert.notEqual(init(dir, "--tool", "vim").status, 0);
});

test("managed blocks keep the user's notes and are idempotent", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await writeFile(join(dir, "AGENTS.md"), "# Team rules\n\nUse pnpm.\n");
  assert.equal(init(dir, "--tool", "codex").status, 0);
  const first = await readFile(join(dir, "AGENTS.md"), "utf8");
  assert.ok(first.startsWith("# Team rules\n\nUse pnpm."), first);
  assert.equal(first.split("<!-- sdlc:start -->").length - 1, 1);

  const again = init(dir, "--tool", "codex", "--force");
  assert.match(again.stderr, /up to date AGENTS.md/);
  assert.equal(await readFile(join(dir, "AGENTS.md"), "utf8"), first);
});

test("init --tool codex keeps the user's Codex config and is idempotent", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await mkdir(join(dir, ".codex"), { recursive: true });
  await writeFile(join(dir, ".codex/config.toml"), 'model = "gpt-5"\n\n[mcp_servers.other]\ncommand = "other"\n');
  assert.equal(init(dir, "--tool", "codex").status, 0);
  const first = await readFile(join(dir, ".codex/config.toml"), "utf8");
  assert.ok(first.startsWith('model = "gpt-5"'), first);
  assert.match(first, /\[mcp_servers\.other\]/);
  assert.equal(first.split("[mcp_servers.sdlc]").length - 1, 1);

  assert.match(init(dir, "--tool", "codex").stderr, /up to date .codex\/config.toml/);
  assert.equal(await readFile(join(dir, ".codex/config.toml"), "utf8"), first);
});

test("init --tool codex leaves a user-defined sdlc server alone", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await mkdir(join(dir, ".codex"), { recursive: true });
  const mine = '[mcp_servers.sdlc]\ncommand = "sdlc"\nargs = ["mcp"]\n';
  await writeFile(join(dir, ".codex/config.toml"), mine);
  const res = init(dir, "--tool", "codex");
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /skip .codex\/config.toml/);
  assert.equal(await readFile(join(dir, ".codex/config.toml"), "utf8"), mine);
});

test("generated blocks in the templates (stage tables, plan and stories prompts) are up to date", async () => {
  const { syncTemplates } = await import("../scripts/sync-templates.ts");
  assert.deepEqual(await syncTemplates(false), [], "run `npm run templates`");
});

test("Claude templates do not pin an engine", async () => {
  const dir = resolve("templates/.claude");
  const { readdirSync, statSync } = await import("node:fs");
  for (const f of readdirSync(dir, { recursive: true }).map(String)) {
    if (!statSync(join(dir, f)).isFile()) continue;
    const text = await readFile(join(dir, f), "utf8");
    assert.ok(!text.includes("--engine"), f);
  }
});

test("init --tool claude merges sdlc permissions into the user's settings and is idempotent", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await mkdir(join(dir, ".claude"), { recursive: true });
  const mine = { model: "opus", permissions: { allow: ["Bash(npm run lint)"], deny: ["Read(./.env)"] } };
  await writeFile(join(dir, ".claude/settings.json"), JSON.stringify(mine));
  assert.equal(init(dir, "--tool", "claude").status, 0);
  const settings = JSON.parse(await readFile(join(dir, ".claude/settings.json"), "utf8"));
  assert.equal(settings.model, "opus");
  assert.equal(settings.permissions.allow[0], "Bash(npm run lint)");
  assert.ok(settings.permissions.allow.includes("mcp__sdlc__sdlc_review"));
  assert.equal(settings.permissions.deny.filter((r: string) => r === "Read(./.env)").length, 1);
  assert.ok(settings.permissions.ask.includes("Bash(git push *)"));

  const again = init(dir, "--tool", "claude");
  assert.match(again.stderr, /up to date \.claude\/settings\.json/);
});

test("init --tool claude points out files the sdlc skill replaces", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await mkdir(join(dir, ".claude/commands"), { recursive: true });
  await writeFile(join(dir, ".claude/sdlc.md"), "old\n");
  await writeFile(join(dir, ".claude/commands/sdlc-review.md"), "old\n");
  const res = init(dir, "--tool", "claude");
  assert.equal(res.status, 0);
  assert.match(res.stderr, /replaces these older files.*\.claude\/sdlc\.md, \.claude\/commands\/sdlc-review\.md/);
  assert.ok(existsSync(join(dir, ".claude/sdlc.md")), "init must not delete user files");
});

test("secrets in added lines are detected and redacted", () => {
  const diff = "+++ b/config.js\n+const key = 'AKIAABCDEFGHIJKLMNOP';\n-const old = 'AKIAZZZZZZZZZZZZZZZZ';";
  assert.deepEqual(scanDiffForSecrets(diff), ["AWS access key in config.js: AKIA…[redacted]"]);
  assert.ok(!redactSecrets(diff).includes("ABCDEFGHIJKLMNOP"));
});

test("unquoted env-style secrets are redacted, code that reads env vars is not", () => {
  const text = "+ANTHROPIC_API_KEY=sk-ant-api03-abcdefghijklmnop\n+export DB_PASSWORD=hunter2hunter2hunter2\n+const API_KEY = process.env.API_KEY;";
  const out = redactSecrets(text);
  assert.ok(!out.includes("abcdefghijklmnop"), out);
  assert.ok(!out.includes("hunter2hunter2"), out);
  assert.ok(out.includes("process.env.API_KEY"), out);
  assert.equal(scanDiffForSecrets("+++ b/.env\n" + text).length, 2);
});

test("key files and test output are redacted; tests don't get sdlc API keys", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-redact-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  await writeFile(join(dir, "docker-compose.yml"), "environment:\n  - STRIPE_SECRET=fakevalueabcdefghijklmnop\n");
  const snap = await repoSnapshot([], dir);
  assert.ok(!snap.keyFiles["docker-compose.yml"]!.includes("abcdefghijklmnop"), snap.keyFiles["docker-compose.yml"]);

  const saved = process.env["ANTHROPIC_API_KEY"];
  process.env["ANTHROPIC_API_KEY"] = "sk-ant-should-not-leak";
  try {
    const run = await runTests('echo "key=[$ANTHROPIC_API_KEY]"; echo SERVICE_TOKEN=fakeabcdefghijklmnopqrstuvwxyz0123456789', dir);
    assert.match(run.output, /key=\[\]/);
    assert.ok(!run.output.includes("abcdefghijklmnopqrstuvwxyz0123456789"), run.output);
  } finally {
    if (saved === undefined) delete process.env["ANTHROPIC_API_KEY"];
    else process.env["ANTHROPIC_API_KEY"] = saved;
  }
});

test("init --tool claude adds the sdlc MCP server and keeps the user's other servers", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await writeFile(join(dir, ".mcp.json"), JSON.stringify({ mcpServers: { docs: { command: "docs-mcp" } } }));
  assert.equal(init(dir, "--tool", "claude").status, 0);
  const config = JSON.parse(await readFile(join(dir, ".mcp.json"), "utf8"));
  assert.deepEqual(config.mcpServers.docs, { command: "docs-mcp" });
  assert.deepEqual(config.mcpServers.sdlc, { command: "npx", args: ["--no", "sdlc", "mcp"] });

  const again = init(dir, "--tool", "claude");
  assert.match(again.stderr, /up to date \.mcp\.json/);
});

test("init writes .cursor/mcp.json for Cursor", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  assert.equal(init(dir).status, 0);
  const config = JSON.parse(await readFile(join(dir, ".cursor/mcp.json"), "utf8"));
  assert.ok(config.mcpServers.sdlc);
});

test("init --tool all installs every template file, so none is orphaned", async () => {
  const { readdirSync, statSync } = await import("node:fs");
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  assert.equal(init(dir, "--tool", "all").status, 0);
  const templates = resolve("templates");
  const files = readdirSync(templates, { recursive: true }).map(String).filter((f) => statSync(join(templates, f)).isFile());
  assert.ok(files.length >= 15, `found ${files.length} templates`);
  for (const f of files) {
    assert.ok(existsSync(join(dir, f)), f);
  }
});

test("init scaffolds .context/, AGENTS.md and scripts/verify that pass sdlc check, and never replaces them", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await writeFile(join(dir, "package.json"), "{}\n");
  assert.equal(init(dir).status, 0);
  for (const f of [".context/README.md", ".context/architecture.md", ".context/conventions.md", ".context/progress.md", ".context/learnings.md", ".context/decisions/_template.md"]) {
    assert.ok(existsSync(join(dir, f)), f);
  }
  const verify = await readFile(join(dir, "scripts/verify"), "utf8");
  assert.match(verify, /^npm test --silent$/m);
  assert.ok(statSync(join(dir, "scripts/verify")).mode & 0o100, "scripts/verify is executable");
  const check = spawnSync(process.execPath, [BIN, "check"], { cwd: dir, encoding: "utf8" });
  assert.equal(check.status, 0, check.stdout);

  await writeFile(join(dir, ".context/progress.md"), "# mine\n");
  const again = init(dir, "--force");
  assert.match(again.stderr, /skip \.context\/progress\.md \(exists; sdlc never replaces it\)/);
  assert.equal(await readFile(join(dir, ".context/progress.md"), "utf8"), "# mine\n");
});

test("init --tool claude adds the sdlc hooks once and keeps the user's own", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-init-"));
  await mkdir(join(dir, ".claude"), { recursive: true });
  const mine = { hooks: { Stop: [{ hooks: [{ type: "command", command: "make lint" }] }] } };
  await writeFile(join(dir, ".claude/settings.json"), JSON.stringify(mine));
  assert.equal(init(dir, "--tool", "claude").status, 0);
  assert.equal(init(dir, "--tool", "claude").status, 0);
  const settings = JSON.parse(await readFile(join(dir, ".claude/settings.json"), "utf8"));
  const stop = settings.hooks.Stop.flatMap((g: { hooks: Array<{ command: string }> }) => g.hooks.map((h) => h.command));
  assert.deepEqual(stop, ["make lint", "npx --no sdlc check --hook"]);
  assert.equal(settings.hooks.SessionStart.length, 1);
});

test("the skill references embed the plan and stories agent rules", async () => {
  const { PLAN_INSTRUCTIONS } = await import("../src/agents/plan.ts");
  const planning = await readFile(resolve("templates/.claude/skills/sdlc/planning.md"), "utf8");
  assert.ok(planning.includes(PLAN_INSTRUCTIONS.split("\n")[0]!));
});
