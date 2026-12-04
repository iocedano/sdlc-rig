import createPlanAgent from "./plan.ts";
import createStoriesAgent from "./stories.ts";
import createReviewAgent from "./review.ts";
import createReleaseAgent from "./release.ts";
import createSecurityAgent from "./security.ts";
import createTestsAgent from "./tests.ts";
import createInceptionAgent from "./inception.ts";
import { modelForStage, type StageName, type TierModels } from "../tiers.ts";

export function createAgents(model: string, tiers: TierModels = {}) {
  // Each stage runs on its tier's model when one is set, otherwise on `model`.
  const modelFor = (stage: StageName) => modelForStage(stage, model, tiers);

  // ---------- 1. Requirements -> user stories ----------
  const stories = createStoriesAgent({
    model: modelFor("stories"),
  });

  // ---------- 2. Design / technical plan ----------
  const plan = createPlanAgent({
    model: modelFor("plan"),
  });

  // ---------- 3. Code review ----------
  const review = createReviewAgent({
    model: modelFor("review"),
  });

  // ---------- 4a. Tests ----------
  const tests =  createTestsAgent({
    model: modelFor("tests"),
  });

  // ---------- 4b. Release notes ----------
  const release =  createReleaseAgent({
    model: modelFor("release"),
  });
  // ---------- 5. Security ----------
  const security =  createSecurityAgent({
    model: modelFor("security"),
  });

  // ---------- 6. Project inception (onboarding + baseline audit, read-only) ----------
  const inception = createInceptionAgent({
    model: modelFor("inception"),
  });

  return { stories, plan, review, tests, release, security, inception };
}

export type Agents = ReturnType<typeof createAgents>;
export type StoriesResult = Awaited<ReturnType<Agents["stories"]>>;
export type PlanResult = Awaited<ReturnType<Agents["plan"]>>;
export type ReviewResult = Awaited<ReturnType<Agents["review"]>>;
export type TestsResult = Awaited<ReturnType<Agents["tests"]>>;
export type ReleaseResult = Awaited<ReturnType<Agents["release"]>>;
export type SecurityResult = Awaited<ReturnType<Agents["security"]>>;
export type InceptionResult = Awaited<ReturnType<Agents["inception"]>>;
