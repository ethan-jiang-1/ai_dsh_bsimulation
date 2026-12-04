# Proposal: fix-cockpit-settings-whatif-and-surfaces

## Why

Seven defects across Cockpit settings persistence, What-If sensitivity calculations/UI, case ordering, effect parsing, process phase summaries, and brief/decision projection guards violated `cockpit/ui`, `cockpit/projection`, and settings state guarantees:
1. `/pace`, `SettingsEntry.choosePace`, and `writeRunSettings` overwrote persisted `evidence`/`output` settings with `'auto'` when an update arrived before GET hydration completed (`BUG-481`).
2. `what-if-calc` clipped coordinate rounding at `toFixed(12)` (`max < min` at `1e-13`) and emitted out-of-domain KPI sliders whose baseline exceeded `rule.max` or violated `rule.strictPositive` (`BUG-482`).
3. `groupCases` sorted `String(row.updatedAt)` so `'null'` / `'undefined'` ordered alphabetically ahead of `'2026-...'` ISO timestamps (`BUG-483`).
4. `parseEffect` returned `null` on Chinese currency suffixes (`+10万元/月`, `+50万人民币`, `+6个月`, `+100元/月`) and slash rate units (`+50k/mo`, `+200k EUR/yr`), dropping `SensitivityTornado` bars (`BUG-484`).
5. `cockpit/process` `summaryOf` checked `phase.state === 'pending'` and mapped `current`/`blocked`/`superseded` onto `Done` (`BUG-485`).
6. `WhatIfLab` retained `overrides` React state across `runPath` switches, leaking stale slider values and KPIs onto newly opened cases (`BUG-515`).
7. `Brief` and `DecisionView` dereferenced `p.readiness.state` without checking `!p.readiness`, throwing an uncaught `TypeError` when projection payloads omitted `readiness` (`BUG-516`).

## 可观察断言

- 入口: Cockpit settings (`/pace` + `SettingsEntry`), `DecisionView` (`WhatIfLab` + readiness fallback), `SensitivityTornado` (`parseEffect`), `Cases` switcher (`groupCases`), and `Process` panel (`summaryOf`).
- 看到: Unhydrated pace updates preserve stored `evidence`/`output`; `extractWhatIfDrivers` skips out-of-domain formulas and bounds `1e-13` inputs cleanly; `null`/`undefined` `updatedAt` rows sort below dated cases; Chinese currency and rate suffixes render tornado bars; blocked/current/superseded `candidates` and `validated` phases report pending instead of Done; switching `runPath` clears stale `WhatIfLab` overrides; omitting `readiness` falls back cleanly without crashing.
- 反例: Reverting any of the 7 hunks fails its named regression test in `tests/` (`pnpm backlog:prove-red` RED -> GREEN on all 7 cards).

## What Changes

- Merge `inputRecord` onto `recordedSettings` in `writeRunSettings` (`packages/bizsim-pack/src/lib/run-settings.mjs`) and send partial `{ pace }` updates from `/pace` (`enhancements.mjs`) and `SettingsEntry.choosePace` (`surfaces/settings.mjs`) prior to hydration.
- Raise `roundCoord` precision cap to `Math.min(20, ...)` and filter formulas failing `domainCheck` with `rule.max`/`rule.strictPositive` violations in `packages/bizsim-pack/src/client/what-if-calc.mjs` (`BUG-482`).
- Sort `(right.row && right.row.updatedAt) || ''` in `packages/bizsim-pack/src/client/cases.mjs` (`BUG-483`).
- Extend `parseEffect` suffix grammar in `packages/bizsim-pack/src/client/surfaces/charts.mjs` for CJK currency/time and `/unit` rate strings (`BUG-484`).
- Require `phase.state === 'done'` before emitting `candidatesDone`/`validatedDone` in `packages/bizsim-pack/src/cockpit/process.mjs` (`BUG-485`).
- Reset `overrides` on `props.runPath` changes and key `WhatIfLab` by `runPath || 'whatif'` in `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs` (`BUG-515`).
- Guard `!p.readiness || p.readiness.state === 'not_ready'` in `packages/bizsim-pack/src/client/surfaces/brief.mjs` and `decision-studio.mjs` (`BUG-516`), and rebuild `packages/bizsim-pack/client/client.js`.
- 明确不做：不改变 `SETTINGS_FIELDS` 枚举、`WHAT_IF_FORMULAS` 公式集、`groupCases` 分组规则或 projection API 响应结构。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: backward-compatible across full and partial `run-settings` writes, negative non-percentage `WhatIf` inputs, and legacy projections.
- Acceptance: `tests/lib/run/run-settings.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `pnpm test:client:whole`, `pnpm typecheck`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-481-pace-command-clobbers-evidence-and-output-before-hydration`
- change_count: 1
- this_change: none
- carried_issues: `BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min`, `BUG-483-group-cases-sorts-null-updatedat-above-valid-dates`, `BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes`, `BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked`, `BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches`, `BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness`
- why_this_many: All seven bugs belong to the cockpit settings, projection, and client surface cluster sharing one `client.js` rebuild and verification pass.
- not_split_because: Tightly scoped defensive guards and cockpit UI state fixes landing together in one verification and `prove-red` batch.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/client/**`
- seam: state
- bounded question: Do unhydrated settings updates, What-If driver bounds/overrides, case sorting, effect parsing, process phase summaries, and missing-readiness projections fail safely without losing persisted user choices or crashing client views?
- adjacent contracts: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/settings.mjs`
- evidence seam: `tests/lib/run/run-settings.spec.mjs`, `tests/contracts/cockpit-{settings-client,charts-whatif,client,studio}.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- not in scope: Lead/Validator `SKILL.md` prompts and `PEV-C` templates (`BUG-497`, `BUG-512`, `BUG-513`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/client/`
- discovery entry: Cockpit composer `/pace` + settings popover, Cases drawer, Process tab, DecisionView / WhatIfLab, SensitivityTornado
- earliest capture layer: `tests/lib/run/run-settings.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/contracts/cockpit-*.spec.mjs`
