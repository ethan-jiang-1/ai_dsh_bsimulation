---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-879: review_route switch to candidates after an H2 recorded at reviewed leaves that H2 in force and decision_review closes without a validated H2

## 症状

decision_review 走 `reviewed → review_route finalize → candidate_disposition adopt（candidate=none） → candidate_selection select C1 → review_route candidates → advance candidates → PEV-C → advance validated → FINAL+brief → advance closed`，全部 exit 0。最终：

```text
latest H2 row = DEC-004 phase=reviewed option=adopt candidate=none
validated-phase H2 exists = false
advance closed = 0   final phase=closed/closed_unpublished
```

checkBrief/checkFinal 均绿：用一条在 reviewed 录下、早于 validation 且不指向候选的 H2 关闭了 decision_review。违反 run/protocol「Candidate decisions are finite and name a real candidate … H2 selection SHALL … name an existing candidate in the case's comparison set」与代码自己的 dispositionPhaseRejection 注释（reviewed 的 H2 会让 gates 把未验证候选当已决定）。

## 根因

candidate_disposition 的 reviewed-vs-validated 限制只在**写入时**（`dispositionPhaseRejection`）检查；H2 之后仍可再次追加 `review_route candidates`，没有「有 H2 后禁止改路由」的守卫。`checkFinal` / `hasDecisionTypeAt` 又只取 `latestDecision(candidate_disposition, ['reviewed','validated'])`，不核对当前 route、不核对 H2 是否晚于当前 comparison set。

## 复现

`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-route-switch-h2.ts`

## 本该红的检查

`h2-no-candidate.e2e` 只覆盖没有 H2 的 route switch；comparison-round 只覆盖 validated 的 H2。没有「H2 之后切路由」的序列，也没有「latest disposition 必须属于当前 route / 晚于当前 comparison set」的重新推导断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/state-sequence-invariants.spec.ts` :: `a reviewed H2 does not validate a later candidate comparison set`
- 必须保持：正常 reviewed→finalize 或 candidates→validated→H2 的路径。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/decisions.ts`（`dispositionPhaseRejection` / `latestDecision`）
- `packages/bizsim-pack/src/lib/gates/final.ts` / `brief.ts`
- `packages/bizsim-pack/src/lib/ledger.ts`（appendDecision）
- 契约：`openspec/specs/run/protocol/spec.md`
