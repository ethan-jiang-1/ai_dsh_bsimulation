# Proposal: agent-surface-truth-and-leak-guard

## Why

历史逃逸缺陷考古确认：本仓模型可见提示词/手册与运行态硬围栏脱节已累计造成 **22+ 起真实逃逸**（`doc-command-truth` 12、`preset-instruction-truth` 8、`BUG-1061`、`BUG-1211`）。红蓝对抗与源码逐行核查确认 `HEAD` 仍存在 6 处运行态活体矛盾（含 3 处 `egress.ts` 围栏报错诱导代理执行被禁的 `bsim research approve`）、6 处发版包仓内符号外泄（绕过既有 `REPO_LEAK_RE`），以及 `checks/gates/surface-source.ts`（`6800`）与 `tests/contracts/presets.spec.ts` / `checks/release/profile-smoke.ts`（`6200`）的双轨预算分裂。

## 可观察断言

- 入口: `packages/bizsim-pack/presets/lead/preset.patch.yml`、`packages/bizsim-pack/presets/lead/skills/`、`packages/bizsim-pack/scaffold/`、`ctx.tools.guard()` 拒绝提示、`pnpm verify`（`surface-source` 门禁）
- 看到: 6 处活体矛盾与 6 处仓内符号外泄清零；`OWNERS.md` 与 `egress.ts` 围栏一致且围栏绝不推荐被禁命令；`COMMUNICATION-ZH.md` / `COMMUNICATION-EN.md` 示范模板不含内部词；`surface-source.ts`、`presets.spec.ts`、`profile-smoke.ts` 共用单一预算常量源（6200/16500/2200）；`snapshots/surface/assembled.json`、`snapshots/session/lead-short/` 与 `snapshots/session/lead-bsim-init/workspace.expected/` 无 key 同步全绿。
- 反例: 若 `OWNERS.md` 宣称 Lead 可直写受保护文件、围栏报错推荐被禁子命令（如 `bsim research approve`）、发版包出现 `R-033`/`D89`/`T-006`/`check.mjs`/`./bin/bsim init`/`comparisonSet(`、或用户示范块印出 `H2`，`carrier-consistency.spec.ts` 必须变红；`lead/preset.patch.yml` 超 `6200 B` 时 `surface-source` 必须变红。

## What Changes

- 清零 6 处运行态活体矛盾：`OWNERS.md`、`egress.ts`（L219, L1410, L1431）+ `OPERATIONS-HITL.md`、`lead/preset.patch.yml` L21、`multi-period-cashflow/SKILL.md` L8、`scaffold/AGENTS.md` L17–18、`COMMUNICATION-ZH.md` / `COMMUNICATION-EN.md`。
- 清零 6 处发版包仓内符号外泄：`simulate/SKILL.md`（`R-033`）、`OPERATIONS-STATE.md`（`D89/D90`, `T-006`）、`EVIDENCE.md`（`comparisonSet(runDir)`）、`OPERATIONS.md`（`the decision-brief spec`）、`PHASES.md`（`check.mjs`）、`typed-tools.ts`（L888, L898 `(R-014)`），并同步 `tests/checks/gates/surface-source.test.ts` 与 `tests/contracts/doc-contract.spec.ts`。
- 抽离 `tools/evidence/surface.ts` 的 `RESIDENT_SURFACE_BUDGETS` 单一常量源，同时驱动 `checks/gates/surface-source.ts`（`6800→6200` 并移除过时 `basis/SKILL.md: 4730` 豁免）、`tests/contracts/presets.spec.ts` 与 `checks/release/profile-smoke.ts`（`GATE_LIST` 保持 32）。
- 强化 `tests/contracts/carrier-consistency.spec.ts`（直接导入 `egress.ts` 的 `PROTECTED_WRITE_FILES` 与 `caseCliVerdict` 对账 `OWNERS.md` 与围栏报错、扩强封闭 `REPO_LEAK_RE` 至 `presets/` `.yml+.md` / `scaffold/` / `typed-tools.ts` 拒绝提示、校验 `COMMUNICATION*.md` `text` 示范块禁词与半角 `(Recommended)`）。
- 同步 `openspec/specs/agent/orchestration/spec.md`（补齐 `bizsim_enter_case` 与发版自洽契约）与 `openspec/specs/platform/host-runtime/spec.md`（拒绝提示自洽契约），并无 key 重刷 `assembled.json`、`lead-short` 与 `lead-bsim-init/workspace.expected/`。
- 明确不做：不改 `vendor/dsh/`；不新增第 33 道门禁；不在无带 key L3.5 `repeat >= 3` 消融前删减既有合法提示词护栏或重写千字技能（Track 3 另议，已锁入 `T-034`/`R-062`）；不升级 `gate-hints.ts` 字段结构。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: 更新 `Lead simulation inner-loop typed tools complement shell gates without crossing role isolation` 以纳入 `BIZSIM_CASE_ENTRY_TOOL_NAME`（`bizsim_enter_case`）、发版自洽/防外泄/模板禁词及单源预算要求。
- `platform/host-runtime`: 更新 `The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()` 以约束面向模型的拒绝提示不含仓内规则编号且不诱导执行被拒的 `bsim research approve`。

