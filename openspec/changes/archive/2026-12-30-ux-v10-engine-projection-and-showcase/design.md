# Design

## Context

- Touched plane: deterministic software plane (host HTTP read-only projection routes, workspace settings persistence, 5 bundled 14-gate specimens, shared zero-Node data predicates, and read-only DSH client UI shell).
- Checked rejected: `R-001` (vendor/dsh read-only), `R-003` (zero runtime npm deps), `R-037` (read-only cockpit, no case writes from UI), `R-038` (keep native DSH composer intact), `R-039` (no standalone create-case form), `R-041` (no optional services in top-level `inject`), `R-042` (pure `--dsw-*` tokens, zero `#hex`, bilingual dictionary parity, no fake DOM clicks), `R-043` (clean ESM bundle exporting `{ apply, inject }` with clean `dispose()`), `R-045` (bundled specimens never listed in `Cases`), `R-046` (no live Chrome inside `pnpm test`).

## Goals / Non-Goals

- Goals:
  1. Serve all 5 registered simulation methods (`GET /bizsim/methods`) and all 5 validated 14-gate bundled specimens (`GET /bizsim/specimens`) read-only with path redaction and zero leakage into `Cases`.
  2. Replace hard-coded `what-if` studio checks (`specimen.ts:146`, `specimen-store.ts:38`) with one shared isomorphic `hasStudioModelData(studio)` exposed via Layer-0 `src/client/contract/` so host and client share one predicate without L0→L1 dependency inversion.
  3. Generalize `studio.ts` to project all 5 engine payloads (`cashflow`, `funnelCohort`, `inventoryWorkingCapital`, `pricingChannelMix`) and collect/enrich `conditional_refs` across every strategy-bearing engine.
  4. Persist `simulation_method` (`'auto'` + 5 registered IDs, strictly rejecting `'custom'`) in `_run-settings.json` (`v: 1`), independent of `SETTINGS_FIELDS`/`POSTURE_FIELDS`, wired into `bsim init` and `cockpit/new-case.ts`.
  5. Register unique root `SlotFactory` `'bizsim.studio.lab.host'` (`children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`) and root `settings.section` (`id: 'bizsim-engines'`), upgrade `GuidePage` to the UX v10 5-engine showcase (retiring the outdated "no multi-period cashflow" disclaimer), and expose bilingual engine choice in `SettingsTab` and `SettingsEntry`.
- Non-Goals:
  - Building React Labs #3/#4/#5, `chart-kit.tsx`, or upgrading `tool.call.toolview` receipt cards (Change 4/4).
  - Modifying `vendor/dsh/` or adding runtime npm dependencies.

## Decisions

