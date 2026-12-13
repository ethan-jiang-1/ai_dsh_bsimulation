# Proposal: 2026-12-13-repo-quality-dup-nvmrc-hygiene

## Why

12 维诊断体检发现 5 项可直接闭环修复的工程与治理缺口：`CHARTER.md` §15 声明的 `pnpm dup` 未接入 `checks/gates/` 或 CI 且在 `HEAD` 红灯（5 处重复块）；根目录缺少 `.nvmrc` 导致默认 Node 22 壳在 `pnpm lint`/`bootstrap` 阻断；`verify.ts`/`typecheck.ts` 缺少零写盘 `--no-write` 模式；`presets/lead/preset.patch.yml` 仅余 77 B 字节裕量；`docs/engineering/testing.md` 对 Rung 5 已存在 `lead-bsim-init`（authored）的描述不完整。

## 可观察断言

- 入口: `pnpm dup`、`pnpm verify -- --strict-warnings`、`nvm use`、`pnpm verify -- --no-write`
- 看到: `pnpm dup` 返回 0 clones，`verify` 含 `PASS dup` 并运行全部 32 个门禁，`nvm use` 自动切换到 `24.23.0`，`--no-write` 零写盘完成校验，`lead.patchBytes` 留出安全裕量
- 反例: 在任意 `packages/bizsim-pack/src/` 恢复 6 行 / 60 token 重复块时，`checkDup` 与 `pnpm verify` 必须变红

## What Changes

- 消除 `checks/gates/openspec.ts`、`checks/gates/static-shapes.ts`、`tools/build/pack.ts`、`packages/bizsim-pack/src/client/decision/brief-not-ready.tsx` 中的 5 处 `jscpd` 克隆，并注册 `checks/gates/dup.ts` 到 `GATE_LIST` 与 `checks/quality/gate-red-proofs.json`
- 新增根 `.nvmrc`（`24.23.0`）并经用户授权登记于 `docs/engineering/repo-hygiene.md#root-layout-registry`（`human:2026-12-13`），同步置顶于 `AGENTS.md`
- 为 `checks/verify/verify.ts`、`checks/verify/typecheck.ts`、`checks/gates/static-shapes.ts`、`checks/gates/index.ts` 增加 `--no-write` 只读模式
- 精简 `packages/bizsim-pack/presets/lead/preset.patch.yml` 冗余散文保留全部规则与正则，并重录 `snapshots/surface/assembled.json`；修正 `docs/engineering/testing.md` Rung 5 描述；清理 `runtime/` 未登记孤儿
- 明确不做：不修改只读 `vendor/dsh/`，不伪造 L4 人工走查（`T-023`）或 live-recorded 模型回合（`T-027`）

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `.nvmrc`, `AGENTS.md`, `checks/README.md`, `checks/gates/dup.ts`, `checks/gates/index.ts`, `checks/gates/openspec.ts`, `checks/gates/static-shapes.ts`, `checks/quality/gate-red-proofs.json`, `checks/verify/typecheck.ts`, `checks/verify/verify.ts`, `docs/engineering/repo-hygiene.md`, `docs/engineering/testing.md`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/checks/gates/lint-and-dup.test.ts`, `tests/checks/gates/static-shapes.test.ts`, `tools/build/pack.ts`
- Compatibility: 完全向后兼容；对现有产品契约零变更
- Acceptance: `pnpm dup`、`pnpm lint`、`pnpm typecheck`、`pnpm verify -- --strict-warnings`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm test:mutants`、`pnpm openspec:check` 全绿

## Decomposition

- source_issue: `2026-12-13-repo-quality-dup-nvmrc-hygiene`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 单一仓库质量收口变更，涵盖门禁对齐、消重、冷启动与提示词裕量，符合单一可独立审查验证的维护变更边界。
- not_split_because: 各改项共享同一验收基线与单次归档审查闭环，拆分不会增加独立交付价值。
- landing_order: 1/1

## Change Focus

- primary owner: `checks/gates/` & `packages/bizsim-pack/`
- seam: gate
- bounded question: 如何让仓库声明的结构守卫（`dup`）、冷启动环境（`.nvmrc`）、只读内环（`--no-write`）与提示词/快照基线全部真实可执行且全绿？
- adjacent contracts: `cockpit/ui`, `agent/orchestration`, `CHARTER.md` §15–§16
- evidence seam: `checks/gates/dup.ts` + `tests/checks/gates/lint-and-dup.test.ts` + `tests/contracts/presets.spec.ts` + `tests/contracts/dsh-whole-client*.vitest.ts` + `probes/e2e/dom-replay.ts`
- not in scope: `vendor/dsh` 升 pin、L4 人类走查（`T-023`）、live-recorded 模型转录（`T-027`）
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface (root `.nvmrc` entry was explicitly authorized by user prompt 2026-12-13)

## Routing

- class: contract
- single home: `checks/gates/dup.ts` + `docs/engineering/repo-hygiene.md`
- discovery entry: `pnpm verify -- --strict-warnings` / `pnpm dup`
- earliest capture layer: `tests/checks/gates/lint-and-dup.test.ts` & `tests/contracts/presets.spec.ts`
