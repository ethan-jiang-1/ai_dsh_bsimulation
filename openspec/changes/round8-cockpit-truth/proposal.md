# Proposal: round8-cockpit-truth

## Why

Round 8 hunting (`BUG-1145..1152`, `BUG-1199`) found nine verified cockpit/client truth defects: a legacy run reads as pack-incompatible, malformed non-array projection fields fold silently into empty, corrupt `basis/sources.json` is a gate error not a readError, `/bizsim/cases` errors leak absolute host paths, the process summary uses the capped 12 verdicts and disagrees with the projection panel, `readCase` misses a corrupt research plan, tiny valid driver bases fall outside `[min,max]`, legacy runs project `simulation.method: null`, and client warning records can carry `message: undefined`.

## 可观察断言

- 入口: `buildProjection`, `buildProcessDetail`, `readCases`, `deriveCaseSituation`, `extractWhatIfDrivers`, `reportClientWarn` / `readClientWarnings`.
- 看到: legacy schema and legacy what-if method resolve via their domain owners; malformed and unreadable artifacts stay visible in `errors`/`readErrors`; verdict seats and distribution match the projection; errors are portable; a tiny base stays inside its bounds; diagnostics always carry a string message.
- 反例: reverting any single fix turns its named test in `tests/lib/cockpit/round8-cockpit-truth.spec.ts` red.

## What Changes

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`: effective schema version for `collectPackCompat`, research non-array url error, `simulationMethodOf` for the legacy simulation method.
- `packages/bizsim-pack/src/cockpit/projection.ts`: malformed basis/sources shapes become visible errors; corrupt sources is a readError via `noteArtifact`.
- `packages/bizsim-pack/src/cockpit/cases.ts`: include `research/plan.json` in artifact read errors; `portableProjectionText` on the row error.
- `packages/bizsim-pack/src/cockpit/process.ts`: read all verdicts, compute distribution/seats from all, cap only the displayed list.
- `packages/bizsim-pack/src/client/contract/what-if-calc.ts`: `roundCoord` decimal cap 20→100.
- `packages/bizsim-pack/src/client/contract/diagnostics.ts`: `formatError` returns a string for function/symbol.
- `tests/lib/cockpit/round8-cockpit-truth.spec.ts`, `tests/lib/README.md`, `tests/lib/cockpit/cockpit-process.spec.ts`.
- 明确不做：不改 `vendor/dsh/`，不改 cockpit 路由契约。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/{projection,projection-enrichment,cases,process}.ts`, `packages/bizsim-pack/src/client/contract/{what-if-calc,diagnostics}.ts`, `tests/lib/cockpit/round8-cockpit-truth.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/README.md`
- Compatibility: malformed shapes now surface as errors instead of empty; legacy runs are no longer marked pack-incompatible; verdict summary seats now count all verdicts.
- Acceptance: `tests/lib/cockpit/round8-cockpit-truth.spec.ts`, all `tests/lib/cockpit/*.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1145-cockpit-legacy-pack-compat-incompatible`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1146-cockpit-projection-malformed-shape-empty`, `BUG-1147-cockpit-sources-readerror-class`, `BUG-1148-cockpit-cases-error-host-path-leak`, `BUG-1149-cockpit-process-verdict-cap-summary`, `BUG-1150-cockpit-readcase-research-error`, `BUG-1151-cockpit-whatif-tiny-bounds`, `BUG-1152-cockpit-legacy-simulation-method-null`, `BUG-1199-client-diagnostics-message-undefined`
- why_this_many: All nine cards are one contract family — the read-only cockpit projection and its client contract must report derived state truthfully: visible read errors, same owner resolution, same numbers, portable messages, string diagnostics.
- not_split_because: One projection owner pair (`cockpit/` + `client/contract`) and one fixture shape; splitting would duplicate the same projection read paths.
- landing_order: 5 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/projection.ts`
- seam: state
- bounded question: Does the read-only cockpit projection report derived state truthfully across legacy schema, malformed artifacts, capped verdict lists, tiny numeric bounds, and client diagnostics?
- adjacent contracts: `cockpit/projection`
- evidence seam: `tests/lib/cockpit/round8-cockpit-truth.spec.ts`
- not in scope: `vendor/dsh/`, cockpit route auth contract
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-cockpit-truth/`
- discovery entry: `_backlog/bugs/BUG-1145..1152, BUG-1199`
- earliest capture layer: in-process cockpit projection specs (`tests/lib/cockpit/`)
