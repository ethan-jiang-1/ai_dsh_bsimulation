---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-panel-negation
---

# BUG-970: `panel.ts` unanimous `oppose` and `conditional` accept directly contradictory consensus prose

## 症状

三席一致 `oppose` 时，`Consensus` 写出 `"All seats oppose the plan, though everyone supports it."` 或 `"All seats oppose; all three seats approve the plan."` 仍通过 `checkPanel`；三席一致 `conditional` 时，`Consensus` 写出 `"All seats are conditional; wait actually they reject the plan."` 仍通过 `checkPanel`。

## 根因

`packages/bizsim-pack/src/lib/gates/panel.ts` 中 `UNANIMOUS_AGREEMENT.oppose.contradict` 仅匹配 `/(?<!...)\b(?:support|strong_support)\b/i`：
- 词边界 `\b` 漏掉了屈折形式 `supports`；
- 完全未检查 `approve`/`approves`/`approved`/`endorse`/`endorses`/`endorsed` 等正向词汇（与 `support` 规则的 `match` 集合不对称）。
- `UNANIMOUS_AGREEMENT.conditional.contradict` 同样漏掉了 `reject`/`veto`。

Boundary：`"All seats oppose the plan; no seat supports it."`、`"三席反对，无人支持。"`、`"All seats are conditional."` 等正当表达必须继续通过。

## 复现

创建三席全为 `oppose` 或 `conditional` 的 `stress_test` case，`PANEL.md` 写入对应 `Consensus` 与 `Dissent: none.`，执行 `runGate(runDir, 'panel')`：

- All `oppose`：
  - `"All seats oppose the plan, though everyone supports it."` → 观察：`PASS`（预期：`FAIL`）
  - `"All seats oppose; all three seats approve the plan."` → 观察：`PASS`（预期：`FAIL`）
  - `"All seats oppose the plan and strongly endorse proceeding."` → 观察：`PASS`（预期：`FAIL`）
  - `"All seats do not recommend the plan and strongly endorse proceeding."` → 观察：`PASS`（预期：`FAIL`）
- All `conditional`：
  - `"All seats are conditional; wait actually they reject the plan."` → 观察：`PASS`（预期：`FAIL`）

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.ts` 未覆盖 `oppose` 配 `supports`/`approve`/`endorse` 以及 `conditional` 配 `reject` 的反例矩阵。

## 修复编组

- 编组: cluster
- 共同契约: `panel.ts` 的 `UNANIMOUS_AGREEMENT` 必须基于统一的中英文肯定/否定与冲突语义判定，禁止仅靠零散 ASCII 短语黑名单判断一致决议是否与席位 verdict 冲突。
- 同组: `BUG-969`, `BUG-970`

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate rejects contradictory oppose and conditional consensus prose`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.ts` (`UNANIMOUS_AGREEMENT`, `matchesUnanimousVerdict`)
- `tests/lib/gates/artifact-gates.spec.ts`
