/**
 * Model tiers: run each stage on the cheapest model that can do it.
 *
 * Tiers are roles, not model names. Set the model for each role in the environment (or the
 * project's .env): SDLC_MODEL_SCOUT, SDLC_MODEL_ANALYST, SDLC_MODEL_AUDITOR. A tier that is not
 * set falls back to the single model (--model, SDLC_MODEL or the engine default), so nothing
 * changes until you opt in.
 */

export const TIERS = ["scout", "analyst", "auditor"] as const;
export type Tier = (typeof TIERS)[number];
export type TierModels = Partial<Record<Tier, string>>;

/** Which tier each stage runs on. Keys must match the agents returned by createAgents. */
export const STAGE_TIER = {
  release: "scout", // release notes are a summary of commits
  stories: "analyst",
  plan: "analyst",
  review: "analyst",
  tests: "analyst",
  inception: "analyst",
  security: "auditor", // the expensive mistakes live here
} as const satisfies Record<string, Tier>;

export type StageName = keyof typeof STAGE_TIER;

export function tierModels(env: NodeJS.ProcessEnv = process.env): TierModels {
  const models: TierModels = {};
  for (const tier of TIERS) {
    // An unset CI variable arrives as an empty string; treat it as not set.
    const value = env[`SDLC_MODEL_${tier.toUpperCase()}`]?.trim();
    if (value) models[tier] = value;
  }
  return models;
}

export function modelForStage(stage: StageName, fallback: string, tiers: TierModels): string {
  return tiers[STAGE_TIER[stage]] ?? fallback;
}

/** One line for the log, e.g. "scout=a analyst=b (unset tiers use c)". Empty when no tier is set. */
export function describeTiers(tiers: TierModels, fallback: string): string {
  const set = TIERS.filter((t) => tiers[t]).map((t) => `${t}=${tiers[t]}`);
  if (set.length === 0) return "";
  return set.length === TIERS.length ? set.join(" ") : `${set.join(" ")} (other tiers use ${fallback})`;
}
