import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { checkContext } from "../src/check.ts";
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
