# Proposal: pack-compat-and-lifecycle-write-safety

## Why

Historical cases face four lifecycle write-safety defects after Wave 1 restored versioned digests and read-only gate boundaries:
1. `compareAgentPack` returns `'unpinned'` unconditionally when `agent_pack` is absent (`v7..v9` / unversioned), ignoring a recorded `pack_accept`, so `bsim accept-pack` loops indefinitely; `describeAgentPack` prints `unknown@unknown` for missing fields.
2. `acceptPackForRun` (and `POST /bizsim/case/accept-pack`) allows accepting a pack on terminal (`closed`/`superseded`) cases and omits `pack_accept.name`.
3. `bsim status` unconditionally acquires `.bsim.lock` and rewrites `CURRENT.md` (violating zero-write safety on terminal, drifted, unpinned, or out-of-range cases) and emits `v14` manual-drift noise on `<14` runs.
4. `bsim migrate-case` overwrites `<14` source manuals and `reference/*` with current `v14` copies, and `bsim rerun` copies `assessment/DECISION.template.json` into `<9` runs.

## 可观察断言

- 入口: `bsim accept-pack`, `POST /bizsim/case/accept-pack`, `bsim status`, `bsim migrate-case`, `bsim rerun`
- 看到: 无 `agent_pack` 老案执行一次 `accept-pack` 后被识别为 `'accepted'`（写入 `name`，二次执行退出 2 `already accepted`）；终态案拒绝 `accept-pack`（路由返回 HTTP 400）；`bsim status` 在终态/超窗/未钉住/漂移案零写入且仅在活跃 `v14` 案检查手册漂移；`migrate-case` 仅对 `v14` 源案刷新手册；`rerun` 不将 `v9+` 模板注入 `<9` 案
- 反例: 若在 `pack-id.ts` 移回 `if (!recorded) return { status: 'unpinned' }` 抢在 `acceptedMatches` 之前、或在 `lifecycle.ts` 移除 `canRefreshCompass` 守卫，`pack-id.spec.ts` 与 `compat.e2e.ts` 立即变红

## What Changes

- Support `pack_accept` matching for unpinned historical cases (`agent_pack` absent), format missing `name`/`version` cleanly, record `pack_accept.name`, and refuse `accept-pack` on `closed` / `superseded` cases (mapping `terminal-case` to HTTP 400 in cockpit routes).
- Gate `bsim status` compass locking/rewriting strictly to supported, non-terminal, pack-matched/accepted runs; gate `describeManualDrift` to active `v14` runs.
- Gate `bsim migrate-case` manual and `reference/*` overwriting to `v14` sources while still refreshing `bin/bsim*` resolvers and `RUN.md`/`RUN_RECORD.md`/`CURRENT.md`.
- Skip copying `assessment/DECISION.template.json` during `bsim rerun` on `<9` runs while preserving `/v4\+/` refusal.
- 明确不做：不改变 `bsim import` 对被篡改 `bin/bsim` 保留 `0o644` 无执行位的安全不变量、不改 `writeBrief`/`syncBriefFacts`（Change 2/2）、不建 Schema 注册表（Wave 3）、不改 UI 组件（Wave 4）、不上调 `SUPPORTED_SCHEMA_MIN`（最终 `T-028`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/lifecycle`: enforce unpinned `pack_accept` recognition, terminal `accept-pack` refusal, `v14`-only manual refresh on `migrate-case`, and `<9` template skip on `rerun`.
- `run/protocol`: restrict `bsim status` `CURRENT.md` locking/rewriting to supported, non-terminal, matched/accepted cases and `v14`-only manual drift warnings.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.ts` (type-only), `packages/bizsim-pack/src/lib/pack-id.ts`, `packages/bizsim-pack/src/lib/pack-accept.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- Compatibility: backward-compatible; existing `bsim status` behavior on healthy active runs preserved.
- Acceptance: `pack-id.spec.ts`, `compat.e2e.ts`, `routes-adversarial.spec.ts`, `failure-rerun.e2e.ts`, and `verify:closeout`.

## Decomposition

- source_issue: `2026-12-28-lifecycle-write-safety-and-compat-guards`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: separates pack-compat and lifecycle CLI write guards (`run/lifecycle` + `run/protocol`) from brief write-entry guards (`artifacts/decision-brief`)
- not_split_because: all edits share one lifecycle write-safety contract and `compat.e2e.ts` test harness
- landing_order: 1. `pack-compat-and-lifecycle-write-safety` -> 2. `brief-write-terminal-and-schema-guards`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/pack-id.ts` + `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`
- seam: protocol
- bounded question: Which lifecycle verbs may mutate a historical, drifted, unpinned, out-of-range, or terminal case?
- adjacent contracts: `run/protocol`, `run/lifecycle`, `cockpit/routes` (`POST /bizsim/case/accept-pack`)
- evidence seam: `tests/lib/case/pack-id.spec.ts`, `tests/lib/case/compat.e2e.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/run/failure-rerun.e2e.ts`
- not in scope: `writeBrief`, `syncBriefFacts`, `bsim import` executable bit policy, `SUPPORTED_SCHEMA_MIN`
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-28
- decision: approved
- conditions: preserve `bsim import` `0o644` invariant on untrusted shims and zero in-place writes to `runtime/default-bsim-workspace/runs/`
- rejected_impact: R-028

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/pack-id.ts` and `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`
- discovery entry: `bsim status` / `bsim accept-pack` / `bsim migrate-case` / `bsim rerun`
- earliest capture layer: unit/e2e contract tests (`pack-id.spec.ts`, `compat.e2e.ts`, `routes-adversarial.spec.ts`)
