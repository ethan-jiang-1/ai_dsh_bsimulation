# Design

## Context

Both deterministic software planes (host/CLI/calculator + cockpit client); zero model-visible prompt or preset changes.
- Checked rejected: R-032, R-033, R-037, R-038, R-039, R-042, R-043, R-044, R-045, R-046

## Goals / Non-Goals

- Goals: Validate and serve a real bundled café specimen (`packages/bizsim-pack/specimens/cafe-payback/`) through the existing read-only `/bizsim/projection` and `/bizsim/final` routes; share `mergeDriverDomain`/`isStepGridAligned` and extend `WhatIfLab` cleanly so zero shadow calculator exists; keep `Cases` isolated from bundled specimens; fall back honestly to the static walkthrough if the specimen fails.
- Non-Goals: No new HTTP route, no `src/lib/state.ts` or `src/lib/pack-id.ts` changes, no `vendor/dsh` edits, no `runs/` writes, no `Ask in chat` mutation from specimen preview.

## Decisions

1. **Shared pure driver-bound helpers (`src/shared/what-if.ts`)**: Export hardened `MergedDriverDomain`, `mergeDriverDomain` (ignores non-finite bounds, omits explicit `undefined` keys), and `isStepGridAligned` (enforces finite inputs, `step > 0`, `min <= max`, `min <= base <= max`) so host and client share one implementation with zero clone debt.
2. **Optional validated `drivers` (`model.json` → `detail=studio`)**: Allow `scenarios/model.json` to declare `drivers: [{ basis_id, min, max, step }]`. `buildWhatIfStudioModel` (with factored `readDerivedMarkdownMeta`) validates each entry fail-closed against referenced `numericBasis` and merged `DRIVER_DOMAIN_RULES`. Client `extractWhatIfDrivers` re-validates defensively and restricts/orders sliders to declared drivers when non-empty.
3. **Display-safe What-If evaluation (`evaluateWhatIfDisplay`)**: Factor `collectEvaluatedEntries` and `rowBaseFields` shared by `evaluateWhatIf` and `evaluateWhatIfDisplay`. Keep `evaluateWhatIf` omitting invalid/non-finite rows for backwards compatibility; `evaluateWhatIfDisplay` preserves base-computable `calc.static_payback_months.v1` rows when contribution `<= 0` (`currentValue: null`, `unachievablePayback: true`), evaluating unrounded `targetStatus` and `fixedCostStatus`.
4. **Bundled read-only specimen (`specimens/cafe-payback/`)**: Author a complete `v12`, `stress_test`, `closed` (`closed_unpublished`, `session_id: null`) bundle passing all 14 content/protocol `bsim check` gates (excluding `pack` self-hash and `trace`). Ship `specimens/**` via `package.json#files` without `bin/bsim.mjs` (keeping `language-discipline` clean).
5. **Existing routes + fail-closed resolver (`src/cockpit/specimen.ts` + `routes.ts`)**: Keep 10 routes. Factor `resolveSpecimenQuery` shared by `/bizsim/projection` and `/bizsim/final`. Validate lowercase slug matching `SPECIMEN_ID_RE`, `lstatOrNull` on `specimensRoot`, `assertRealPath`, `assertNoSymlinks`, `isRunDir`, `readState` (`session_id === null`), and `runGates(target, SPECIMEN_GATES)`. Refuse `?specimen` combined with `run` or `session`. Redact `run.path` to `specimen:<id>`, normalize bundled `pack_compat` to `matched` with installed version, emit `specimen: { id, readonly: true }`, and link `FinalLink` to `bizsim/final?specimen=<id>`.
6. **Native specimen UI with static fallback (`specimen-store.ts` + `guide.tsx` + `registration.tsx`)**: Layer-0 `useSpecimen` fetches projection + studio in parallel with `async-guard` cancellation and `onStoreReset` teardown. Both responses must pass strict readiness checks (`errors: []`, `readErrors: []`, `extractWhatIfDrivers(studio).length > 0`). `registration.tsx` injects `renderSpecimenDossier` rendering native read-only `FullLifecycleDossier` (`inputActions: null`, `openDocument: undefined`). Any failure falls back to the static walkthrough with zero `<input>` elements. Add bilingual `studio.metric.*` and specimen copy keys.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake (specimen ready) | specimen never listed | unchanged | native read-only `FullLifecycleDossier` + 3-slider `WhatIfLab` inside `GuidePage` | unchanged | draft & attachments preserved; zero submit |
| blank_intake (specimen error/loading) | specimen never listed | unchanged | loading notice or static walkthrough (0 `<input>`) | unchanged | draft & attachments preserved; zero submit |
| ready / not_ready+HITL / legacy / error | unchanged | unchanged | existing cases keep auto-derived or declared drivers | unchanged | existing locks unchanged |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `main` (`bizsim-guide`) | `@deepseek-ai/dsh-client-ui-layout` `selectPanel` | Swaps guide panel in place without touching session/composer |
| `conversation.input.dock` | `QuickstartDock` + native composer | Card 3 opens `guide.preview()` without `setDraft` or `submit` |