1. **Unique root `SlotFactory` (`bizsim.studio.lab.host`)**: Mirror `vendor/dsh/packages/client/ui-settings-general/src/client/index.ts` (`registerFactory({ name: 'settings.section.view', scope: 'root', children: { 'settings.section': ... } })`). Registering `'bizsim.studio.lab.host'` once at `scope: 'root'` with `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }` guarantees single child-slot ownership, avoids duplicate-declaration crashes when both `DecisionView` and `GuidePage` render labs, and prevents `SlotAssemblyError` when `GuidePage` renders outside a `SessionProvider`. Guard `typeof ctx.slots.registerFactory === 'function'` so minimal test mocks omitting `registerFactory` remain compatible; `StudioLabHost` dispatches via `renderSlot('bizsim.studio.lab', labProps, { entryKey: method })`.
2. **Root `settings.section` (`bizsim-engines`)**: Register a dedicated root-scoped `EngineCatalogSettingsSection` component on DSH's `settings.section` list slot (`id: 'bizsim-engines'`, `scope: 'root'`) that reads `/bizsim/methods`, displays all 5 engines with boss questions, and allows workspace preference switching via `/bizsim/workspace` + `/bizsim/run-settings` without requiring a `sessionId`.
3. **Shared `hasStudioModelData(studio)`**: Define in `packages/bizsim-pack/src/shared/methods/registry.ts` (zero-Node) and re-export through Layer-0 `packages/bizsim-pack/src/client/contract/types.ts` (or `specimen-store.ts`). Checks `what-if` (`drivers` or `derived` + `numericBasis`), `multi-period-cashflow` (`model.cashflow.strategies.length > 0`), `funnel-cohort` (`model.funnelCohort.strategies.length > 0`), `inventory-working-capital` (`model.inventoryWorkingCapital.strategies.length > 0`), and `pricing-channel-mix` (`model.pricingChannelMix.strategies.length > 0`).
4. **Workspace `simulation_method` in `_run-settings.json` v1**: Keep `SETTINGS_FIELDS = ['pace', 'evidence', 'output']` and `POSTURE_MAP` untouched so H0 posture table invariants stay invariant. Validate `simulation_method` separately against `['auto', ...listSharedSimulationMethods().map(m => m.id)]`; reject `'custom'` and unknown IDs with `RunSettingsError(..., { code: 'invalid-settings-value', field: 'simulation_method' })`. Missing field in legacy `v: 1` files normalizes to `'auto'`. When `bsim init` omits `--method` (or `createCase` omits explicit `simulationMethod`), resolve from `_run-settings.json` if valid and non-`'auto'`, else fall back to `what-if`.
5. **5 Bundled 14-Gate Specimens**: Ship `chain-expansion-cashflow`, `douyin-apparel-funnel`, `seasonal-goods-inventory`, and `meituan-promo-mix` alongside `cafe-payback` under `packages/bizsim-pack/specimens/`, all at `run_schema_version: 14`, `session_id: null`, computed by real `bsim calc`, passing all 14 `SPECIMEN_GATES` with zero backticked repo paths, and referenced by `specimen_id` in each engine's `ENGINE.md`.
6. **UX v10 `GuidePage` Showcase**: Preserve IA-1 navigation (`GUIDE_ID`, `GuideFooter`, `Escape`/Back focus return, zero draft mutation, zero `Cases` listing). Present 5 engine tabs fetched from `/bizsim/methods` + `/bizsim/specimens`, 4-step plain-language flow, interactive lab via `renderFactorySlot('bizsim.studio.lab.host', ...)` (with direct `resolveStudioLab` fallback when mounted outside `SlotRenderer`, and an honest read-only KPI summary card for methods whose interactive React Lab lands in Change 4/4), plus full read-only dossier disclosure and static fallback when specimens fail validation.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake | Unchanged (4 cues) | Unchanged | N/A | Unchanged | Native composer untouched; `SettingsEntry` hidden on blank; `GuidePage` reachable via footer/hero without touching draft |
| ready (all 5 methods) | Unchanged | Unchanged | `StudioDetail.model` carries active method payload + `conditional_refs`; `WhatIfLab`/`CashflowLab` continue rendering, Change 4 migrates all 5 | Unchanged | `SettingsEntry` hidden when case bound |
| specimen preview (`GuidePage`) | Specimens excluded from `Cases` (`R-045`) | Read-only dossier via `renderSpecimenDossier` | Renders specimen lab or honest read-only KPI summary card; zero case writes | `detail=process` served read-only | Original session, draft, and attachments untouched |
| error / unavailable | Unchanged | Unchanged | Specimen validation failure falls back honestly to static walkthrough with zero sliders | Unchanged | Settings 500/400 rolls back optimistic radio selection to persisted value |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `SlotRegistry.registerFactory` / `renderFactorySlot` | `vendor/dsh/packages/client/ui-renderer/src/client/registry.ts` (`registerFactory`), `scoped-slots.tsx` (`renderFactorySlot`), `ui-settings-general/src/client/SettingsSectionView.tsx` | `registerFactory({ name, scope: 'root', children })` owns child slots exclusively; keyed child dispatch uses `renderSlot(slotName, props, { entryKey })`; root scope never requires `SessionProvider` |
| `settings.section` list slot | `vendor/dsh/packages/client/ui-settings-general/src/client/index.ts` | `kind: 'list'`, `scope: 'root'`; accepts `{ name: 'settings.section', id, order, label, locale }` and works cleanly when `ui-settings.config.enabled: false` |
| `SlotMap` contract test | `tests/contracts/dsh-client-contracts.spec.ts` | Plugin-declared `registerFactory({ children })` child slots (`bizsim.studio.lab`) are discovered from client source alongside `vendor/dsh` `SlotMap` while undeclared slots still fail closed |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable specimen / malformed JSON) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (generation tokens & `AbortController` in `specimen-store.ts` & `settings.ts`)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (responsive CSS grid with pure `--dsw-*` tokens)
- [x] Keyboard Enter / Escape / Arrow focus retention verified on `GuidePage` engine/step tabs and `SettingsEntry` popover

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `validateRunSettingsInput` (`simulation_method`) | Omitted field normalizes to `'auto'` | Non-string / `'custom'` / unknown ID -> `400 invalid-settings-value (field: simulation_method)`, disk untouched | Legacy `v: 1` file without `simulation_method` reads cleanly as `'auto'` | Valid `'auto'` or any of 5 registered method IDs persists atomically under workspace lock | Workspace-scoped settings apply identically across sessions in that workspace | Failed save leaves persisted file intact; retry with valid ID succeeds |
| `GET /bizsim/specimens` & `resolveBundledSpecimen` | Missing specimens root returns `404` or empty fail-closed list | Traversal / unknown slug / tampered JSON / non-null `session_id` -> `400 invalid-specimen` (or omitted from list) | Existing `cafe-payback` (`what-if`) passes all 14 gates + `hasStudioModelData` | 4 new `v14` specimens (`multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`) pass 14 gates + `hasStudioModelData` | Stateless read-only (`auth: 'anonymous'`), never bound to a session or `Cases` | Fixing tampered artifact restores `200` on next fresh read |
| `GET /bizsim/methods` | Returns all 5 registered manifests from `listSimulationMethodManifests()` | Non-GET/HEAD method -> `405 method-not-allowed` | `what-if` + `multi-period-cashflow` included with schema metadata | All 5 registered engines served dynamically from generated manifests (zero hardcoded list) | Stateless read-only (`auth: 'anonymous'`) | Repeatable idempotent read |
| `hasStudioModelData` (`specimen.ts` + `specimen-store.ts`) | Missing/null studio or empty `model` -> `false` (fail closed) | Wrong schema or empty strategies/drivers -> `false` | `what-if` (`derived` + `drivers`) and `multi-period-cashflow` (`cashflow.strategies`) -> `true` | `funnelCohort`, `inventoryWorkingCapital`, `pricingChannelMix` with non-empty `strategies` -> `true` | Pure isomorphic function, no session state | Next valid studio payload immediately evaluates `true` |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `resolveBundledSpecimen` / `listBundledSpecimens` | Symlinked specimens root, symlinked specimen dir, or nested symlink inside specimen refused (`symlink-specimen` / `invalid-specimen`) | Unreadable `state.json`, missing required artifacts, or failing gate refused fail-closed (`400`, omitted from valid catalog) |
| `readRunSettingsResult` / `writeRunSettings` | Symlinked `_run-settings.json` or `runs/` refused (`settings-unreadable` / `symlink-runs`) | Corrupt/non-object JSON or unreadable file refused (`settings-unreadable`), never overwritten |

