# Design

## Context

- Touched DSH plugin plane(s): deterministic software plane (`shared/executive-brief-export.ts`, `shared/contracts.ts`, `lib/pack.ts`, `cockpit/{routes,projection}.ts`, `client/**`).
- Checked rejected: R-001 (read-only `vendor/dsh/`), R-018 (on-disk `deliverables/FINAL.md` stays untouched), R-034, R-035, R-037 (read-only projection/export), R-042 (bilingual dictionaries, `--dsw-*` tokens, zero raw machine enums in primary UI copy), R-049 (`2` capabilities, `3` MOD requirements).

## Goals / Non-Goals

- Goals: single shared pure export core driving `bsim pack`, `/bizsim/final?format=clean`, and Layer-0 copy; honest 4-proof strip + drawer (neutral on offline specimen); expandable `EvidenceCoverageBar` + numeric provenance badges; plain-language human decision timeline + adjacent `not_done`/`criticalOpenBlocksAdopt`; honest `SensitivityTornado` across all 5 `EFFECT_KINDS`; upgraded `PanelSpectrumMatrix` with `subagent_session_id` link (hidden on specimen).
- Non-Goals: mutating `FINAL.md`, inventing a second CLI export verb, editing `vendor/dsh/`/`preset.patch.yml`/`brief.tsx`, or adding ungrounded green badges.

## Decisions

- **Single shared renderer**: `src/shared/executive-brief-export.ts` (zero `node:*` imports) backs `lib/pack.ts`, `GET /bizsim/final?format=clean&mode=...`, and `client/contract/clean-export.ts`; `lib/pack.ts` keeps `includeAuditProvenance: true` for default CLI `bsim pack` (`BUG-415`) while `format=clean` / explicit `mode` use `includeAuditProvenance: false`.
- **Honest specimen neutral state**: `isSpecimenOfflineProjection` detects `specimen.readonly === true` with unlinked session so proofs 3 & 4 show calm `'neutral'` status instead of false warnings.
- **No-false-bars rule**: `SensitivityTornado` draws horizontal comparison bars strictly when a same-unit group has `>= 2` comparable `delta` rows; cross-unit or single-row items across all 5 `EFFECT_KINDS` (including `ending_cash`) render threshold cards with color + text dual cues.
- **Deduplicated `detectDeterministicCalc`**: shared between `lib/pack.ts` and `cockpit/projection.ts` to keep zero `jscpd` clones.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| ready / specimen / not_ready / legacy / cold_cache / error | unchanged | unchanged | 4-proof strip (`neutral` on offline specimen), expandable coverage, provenance badges, plain-language ledger, honest tornado/threshold cards, upgraded panel matrix, clean one-pager copy + raw draft fallback | unchanged | strictly read-only |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| Existing `DshHoverCard`, `openDocument`, `openResource`, `GET /bizsim/final` | `@deepseek-ai/dsh-client-ui-primitives` / host HTTP route | `X-BizSim-Export-*` headers optional on fallback; cold cache never returns blank |

- [x] Failure & degraded error paths (`schema < 9`, `not_ready`, missing JSON, escaping symlinks, cold cache) verified
- [x] Rapid clicks / clipboard races stay stateless & idempotent
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (verified via `test:page` & `test:page:dsh`)
- [x] Keyboard Enter / Escape focus retention verified on trust-proof drawer, coverage details, and copy menu

## Alternatives

- Add a separate `bsim brief --export-clean` CLI verb: rejected to keep one single export owner (`pack.ts` + `executive-brief-export.ts`).
- Promote to openspec/rejected/: no (reuses existing R-001, R-018, R-034, R-035, R-037, R-042, R-049)

## Risks / Trade-offs

- None; `docActions.copyFinal` keeps short label `'复制一页纸'` / `'Copy'` matching existing `locale-copy-truth.spec.ts`.

## Migration Plan

none
