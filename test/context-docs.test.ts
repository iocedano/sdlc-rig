import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { checkContext, staleDocs } from "../src/check.ts";
import { contextInputs, slugify } from "../src/context-docs.ts";

const BIN = resolve("bin/sdlc.mjs");
const run = (dir: string, ...args: string[]) =>
  spawnSync(process.execPath, [BIN, ...args, "--engine", "mock"], { cwd: dir, encoding: "utf8" });

/** A git repo with a minimal .context/: an index table, architecture, one accepted and one proposed decision. */
async function contextRepo() {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-ctxdocs-"));
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: dir });
  await mkdir(join(dir, ".context/decisions"), { recursive: true });
  await writeFile(join(dir, "AGENTS.md"), "# Demo\n");
  await writeFile(join(dir, ".context/README.md"), "| File | What |\n| --- | --- |\n| `architecture.md` | map |\n| `decisions/` | ADRs |\n");
  await writeFile(join(dir, ".context/architecture.md"), "# Architecture\n");
  const adr = (id: string, status: string) => `---\nid: ${id}\ntitle: T\nstatus: ${status}\ndate: 2026-12-15\n---\n`;
  await writeFile(join(dir, ".context/decisions/0001-yes.md"), adr("0001", "accepted"));
  await writeFile(join(dir, ".context/decisions/0002-maybe.md"), adr("0002", "proposed"));
  return dir;
}

test("slugify makes short, safe folder names", () => {
  assert.equal(slugify("Invoice PDF export (v2)!"), "invoice-pdf-export-v2");
  assert.equal(slugify("   "), "untitled");
  assert.ok(slugify("x".repeat(100)).length <= 48);
});

test("design stages read architecture, conventions and only accepted decisions", async () => {
  const dir = await contextRepo();
  assert.deepEqual(contextInputs(dir), [".context/architecture.md", ".context/decisions/0001-yes.md"]);
});

test("plan writes a draft plan and tasks.json that sdlc check validates, and refuses to overwrite", async () => {
  const dir = await contextRepo();
  const res = run(dir, "plan", "Invoice PDF export");
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /reading 2 \.context\/ files/);
  const planDir = join(dir, ".context/plans/active/invoice-pdf-export");
  const tasks = JSON.parse(await readFile(join(planDir, "tasks.json"), "utf8"));
  assert.equal(tasks.plan, "invoice-pdf-export");
  assert.ok(tasks.tasks.length > 0 && tasks.tasks.every((t: { status: string }) => t.status === "todo"));
  assert.match(await readFile(join(planDir, "plan.md"), "utf8"), /^---\nname: invoice-pdf-export\n[\s\S]*status: draft/);
  assert.match(await readFile(join(dir, ".context/README.md"), "utf8"), /\| `plans\/active\/invoice-pdf-export\/` \| Plan \(draft\): Invoice PDF export \|/);
  // The mock engine's placeholder dependency is the only problem: sdlc check surfaces bad model output instead of hiding it.
  assert.deepEqual(checkContext(dir).map((p) => p.message), ['(mock id) depends on unknown task "(mock dependsOn)"']);

  const again = run(dir, "plan", "Invoice PDF export");
  assert.equal(again.status, 2);
  assert.match(again.stderr, /already exists\. Pass --force/);
  assert.equal(run(dir, "plan", "Invoice PDF export", "--force").status, 0);
});

test("plan writes nothing to .context/ when the repo has none", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-noctx-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  assert.equal(run(dir, "plan", "Anything").status, 0);
  assert.ok(!existsSync(join(dir, ".context")));
});

test("stories --spec writes a draft spec that passes sdlc check", async () => {
  const dir = await contextRepo();
  const res = run(dir, "stories", "Let users export invoices", "--spec");
  assert.equal(res.status, 0, res.stderr);
  const written = /wrote (\.context\/specs\/[\w-]+\.md)/.exec(res.stderr)?.[1];
  assert.ok(written, res.stderr);
  assert.match(await readFile(join(dir, written!), "utf8"), /status: draft/);
  assert.deepEqual(checkContext(dir), []);
});

async function captureRepo() {
  const dir = await contextRepo();
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "Test");
  await writeFile(join(dir, ".context/learnings.md"), "# Learnings\n");
  await writeFile(join(dir, ".context/README.md"), "| File | What |\n| --- | --- |\n| `architecture.md` | map |\n| `decisions/` | ADRs |\n| `learnings.md` | lessons |\n");
  await writeFile(join(dir, "a.js"), "export const a = 1;\n");
  git("add", ".");
  git("commit", "-qm", "chore: start");
  git("checkout", "-qb", "feature");
  await writeFile(join(dir, "a.js"), "export const a = 2;\n");
  git("commit", "-qam", "fix: a is 2");
  return dir;
}

test("capture appends learnings once and writes the next decision as proposed", async () => {
  const dir = await captureRepo();
  const res = run(dir, "capture", "--base", "main");
  assert.equal(res.status, 0, res.stderr);
  const learnings = await readFile(join(dir, ".context/learnings.md"), "utf8");
  assert.match(learnings, /^# Learnings\n- \d{4}-\d{2}-\d{2} \[\(mock area\)\] \(mock lesson\) \(\(mock source\)\)\n$/);
  const adr = await readFile(join(dir, ".context/decisions/0003-mock-title.md"), "utf8");
  assert.match(adr, /^---\nid: 0003\n[\s\S]*status: proposed/);
  assert.match(await readFile(join(dir, ".context/README.md"), "utf8"), /decisions\/0003-mock-title\.md` \| proposed: \(mock title\)/);
  assert.deepEqual(checkContext(dir), []);
  assert.ok(existsSync(join(dir, ".sdlc/reports/capture.md")));

  assert.equal(run(dir, "capture", "--base", "main").status, 0);
  assert.equal(await readFile(join(dir, ".context/learnings.md"), "utf8"), learnings, "the same lesson is not appended twice");
});

test("capture only reports when the repo has no .context/", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-noctx-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  assert.equal(run(dir, "capture").status, 0);
  assert.ok(!existsSync(join(dir, ".context")));
});

test("check --stale warns when the paths a doc describes changed in many commits since it was edited", async () => {
  const dir = await contextRepo();
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "Test");
  await mkdir(join(dir, "src"));
  await writeFile(join(dir, "src/app.js"), "0\n");
  await writeFile(join(dir, ".context/architecture.md"), "# Architecture\n\nEntry: `src/app.js`.\n");
  git("add", ".");
  git("commit", "-qm", "docs");
  for (let i = 1; i <= 3; i++) {
    await writeFile(join(dir, "src/app.js"), `${i}\n`);
    git("commit", "-qam", `change ${i}`);
  }
  assert.deepEqual(staleDocs(dir, 4), []);
  const [warning] = staleDocs(dir, 3);
  assert.equal(warning?.file, ".context/architecture.md");
  assert.match(warning!.message, /^3 commits changed paths it describes \(src\/app\.js\)/);
});
