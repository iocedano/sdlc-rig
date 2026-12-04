import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createAgents } from "../src/agents.ts";
import { checkHandoff, DEFAULT_MAX_TOKENS } from "../src/handoff.ts";
import { describeTiers, modelForStage, STAGE_TIER, TIERS, tierModels } from "../src/tiers.ts";

const BIN = resolve("bin/sdlc.mjs");
const CLAUDE = resolve("templates/.claude");

// ---------- model tiers ----------

test("tier models come from SDLC_MODEL_<TIER>, and blank values count as unset", () => {
  assert.deepEqual(tierModels({ SDLC_MODEL_SCOUT: " cheap ", SDLC_MODEL_ANALYST: "", SDLC_MODEL_AUDITOR: "  " }), { scout: "cheap" });
  assert.deepEqual(tierModels({}), {});
});

test("a stage uses its tier's model and falls back to the single model", () => {
  const tiers = { scout: "cheap", auditor: "top" };
  assert.equal(modelForStage("release", "dflt", tiers), "cheap");
  assert.equal(modelForStage("security", "dflt", tiers), "top");
  assert.equal(modelForStage("review", "dflt", tiers), "dflt");
  assert.equal(modelForStage("review", "dflt", {}), "dflt");
});

test("every agent has a tier, and every tier is used", () => {
  assert.deepEqual(Object.keys(createAgents("x")).sort(), Object.keys(STAGE_TIER).sort());
  assert.deepEqual([...new Set(Object.values(STAGE_TIER))].sort(), [...TIERS].sort());
});

test("describeTiers is empty without tiers and names the fallback for unset ones", () => {
  assert.equal(describeTiers({}, "m"), "");
  assert.equal(describeTiers({ scout: "a", analyst: "b", auditor: "c" }, "m"), "scout=a analyst=b auditor=c");
  assert.equal(describeTiers({ auditor: "c" }, "m"), "auditor=c (other tiers use m)");
});

const cleanEnv = (extra: Record<string, string> = {}) => {
  const env: NodeJS.ProcessEnv = { ...process.env, SDLC_NO_DOTENV: "1" };
  for (const key of Object.keys(env)) if (key.startsWith("SDLC_MODEL")) delete env[key];
  return { ...env, ...extra };
};
const stories = async (env: Record<string, string>, ...args: string[]) => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-tier-"));
  return spawnSync(process.execPath, [BIN, "stories", "export invoices", "--engine", "mock", ...args], { cwd: dir, encoding: "utf8", env: cleanEnv(env) });
};

test("the CLI logs the tier models when they are set", async () => {
  const res = await stories({ SDLC_MODEL_ANALYST: "mid", SDLC_MODEL_AUDITOR: "top" });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /tiers: analyst=mid auditor=top \(other tiers use mock\)/);
});

test("without tier variables the CLI keeps the single model", async () => {
  const res = await stories({});
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /model=mock/);
  assert.doesNotMatch(res.stderr, /tiers:/);
});

test("an explicit --model overrides the tiers", async () => {
  const res = await stories({ SDLC_MODEL_ANALYST: "mid" }, "--model", "forced");
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stderr, /model=forced/);
  assert.doesNotMatch(res.stderr, /tiers:/);
});

// ---------- handoff files ----------

const example = async () => {
  const doc = await readFile(join(CLAUDE, "sdlc/handoff.md"), "utf8");
  const match = /```markdown\n([\s\S]*?)\n```/.exec(doc);
  assert.ok(match, "handoff.md needs a ```markdown example");
  return match[1]!;
};

test("the example in the handoff template passes the check", async () => {
  assert.deepEqual(checkHandoff(await example()), []);
});

