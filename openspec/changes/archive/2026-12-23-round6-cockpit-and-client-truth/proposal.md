# Proposal: round6-cockpit-and-client-truth

## Why

Round 6 adversarial auditing filed 15 P0/P1 defects across cockpit HTTP route boundaries, read-only projection/process/studio/cases truth, and client cache/sync/option-resolution logic (`BUG-1034..1048`, 2 P0 / 13 P1). Fixing them in one cohesive OpenSpec change closes protected-root and symlink-target leaks, eliminates stale/false state displays, and preserves every existing pinned contract test.

## 可观察断言

- 入口: `POST /bizsim/case/accept-pack`, `POST /bizsim/cases`, `POST /bizsim/run-settings`, `POST /bizsim/intake/import`, `POST /bizsim/cases/new`, `GET /bizsim/projection`, `GET /bizsim/final`, `POST /bizsim/session/enter`, Cockpit client store/settings/brief UI
- 看到: `accept-pack` refuses runs inside `DSH_HOME`/protected roots; `cases`, `run-settings`, `intake/import`, `cases/new`, `projection`, `process`, and `studio` redact host and external symlink target paths; `G18` errors stay out of `readErrors`; `syncSettingsLocale` retry merges remote `pace`; `store.ts` clears stale data on terminal errors and invalidates in-flight loads on last unsubscribe; `process.ts` anchors `PASS`/`FAIL` and reports `reviewedUnreadable`; `cases.ts` surfaces corrupt `DECISION.json`; `askWithRecorded` resolves numeric `recommended` before filtering; `bindRoute` handles `?run=&session=`; `projection`/`final` check symlinks before `isRunDir` and `validateEnterTarget` rejects same-workspace symlink runs.
- 反例: Breaking any one of the 15 per-card fixes flips its named permanent regression red (`pnpm backlog:prove-red`).

## What Changes

- **Route boundaries & portable refusals (`BUG-1034`, `BUG-1035`, `BUG-1036`, `BUG-1046`, `BUG-1047`)**: `assertWorkspaceBoundary` on `acceptPackRoute` + portable error redaction across `acceptPackRoute`, `casesRoute`, `runSettingsRoute`, `intakeImportRoute`, and `newCaseRoute`; `bindRoute` parses empty `run=` query param; `symlinkedRunRefusal` runs before `isRunDir` (preserving `ELOOP`/`ENAMETOOLONG`/`EACCES` as `404 not-a-run` and skipping depth-1 OS symlinks); `validateEnterTarget` refuses symlinked `run`.
- **Projection, process, studio, cases truth (`BUG-1037`, `BUG-1041`, `BUG-1043`, `BUG-1044`, `BUG-1048`)**: route `GrammarError` to `gate` sink in `projection-enrichment.ts` and redact external `G18` symlink targets via `portableProjectionText` across `projection`, `process`, and `studio`; exclude `closed`+`blocked` from `publish.published`; validate schema-1 receipts in `receiptCount`; anchor `^PASS\b`/`^FAIL\b` in `process.ts`; surface corrupt `DECISION.json` in `cases.ts` and `reviewedUnreadable` (with `zh`/`en` dictionary parity) in `process.ts`. `BUG-1042` is closed `不修` (pinned by `projection-v9.spec.ts:165`).
- **Client state sync & option resolution (`BUG-1038`, `BUG-1039`, `BUG-1040`, `BUG-1045`)**: always send `{ locale: next.locale }` patch in `syncSettingsLocale` retries; clear stale cache on terminal failure codes in `store.ts` and `projectionState`; call `bump(current.seq)` on last unsubscribe in `store.ts`; resolve numeric `recommended` indices before filtering in `askWithRecorded`.
- 明确不做：不修改 `vendor/dsh/`；不弱化任何既有契约测试；`BUG-1036` 保持 `POST /bizsim/run-settings` 对 `settings-unreadable` 的 HTTP `500`（`routes-adversarial.spec.ts:513` 锁定）并脱敏宿主路径；`BUG-1041` 保持 `accepted_working_view` 作为 `publishRun()` 的终态已发布状态（`round2-projection-truth.spec.ts:107` 锁定）；`BUG-1043` 保留合法 schema-1 非 `FINAL.md` 回执计数（`round2-projection-truth.spec.ts:84` 锁定）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/{routes,projection-enrichment,projection,process,studio,cases}.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/client/contract/{settings,store,format,dictionaries-en,dictionaries-zh}.ts`.
- Compatibility: preserves all existing pinned cockpit/client contract tests; rebuilds `packages/bizsim-pack/lib/` via `pnpm build:pack`.
- Acceptance: 15 per-card `prove-red` RED→GREEN proofs + `test:spec` + `test:e2e` + `test:client:whole` + `typecheck` + `lint` + `openspec:check` + independent `research` subagent review.

## Decomposition

- source_issue: `BUG-1034-accept-pack-route-missing-boundary`
- change_count: 1
- this_change: `round6-cockpit-and-client-truth`
- carried_issues: `BUG-1035-cases-route-leaks-symlink-target`, `BUG-1036-run-settings-post-500-and-path-leak`, `BUG-1037-enrichment-g18-readerrors-and-target-leak`, `BUG-1038-locale-retry-overwrites-concurrent-settings`, `BUG-1039-store-retains-stale-data-on-terminal-errors`, `BUG-1040-store-late-resolve-after-unsubscribe`, `BUG-1041-accepted-working-view-reported-published`, `BUG-1043-present-jsonl-receipt-count-counts-garbage`, `BUG-1044-process-checks-substring-pass-fail-regex`, `BUG-1045-ask-with-recorded-breaks-numeric-recommended`, `BUG-1046-bind-route-skips-session-on-empty-run-param`, `BUG-1047-symlink-oracle-and-same-ws-enter-symlink`, `BUG-1048-cases-hides-corrupt-decision-and-verdicts`
- why_this_many: All 15 cards share the cockpit HTTP/projection/client truth surface (Change 5 of 5).
- not_split_because: Routes, projection enrichment, process/studio/cases read models, and client store/settings/format form one cohesive read-write seam.
- landing_order: Change 5 of 5 (follows `round6-gates-protocol-and-cli-truth`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/client/contract/`
- seam: ui
- bounded question: Do all cockpit routes, projection read models, and client caches enforce protected-root/symlink boundaries, redact host paths, and represent terminal/corrupt/concurrent states truthfully?
- adjacent contracts: `cockpit/projection`, `cockpit/ui`, `artifacts/decision-brief`
- evidence seam: Vitest spec/e2e + `test:client:whole` + `backlog:prove-red` + `typecheck` + `lint`
- not in scope: `vendor/dsh/`, `src/lib/gates/` (done in Change 4)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round6-cockpit-and-client-truth/`
- discovery entry: `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`
- earliest capture layer: `.spec.ts` / `.e2e.ts` / `dsh-whole-client-*.vitest.ts`
