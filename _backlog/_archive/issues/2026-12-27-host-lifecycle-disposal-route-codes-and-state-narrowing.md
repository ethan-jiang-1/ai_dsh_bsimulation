---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:aa38d15a-2877-4278-8c96-1247e79a9c03
review_note: AC1: index.ts:417-437 connectionChild.effect + tests/contracts/dsh-plugin-lifecycle.spec.ts (401 on dispose, staleCalls===1, recovers on re-provide); AC2: lib/value.ts codedError + case-create/workspace/pack-accept/new-case/routes.ts lookup maps + tests/lib/cockpit/routes-adversarial.spec.ts; AC3: projection-enrichment.ts corrupt JSONL reporting + 10 host/workspace + 3 bsim command catches + document-debt.baseline.json emptyCatch 59->45 + tests/checks/gates/document-only.test.ts; AC4: lib/state.ts additive guards used in publish.ts & projection-enrichment.ts + tests/lib/run/state-narrowing.spec.ts + tests/contracts/module-surface.spec.ts + tests/lib/README.md; verify --strict-warnings 32/32 PASS, test:spec 194/194 PASS, test:e2e PASS, test:checks 123/125 (remaining 2 timed out at 60s under load, re-verified PASS cleanly) (608eea54).
---

# Issue: host-lifecycle-disposal-route-codes-and-state-narrowing

## 问题与期望结果

审计发现三项运行时生命周期、错误契约与状态类型收敛缺口：
1. `packages/bizsim-pack/src/index.ts:409-428` 中 `child.inject(['connection', 'connection.authentication'], ...)` 直接覆盖外层 `admitConnection` 闭包变量而未用 `connectionChild.effect` 清理；当 `connection` 服务释放或重载时，闭包仍保留陈旧引用。
2. `packages/bizsim-pack/src/cockpit/routes.ts` 的 `newCaseRoute`、`runSettingsRoute`、`intakeImportRoute`、`acceptPackRoute` 仍通过正则表达式匹配 `rawMessage` 英文文本来分类错误，耦合了内部错误文案，且 `case-create.ts`、`workspace.ts`、`pack-accept.ts`、`new-case.ts` 未统一附加稳定 `.code` 属性；同时 `projection-enrichment.ts:221`、`host/workspace.ts` 与 `scripts/bsim/commands/{doctor,migrate,start}.ts` 存在可收敛的静默 `emptyCatch` 块，`document-debt.baseline.json` 的 `emptyCatch` 仍停留在 `59`。
3. `packages/bizsim-pack/src/lib/state.ts` 仅暴露宽泛的 `RunState`，`publish.ts` 与 `brief-readiness.ts` 等下游消费点缺乏可复用的窄化类型与类型守卫（`PostBasisRunState`、`ClosedRunState`、`BlockedRunState`）。

期望：
- `connection` 释放时 `admitConnection` 清空，写路由 fail-closed 返回 `401` 且不调用陈旧闭包，重挂后恢复放行。
- 领域错误统一附带稳定 `.code`（保持既有 `.message` 与 HTTP 响应契约不变），`routes.ts` 改为基于 `errorCodeOf` 的 `switch`/映射表分发。
- 修复 `projection-enrichment.ts:221` 并消除 `host/workspace.ts` 与 `scripts/bsim/commands/{doctor,migrate,start}.ts` 中至少 10 处静默 `emptyCatch`，并将 `document-debt.baseline.json` 的 `errorSwallowCeilings.emptyCatch` 单向下调至新实测值。
- 在 `lib/state.ts` 增量导出 `PostBasisPhase`、`PostBasisRunState`、`ClosedRunState`、`BlockedRunState` 及对应类型守卫，在 `publish.ts` 与 `brief-readiness.ts` 落地消费并附单元测试。

## 当前情况

- `admitConnection` 无 `effect` 清理。
- `routes.ts` 有 4 处 `rawMessage` 正则级联分发。
- `document-debt.baseline.json` 中 `emptyCatch` 上限为 `59`。
- `lib/state.ts` 未提供窄化类型与守卫。

## 未决问题

无。

## 下一步

