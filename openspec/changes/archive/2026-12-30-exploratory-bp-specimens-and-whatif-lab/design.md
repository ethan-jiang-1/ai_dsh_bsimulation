# Design

## Context

- Plane: both (deterministic host/shared/browser projection & UI plane; zero prompt/skill changes).
- Checked rejected: `R-032` (causal DAG grounded in deterministic engine, zero mental math), `R-033` (strict dimensional units, zero silent rescaling), `R-037` (read-only Cockpit UI, draft-only in-memory What-If), `R-042` (zero `#hex`, zero literal UI copy, pure `--dsw-*` tokens), `R-045` (bundled specimens never enter `/bizsim/cases`), `R-064` (single core `what-if` v2 engine; zero new vertical peer engines).

## Goals / Non-Goals

- Goals:
  - End-to-end `model.causal` wiring with strict wire narrowing and zero regression to legacy v1 wire snapshots.
  - Fix two latent `buildCausalStudioModel` defects: emit hydrated `compiled.doc.nodes` (not raw `doc.nodes`) and emit `goal_seeks_config` separately from computed `goal_seeks`.
  - Add 3 clean exploratory BP flagship specimens (`bp-chain-expansion`, `bp-ai-saas-launch`, `bp-hardtech-mfg`) passing all 14 `SPECIMEN_GATES` and `crossCheckBrief`.
  - Upgrade `WhatIfLab` core with zero-jargon 4-block layout, pure `--dsw-*` SVG risk band, plain-language formula ledger, red-team notes, `?` guide strip, full-width dossier stacking, and 390px responsiveness.
- Non-Goals:
  - No edits to `vendor/dsh/`, `tool-views.tsx`, `GuidePage`, `SettingsTab`, `registration.tsx`, `preset.patch.yml`, `basis/SKILL.md`, or `src/shared/what-if.ts`.
  - No deletion of legacy engines/specimens (Change 3/3).
  - No new `.module.css` file (preserving `<style data-plugin="dsh-bizsim-pack">` count `=== 2`).

## Decisions

1. **Zero-key-drift conditional spread in `cockpit/studio.ts`**: Emit `...(causal ? { causal } : {})` inside `studio.model` so legacy v1 runs emit zero extra keys and `tests/fixtures/cockpit/projection-wire-snapshot.json` stays byte-identical.
2. **Single shared type guard `isCausalWhatIfStudioPayload`**: Tighten the shared predicate in `src/shared/methods/what-if-causal.ts` (checking `schema`, `title_zh`, `period_unit`, `horizon`, non-empty `nodes`/`scenarios`, `summaries`, `series`) and reuse it across `studio.ts`, `hasStudioModelData`, `wire.ts`, `specimen-store.ts`, and `studio-labs.tsx`.
3. **Reuse existing `chart-kit.tsx` and `studio.css`**: Put `WhatIfCausalLab` in `src/client/decision/what-if-causal-lab.tsx` (Layer 1 `decision/`), keep `WhatIfLegacyLab` inside `studio-labs.tsx` preserving exact `M57` reset anchor, append pure `--dsw-*` styles to `studio.css` preserving exact `M44` line, and switch `SvgCartesianFrame` to `height: auto; overflow: hidden` for 390px safety.
4. **Full-width dossier lab & open factory slot**: Stack `SensitivityTornado` and the Lab directly inside `.dossierBandGrid` (no `.bsim-studio-grid-2` 50% squeeze) and remove the closed `resolveStudioLab()` pre-block ahead of `renderFactorySlot(STUDIO_LAB_HOST_FACTORY, ...)`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | Unchanged | Unchanged | `ready` / `not_ready` render `WhatIfCausalLab` full-width on `model.causal` or `WhatIfLegacyLab` on v1; corrupt `model.causal` fails closed to wire error / `renderLabEvalError` | Unchanged | Unchanged (draft-only `setDraft` handoff) |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `STUDIO_LAB_HOST_FACTORY` / `bizsim.studio.lab` | `packages/bizsim-pack/src/client/registration.tsx` + `tests/contracts/dsh-plugin-lifecycle.spec.ts` | Factory renders keyed `bizsim.studio.lab` entries and falls back cleanly; `style[data-plugin]` remains `2` |

- [x] Failure & degraded error paths (`model.causal` malformed shape, `compileCausalModel` throw, `unachievable_in_bounds` goal seek) fail closed without unhandled rejection
- [x] Rapid slider/number edits & run-switch reset (`runPathRef`) recompute synchronously in memory with zero disk writes and reset stale overrides on case switch
- [x] 390x820 + 1280x800 zero horizontal overflow (`height: auto`, `overflow: hidden`, `min-width: 0`, `.bsim-table-wrap`)
- [x] Keyboard accessible `role="tablist"` tabs, `DualControlSlider` buffered numeric Enter/Escape, native `<details>` `?` guide toggle

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `isCausalWhatIfStudioPayload` (`wire.ts`, `registry.ts`, `specimen-store.ts`, `studio.ts`) | `model.causal === undefined` allowed for legacy v1 | empty `nodes`/`scenarios`, bad `schema`/`horizon`/`period_unit`, missing `summaries`/`series` rejected fail-closed | v1 `what-if` runs omit `causal` key and keep v1 path | v2 `bizsim-causal-what-if/2` passes and dispatches `WhatIfCausalLab` | stateless pure predicate | caller renders error state / `renderLabEvalError` with Reset |
| `resolveBundledSpecimen` (3 new specimens) | omitted slug refused `400` | traversal/tamper/bad driver refused `400` | legacy 5 specimens continue passing | 3 new `bp-*` specimens pass 14 gates and `hasStudioModelData` | `session_id: null`, never enters `/bizsim/cases` | deterministic read-only |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `resolveBundledSpecimen` / `loadCausalBasisContext` | refuses symlinked root, leaf, or internal file (`rejectSymlinks: true`) | returns coded `400 invalid-specimen` / Studio error without path/errno leak |

## Alternatives

- Rewriting V10 `FullLifecycleDossier` or creating a new `.module.css`: rejected because it violates minimal-change preservation and breaks `dsh-plugin-lifecycle.spec.ts` `style[data-plugin] === 2`.
- Promote to openspec/rejected/: no (reuses existing Active R-032, R-033, R-037, R-042, R-045, R-064)

## Risks / Trade-offs

- Running 2,000 Monte Carlo trials on every slider drag could cause jank; mitigated by returning the server's exact `2,000`-trial result when untouched and capping live interactive re-samples at `min(trials, 600)` (still deterministic fixed-seed `< 16ms`).
- Existing 5 legacy specimens remain during Change 2 until Change 3 removes them atomically alongside the 4 legacy engines.

## Migration Plan

none (additive `model.causal` optional field and 3 new read-only bundled specimens; zero breaking wire change to v1 runs).