## Impact

- Owner files: `tools/evidence/surface.ts`, `checks/gates/surface-source.ts`, `checks/release/profile-smoke.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-HITL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-STATE.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md`, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-EN.md`, `snapshots/surface/assembled.json`, `snapshots/session/lead-short/`, `snapshots/session/lead-bsim-init/workspace.expected/`, `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/presets.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/checks/gates/surface-source.test.ts`
- Compatibility: 仅修正撒谎文案、报错提示与预算单源，不删减任何既有合法行为护栏；`lead.patchBytes <= 6200` 且 `totals.patchBytes <= 16500`；`vendor/dsh/` 只读未动；`GATE_LIST` 维持 32。
- Acceptance: `AC1..AC4` 全绿；`pnpm probe:eval -- --self-check`、`CI= pnpm verify:closeout`、mutants 与独立 `subagent:<id>` 审查全绿。

## Decomposition

- source_issue: `2026-12-27-agent-surface-truth-and-leak-guard`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 单一运行态模型可见面纠偏与防泄漏契约（跨越 `agent/orchestration` 与 `platform/host-runtime` 两个 capability，满足 `<= 2 capabilities` 上限），需与 `assembled.json` 及 keyless 快照原子同步。
- not_split_because: 围栏报错（`egress.ts`）、手册（`OWNERS.md` / `OPERATIONS-HITL.md`）、常驻预设（`lead/preset.patch.yml`）与契约对账测试必须同次落盘，拆分会导致中间态对账测试与快照失配。
- landing_order: agent-surface-truth-and-leak-guard

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- seam: skill
- bounded question: 如何消除发版运行态面与硬围栏之间的确定性活体矛盾、仓内符号外泄和预算双事实源，并用单源导入的契约测试机械防复发？
- adjacent contracts: `platform/host-runtime`（`egress.ts` / `typed-tools.ts` 拒绝理由）、`agent/orchestration`（常驻预算与无 key 快照基线）
- evidence seam: `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/presets.spec.ts`, `tests/checks/gates/surface-source.test.ts`, `tests/evidence/recorded-turn-replay.e2e.ts`, `tests/evidence/snapshot-scenarios.e2e.ts`, `pnpm probe:eval -- --self-check`
- not in scope: `vendor/dsh/` 改动、无 L3.5 消融删提示词护栏、`gate-hints.ts` 升级（Track 3）
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`, `openspec/policies/zero-approval-runtime.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/contracts/carrier-consistency.spec.ts`
- discovery entry: `packages/bizsim-pack/scaffold/AGENTS.md`
- earliest capture layer: `tests/contracts/carrier-consistency.spec.ts` + `checks/gates/surface-source.ts`
