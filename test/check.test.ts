import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { checkContext, contextStatus, frontmatter } from "../src/check.ts";

const BIN = resolve("bin/sdlc.mjs");

/** A minimal repo whose context passes every check. */
async function goodRepo() {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-ctx-"));
  await mkdir(join(dir, "src"));
  await writeFile(join(dir, "src/app.ts"), "export {};\n");
  await mkdir(join(dir, ".context/decisions"), { recursive: true });
  await mkdir(join(dir, ".context/plans/active/demo"), { recursive: true });
  await writeFile(join(dir, "AGENTS.md"), "# Demo\n\nCode is in `src/app.ts`. Map: [index](.context/README.md)\n");
  await writeFile(join(dir, ".context/README.md"), "- architecture.md\n- decisions/0001-use-ts.md\n- plans/active/demo/\n");
  await writeFile(join(dir, ".context/architecture.md"), "Entry point: `src/app.ts`.\n");
  await writeFile(join(dir, ".context/decisions/0001-use-ts.md"), "---\nid: 0001\ntitle: Use TS\nstatus: accepted # fixed\ndate: 2026-12-15\n---\n# Use TS\n");
  await writeFile(join(dir, ".context/plans/active/demo/plan.md"), "# Demo plan\n");
  await writeFile(
    join(dir, ".context/plans/active/demo/tasks.json"),
    JSON.stringify({ tasks: [
      { id: "T1", title: "First", status: "done", verify: "npm test" },
      { id: "T2", title: "Second", status: "todo", verify: "npm test", dependsOn: ["T1"] },
    ] }),
  );
  return dir;
}

const messages = (dir: string) => checkContext(dir).map((p) => `${p.file}: ${p.message}`);

test("a consistent context has no problems", async () => {
  assert.deepEqual(messages(await goodRepo()), []);
});

test("this repo's own context passes", () => {
  assert.deepEqual(checkContext(resolve(".")), []);
});

test("an over-long AGENTS.md is flagged with a fix", async () => {
  const dir = await goodRepo();
  await writeFile(join(dir, "AGENTS.md"), "line\n".repeat(150));
  const [problem] = checkContext(dir);
  assert.equal(problem?.file, "AGENTS.md");
  assert.match(problem!.message, /151 lines/);
  assert.match(problem!.fix, /move detail into a \.context\/ file/);
});

test("broken links and stale paths are flagged; other projects' paths and code blocks are not", async () => {
  const dir = await goodRepo();
  await writeFile(
    join(dir, ".context/architecture.md"),
    "See [gone](missing.md) and `src/old.ts:12`.\nInstalled into `.claude/skills/x/` in user repos.\n\n```text\nsrc/example.ts\n`src/in-code-block.ts`\n```\n",
  );
  assert.deepEqual(messages(dir), [
    ".context/architecture.md: link to missing.md is broken",
    ".context/architecture.md: refers to `src/old.ts`, which does not exist",
  ]);
});

test("ADR frontmatter, ids and supersession are checked", async () => {
  const dir = await goodRepo();
  await writeFile(join(dir, ".context/decisions/0002-x.md"), "---\nid: 0003\ntitle: X\nstatus: superseded\ndate: 2026-12-15\n---\n");
  await writeFile(join(dir, ".context/decisions/0003-y.md"), "# no frontmatter\n");
  await writeFile(join(dir, ".context/README.md"), "- architecture.md\n- decisions/\n- plans/active/demo/\n");
  assert.deepEqual(messages(dir), [
    ".context/decisions/0002-x.md: id 0003 does not match the file name",
    ".context/decisions/0002-x.md: is superseded but `superseded_by` names no existing decision",
    ".context/decisions/0003-y.md: has no frontmatter",
  ]);
});

test("tasks.json fields, statuses and dependencies are checked", async () => {
  const dir = await goodRepo();
  await writeFile(
    join(dir, ".context/plans/active/demo/tasks.json"),
    JSON.stringify({ tasks: [{ id: "T1", title: "A", status: "doing", dependsOn: ["T9"] }] }),
  );
  assert.deepEqual(messages(dir), [
    ".context/plans/active/demo/tasks.json: T1 has no `verify`",
    '.context/plans/active/demo/tasks.json: T1 has status "doing"',
    '.context/plans/active/demo/tasks.json: T1 depends on unknown task "T9"',
  ]);
});

test("files missing from the index are flagged", async () => {
  const dir = await goodRepo();
  await writeFile(join(dir, ".context/learnings.md"), "- lesson\n");
  assert.deepEqual(messages(dir), [".context/README.md: does not list learnings.md"]);
});

test("status picks the next ready task and the last session", async () => {
  const dir = await goodRepo();
  await writeFile(join(dir, ".context/progress.md"), "# Progress\n\n## 2026-12-15: newest\n\n## 2026-12-14: older\n");
  assert.deepEqual(contextStatus(dir), {
    plans: [{ plan: "demo", counts: { done: 1, todo: 1 }, next: { id: "T2", title: "Second", status: "todo" } }],
    lastProgress: "2026-12-15: newest",
  });
});

test("frontmatter strips comments and ignores files without it", () => {
  assert.deepEqual(frontmatter("---\nstatus: proposed   # a | b\n---\n"), { status: "proposed" });
  assert.equal(frontmatter("# Title\n"), undefined);
});

test("sdlc check exits 1 with fix-it lines, 0 when clean", async () => {
  const dir = await goodRepo();
  const ok = spawnSync(process.execPath, [BIN, "check"], { cwd: dir, encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  await writeFile(join(dir, "AGENTS.md"), "See [x](nope.md)\n");
  const bad = spawnSync(process.execPath, [BIN, "check"], { cwd: dir, encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /AGENTS\.md: link to nope\.md is broken\. Fix: /);
});

const hook = (dir: string, command: string, stdin: string) =>
  spawnSync(process.execPath, [BIN, command, "--hook"], { cwd: dir, input: stdin, encoding: "utf8" });

test("check --hook blocks a stop with exit 2 and the problems, but lets a repeated stop through", async () => {
  const dir = await goodRepo();
  assert.equal(hook(dir, "check", "{}").status, 0);
  await writeFile(join(dir, "AGENTS.md"), "See [x](nope.md)\n");
  const blocked = hook(dir, "check", JSON.stringify({ hook_event_name: "Stop", stop_hook_active: false }));
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /link to nope\.md is broken/);
  assert.equal(hook(dir, "check", JSON.stringify({ stop_hook_active: true })).status, 0);
});

test("hooks are silent in a repo without .context/", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-ctx-"));
  for (const command of ["check", "status"]) {
    const res = hook(dir, command, "{}");
    assert.equal(res.status, 0);
    assert.equal(res.stdout + res.stderr, "");
  }
});

test("status --hook prints the session context", async () => {
  const res = hook(await goodRepo(), "status", "{}");
  assert.equal(res.status, 0);
  assert.match(res.stdout, /Plan demo: 1 done, 1 todo\n  Next: T2 Second \(todo\)/);
});