通过 `--no-spec` 变更 `host-lifecycle-disposal-route-codes-and-state-narrowing` 一次落地，经独立评审后归档。

## 方案与取舍

- 已核查 `openspec/rejected/` 与 `docs/architecture/cockpit.md:225-244`：读路由保持 `auth: 'anonymous'` 不变。
- 错误 `.message` 文案保持原样，避免破坏既有 CLI e2e stderr 断言；`/bizsim/run-settings` 与 `/bizsim/intake/import` 对外继续返回 `code: 'invalid-workspace'`，`/bizsim/case/accept-pack` 继续返回 `code: 'accept-pack-refused'`。
- `state.ts` 窄化类型采用增量导出，保持 `RunState` 既有兼容性不变。

## OpenSpec 落点

- capability: none: host lifecycle disposal, internal structured error codes, observable catch handling, and additive TypeScript state narrowing (`seam: protocol`)
- 入口: `packages/bizsim-pack/src/index.ts` / `packages/bizsim-pack/src/cockpit/routes.ts` / `packages/bizsim-pack/src/lib/state.ts` / `checks/quality/document-debt.baseline.json`
- 看到: `connection` 释放后写路由 fail-closed (`401`) 并在重挂后恢复；`routes.ts` 按 `.code` 确定性映射错误；corrupt `logs/present.jsonl` 计入 `projection.errors` 且 `emptyCatch` 上限单向下调；`publish.ts`/`brief-readiness.ts` 使用窄化类型守卫。
- 反例: `connection` 释放后写路由仍放行或调用旧闭包；修改错误文案导致路由映射失配；`emptyCatch` 上限未下调或计数越界。
- 证据面: `tests/contracts/dsh-plugin-lifecycle.spec.ts`、`tests/lib/cockpit/routes-adversarial.spec.ts`、`tests/lib/run/state-narrowing.spec.ts`、`tests/checks/gates/document-only.test.ts`、`pnpm verify --strict-warnings`
- 明确不做: 不修改 `vendor/dsh`、不改变读路由 `auth: 'anonymous'` 策略、不调整覆盖率基线（留待紧随其后的 Wave 3b）。

## 验收标准

- AC1: `connectionChild.effect` 在 `connection` 释放时清理 `admitConnection`，且 `tests/contracts/dsh-plugin-lifecycle.spec.ts` 证明释放后 fail-closed (`401`)、重挂后恢复。
- AC2: `case-create.ts`、`workspace.ts`、`pack-accept.ts`、`new-case.ts` 与 `workspaceOfRequest` 统一抛出带稳定 `.code` 的错误且保留既有 `.message`；`routes.ts` 四个路由消除 `rawMessage` 正则级联并有 `routes-adversarial.spec.ts` 测试覆盖。
- AC3: `projection-enrichment.ts:221` 记录损坏的 JSONL 行，且 `host/workspace.ts` 与 `scripts/bsim/commands/{doctor,migrate,start}.ts` 消除至少 10 处静默 `emptyCatch`，`document-debt.baseline.json` `emptyCatch` 单向下调至新实测值（`<= 49`）。
- AC4: `lib/state.ts` 增量导出 `PostBasisPhase`、`PostBasisRunState`、`ClosedRunState`、`BlockedRunState` 与对应守卫，在 `publish.ts` 和 `projection-enrichment.ts` 中使用（`brief-readiness.ts` 不读取 `phase`/`basis_digest`）并有 `tests/lib/run/state-narrowing.spec.ts` 单元测试覆盖。

## Change map

- change_count: 1
- changes: `host-lifecycle-disposal-route-codes-and-state-narrowing`
- why_this_many: Single `seam: protocol` change bundling host lifecycle cleanup, structured error codes, catch observability ratchet, and additive state narrowing before Wave 3b coverage closure.
- not_split_because: All edits live inside `packages/bizsim-pack/src/` and `scripts/bsim/` and directly determine the post-Wave-3 coverage targets for Wave 3b.
- landing_order: 3

## 落地关联

- change: `host-lifecycle-disposal-route-codes-and-state-narrowing` (archived 2026-12-27)