## Alternatives

- Declaring `bizsim.studio.lab` directly on both `DecisionView` and `GuidePage` registrations: rejected because DSH `SlotCore` forbids duplicate child-slot declarations (`already declared`) and `GuidePage` has no `SessionProvider`.
- Putting `hasStudioModelData` in Layer-1 `studio-labs.tsx` and importing it from Layer-0 `specimen-store.ts`: rejected because it violates `verify-client-domain-graph` (L0 must never import L1).
- Adding `'custom'` to `simulation_method` or adding `simulation_method` to `SETTINGS_FIELDS`: rejected because simulation methods are closed deterministic registries (`R-032`), and mutating `SETTINGS_FIELDS` breaks `POSTURE_MAP` totality tests.
- Promote to openspec/rejected/: no (local to existing R-032/R-037/R-042/R-045 guardrails)

## Risks / Trade-offs

- Five full 14-gate specimens add tracked JSON/MD fixtures under `packages/bizsim-pack/specimens/`; keeping each specimen concise and realistic controls tarball size while proving every engine end-to-end.
- Adding 2 HTTP routes (`10 -> 12`) and 1 `settings.section` slot entry (`29 -> 30`) updates pinned count assertions in `specimen.spec.ts`, `dsh-loader-composition.spec.ts`, and `dsh-plugin-lifecycle.spec.ts`.

## Migration Plan

none (additive `v: 1` settings field defaulting to `'auto'`; additive read-only routes and bundled specimens).
