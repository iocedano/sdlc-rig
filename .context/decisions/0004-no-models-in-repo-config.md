---
id: 0004
title: Repo config never names models
status: proposed
date: 2026-12-08
---
# 0004. Repo config never names models

## Context
The expert panel (2026-12-08) found that a committed file mapping stages to model IDs lets anyone with write access change which model, and which bill, a teammate's run uses. Measured cost differences across tier mappings were within about 10%.

## Decision
Committed config may name stages and, later, tiers. The mapping from tier to model lives in code defaults or user-level config, never in the repo.

## Consequences
Teams can't pin a model per repo. Revisit if per-repo pinning becomes a real need.