- [x] Failure & degraded error paths (500 / invalid specimen / missing studio drivers) verified without unhandled rejection
- [x] Rapid open/back/reset race guarded via `async-guard` generation counter and `onStoreReset`
- [x] 390×820 + 1280×800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention and slider `aria-valuetext` verified

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `resolveBundledSpecimen` | absent param uses normal `run`/`session` flow; empty `specimen=` → `400 invalid-specimen` | non-slug / traversal / NUL / combined with `run` or `session` → `400 invalid-specimen` | unsupported schema or failing gate → `400 invalid-specimen` | valid `v12` bundle passing 14 gates → `200`, `run.path: "specimen:<id>"`, `pack_compat: matched` | stateless read-only; never reads/binds sessions (`session_id` must be `null`) | no negative cache; next request re-evaluates cleanly |
| `buildWhatIfStudioModel` `drivers` | omitted → `extractWhatIfDrivers` auto-derives bounds | non-object, NaN, `step<=0`, `min>=max`, off-grid, out-of-domain → rejected | legacy `v7..v11` without `drivers` unaffected | valid declared drivers projected onto `studio.model.drivers` | stateless per projection | next read reflects repaired file |
| `useSpecimen` fail-closed gate | `enabled=false` → `idle`, no fetch | missing `brief`, non-empty `errors`/`readErrors`, wrong `schema`, or 0 drivers → `fallback` | N/A | valid projection + studio + >=1 driver → `ready` | reset on `onStoreReset`; stale responses ignored via generation token | re-opening triggers fresh fetch |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `resolveBundledSpecimen` | symlinked `specimensRoot`, symlinked `specimens/<id>`, or escaping symlink inside bundle (`FINAL.md`) → `400 symlink-specimen` / `invalid-specimen` | unreadable `state.json`, corrupt JSON, or failing gate → `400 invalid-specimen` with no host path leak |

## Alternatives

- Shipping a client-only static coffee calculator: rejected (R-038, R-037 — creates a second unverified What-If engine).
- Adding a new `/bizsim/specimen` endpoint: rejected (unnecessary surface expansion when `/bizsim/projection` and `/bizsim/final` already own read-only case projections).
- Listing the bundled specimen in `Cases`: rejected (R-045 — user history stays scoped to registered workspaces).
- Promote to openspec/rejected/: no (R-032/R-033/R-037/R-038/R-044/R-045 already cover the forbidden routes)

## Risks / Trade-offs

- Bundled specimen `bsim check` runs on request: acceptable because specimen files are tiny (~33 small files, local pack dir); `resolveBundledSpecimen` keeps `runGates` strictly read-only (`R-026`) and skips `pack` / `trace`, while `projectBundledSpecimen` normalizes bundled `pack_compat` to `matched` so rebuilding `lib/` never churns `specimens/cafe-payback/state.json`.
- Tarball size: one compact Markdown/JSON specimen adds ~20 KB uncompressed (~7 KB gzipped), well within budget.

## Migration Plan

none
