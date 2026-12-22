---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-state-owner-parity
---

# BUG-1010: navigation.ts phaseSkill() and reviewedGate() ignore facts.routeExhausted

## 症状

当 `decision_review` 案件的候选比较集重试次数耗尽（`facts.routeExhausted === true`）时，同一份派生的 `CURRENT.md` 内部出现自相矛盾的指引：
- `nextAction()` 明确提示：`The candidate route is terminal-blocked (retry cap exhausted): record no H2 or FINAL; hand off to human review or start a new case.`
- 但 `phaseSkill()` 仍返回 `'candidate'`，且 `reviewedGate()`（及 `packages/bizsim-pack/src/lib/gates/structure.ts` 中的 `reviewedGateText`）仍生成 `candidates: review`。

## 根因

Trigger → mechanism → symptom：
- `nextAction`（`packages/bizsim-pack/src/lib/navigation.ts`）在函数顶部优先判断 `if (facts.routeExhausted)` 并返回终态阻塞提示。
- 同文件的 `phaseSkill` 和 `reviewedGate` 未检查 `facts.routeExhausted`，继续按 `reviewRoute === 'candidates'` 分支返回入口 skill 和 advance gate。
- `packages/bizsim-pack/src/lib/gates/structure.ts` 中的 `reviewedGateText` 也镜像了同一缺失。

Owner：`packages/bizsim-pack/src/lib/navigation.ts`（`phaseSkill`、`reviewedGate`、`nextAction`）与 `packages/bizsim-pack/src/lib/gates/structure.ts`（`reviewedGateText`）。

Boundary：
- `facts.routeExhausted` 为 `false` 或未设置时，`reviewed` + `candidates` 的 skill/gate 输出保持不变。
- `structure` gate 的 `CURRENT.md` `- Gate:` 校验必须与 `navigation.ts` 同步更新，避免制造新的 owner-pair 漂移。

## 复现

在隔离临时目录用真实 `initRun` 创建 `decision_review` 案件，将内存态设为 `phase: 'reviewed', status: 'human_review_needed'`，传入 `facts = { reviewRoute: 'candidates', routeExhausted: true }` 调用 `phaseSkill(st, facts)` 与 `nextAction(st, facts)`（`laneC-repro.ts` C-14）。

观察输出：

```text
C-14 OBSERVED: {
  phaseSkill: 'candidate',
  nextAction: 'The candidate route is terminal-blocked (retry cap exhausted): record no H2 or FINAL; hand off to human review or start a new case.'
}
```

预期输出：`phaseSkill` 返回 `null`，`reviewedGate` 返回 `{ target: null, gates: [] }`，与 `nextAction` 的 terminal-blocked 语义一致。

## 本该红的检查

**缺失检查面：断言（compass 内一致性）**。重试耗尽测试仅断言了 `nextAction` 文案与决策拒绝，未同时断言同一 `facts` 下 `phaseSkill` 为 `null` 且 `Gate:` 为 `none`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/reachability.spec.ts` :: `phaseSkill and reviewedGate return terminal none when routeExhausted is true`
- boundary：未耗尽重试时 `reviewed` + `candidates` 仍返回 `candidate` 与 `candidates: review`。

## 红绿证据

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/src/lib/navigation.ts`（`phaseSkill`、`reviewedGate`、`nextAction`）
- `packages/bizsim-pack/src/lib/gates/structure.ts`（`reviewedGateText`）
