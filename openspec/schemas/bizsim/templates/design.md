# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Context

<!-- Current owners, constraints, and touched DSH plugin plane(s):
     deterministic software plane | model-visible agent plane | both
     Run `pnpm openspec:rejected --domain <domain>` before authoring. -->
- Checked rejected: <!-- R-NNN, ... | none: <checked domain(s) and why none apply> -->
<!-- Optional when intentionally reopening an active rejected route (move to ## Superseded before archiving):
- Supersedes: R-NNN
-->

## Goals / Non-Goals

## Decisions

<!-- Concrete mechanism choices and native DSH seams/slots used (iron law: never edit/patch/fork vendor/dsh; pin adjustments require explicit human instruction + upstream sync only) -->

<!-- UI/UX Contract (required when touching packages/bizsim-pack/src/client/** or src/cockpit/**):
## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | | | | | |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| e.g. @deepseek-ai/dsh-client-ui-primitives / sessions / conversation.blocks | | |

- [ ] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [ ] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard Enter / Escape focus retention verified
-->

## Guard Decision Table

<!-- Required when this change adds or changes a guard (any check that decides
     allow/deny); delete this section when no guard is touched. Fill all six
     cells, and add the symlink / unreadable-input rows for a governance guard.
     The reviewer falsifies every cell in the first review round, before
     reading the green tests. -->

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| <guard> | | | | | | |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| <guard> | | |

## Alternatives

<!-- Real alternatives that lost and the failure each would cause; if none: `none: <reason>` -->
- Promote to openspec/rejected/: <!-- yes (<domain>: <route>) | no (<why local-only>) -->

## Risks / Trade-offs

## Migration Plan

<!-- Required when existing runs, profiles, or main spec identities move; otherwise `none` -->

## Open Questions

<!-- Optional: omit when none; never park a decision that changes spec, approach, or tasks -->