test("checkHandoff reports each kind of problem", async () => {
  const good = await example();
  assert.match(checkHandoff(good.replace(/^---[\s\S]*?---\n/, "")).join("\n"), /missing front matter/);
  assert.match(checkHandoff(good.replace("confidence: high", "confidence: sure")).join("\n"), /confidence must be one of/);
  assert.match(checkHandoff(good.replace("risk: medium", "")).join("\n"), /risk must be one of/);
  assert.match(checkHandoff(good.replace("## Risks", "## Worries")).join("\n"), /missing section "## Risks"/);
  assert.match(checkHandoff(`${good}\n${"x".repeat(DEFAULT_MAX_TOKENS * 4)}`).join("\n"), /the cap is 400/);
});

const checkCli = (...args: string[]) => spawnSync(process.execPath, [BIN, "handoff-check", ...args], { encoding: "utf8" });

test("handoff-check exits 0 for a good file and 1 for a bad or missing one", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sdlc-handoff-"));
  const good = join(dir, "01-plan.handoff.md");
  const bad = join(dir, "02-tests.handoff.md");
  await writeFile(good, await example());
  await writeFile(bad, "just some notes\n");

  const ok = checkCli(good);
  assert.equal(ok.status, 0, ok.stdout);
  assert.match(ok.stdout, /^ok /);

  const fail = checkCli(good, bad);
  assert.equal(fail.status, 1);
  assert.match(fail.stdout, /FAIL .*02-tests\.handoff\.md/);

  assert.equal(checkCli(join(dir, "nope.md")).status, 1);
  assert.equal(checkCli(good, "--max-tokens", "10").status, 1);
  assert.notEqual(checkCli().status, 0);
});

// ---------- templates ----------

const TIER_MODEL: Record<string, string> = { scout: "haiku", analyst: "sonnet", auditor: "opus" };
const agentFiles = () => readdirSync(join(CLAUDE, "agents")).filter((f) => f.startsWith("sdlc-"));

test("every stage agent names itself, carries its tier's model and loads the compress skill", async () => {
  assert.ok(agentFiles().length >= 8);
  for (const file of agentFiles()) {
    const text = await readFile(join(CLAUDE, "agents", file), "utf8");
    const front = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
    assert.equal(/^name: (.+)$/m.exec(front)?.[1], file.replace(/\.md$/, ""), file);
    const tier = /\((scout|analyst|auditor) tier\)/.exec(front)?.[1];
    assert.ok(tier, `${file}: description must say which tier it runs on`);
    assert.equal(/^model: (.+)$/m.exec(front)?.[1], TIER_MODEL[tier], file);
    assert.match(front, /- compress-handoff/, file);
  }
});

test("workflows.md only names sub-agents and skills that exist", async () => {
  const workflows = await readFile(join(CLAUDE, "sdlc/workflows.md"), "utf8");
  const names = [...new Set([...workflows.matchAll(/`(sdlc-[a-z-]+)`/g)].map((m) => m[1]!))];
  assert.ok(names.length >= 8, `found ${names.length} agent names`);
  for (const name of names) assert.ok(existsSync(join(CLAUDE, "agents", `${name}.md`)), name);
  assert.ok(existsSync(join(CLAUDE, "skills/compress-handoff/SKILL.md")));
});

test("init --tool claude installs the staged flow, and --tool codex does not", async () => {
  const run = (dir: string, tool: string) => spawnSync(process.execPath, [BIN, "init", "--tool", tool], { cwd: dir, encoding: "utf8" });
  const claude = await mkdtemp(join(tmpdir(), "sdlc-flow-"));
  assert.equal(run(claude, "claude").status, 0);
  for (const f of [
    ".claude/skills/sdlc-flow/SKILL.md",
    ".claude/agents/sdlc-security-reviewer.md",
    ".claude/skills/compress-handoff/SKILL.md",
    ".claude/sdlc/workflows.md",
    ".claude/sdlc/handoff.md",
  ]) {
    assert.ok(existsSync(join(claude, f)), f);
  }
  const codex = await mkdtemp(join(tmpdir(), "sdlc-flow-"));
  assert.equal(run(codex, "codex").status, 0);
  assert.ok(!existsSync(join(codex, ".claude")));
});
