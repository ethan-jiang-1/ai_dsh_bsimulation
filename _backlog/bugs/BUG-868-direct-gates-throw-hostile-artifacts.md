---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-868: direct gate functions still throw on wrong-kind artifacts after the hostile sweep (8 gates)

## 症状

commit 69a67d56 只给 assessment/authorize/frame/review/sources 加了 `gateData` 包装、给 brief/final 的 catch 加了 ArtifactReadError；直接调用以下 8 个 gate 仍抛异常（runGate 会兜住，但直接调用者不会）：

```text
checkRecord: RUN_RECORD.md 是目录          -> THREW EISDIR
checkBasis: frame/GOAL.md 是目录           -> THREW EISDIR
checkScenario: scenarios/SCENARIOS.md 是目录 -> THREW EISDIR
checkPanel: panel/RUBRIC.md 是逃逸 symlink -> THREW GrammarError G18
checkPev: pev/a/iter-1/PLAN.md 是目录      -> THREW EISDIR
checkTrace: human/FEEDBACK.md 是逃逸 symlink -> THREW GrammarError G18
checkStructure: CURRENT.md 是逃逸 symlink  -> THREW GrammarError G18
checkPlan: decision_review candidates/x/PLAN.md 是目录 -> THREW EISDIR
```

违反 gates spec：「A gate that reads a case artifact … SHALL NOT throw to the caller」（BUG-858 同族）。

## 根因

上述 gate 的 `files.read` / `requireFile` / `kind` / `list` 调用不在任何 catch 内；新的 direct-gate 测试只喂 assessment/DECISIONS.md 与 decisions/DECISIONS.md 两个目录形状，恰好都落在已包装的 6 个 gate 上。缺少「16 个 gate × 每个 artifact 的目录/symlink/不可读形状」的笛卡尔积。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F3 段）

## 本该红的检查

direct gate sweep 没有覆盖全部 gate 的实际 artifact 形状；没有「gate 永不抛」的穷举断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round2-gate-totality.spec.ts` :: `every direct gate returns data on wrong-kind artifacts`
- 必须保持：已包装 6 个 gate 的行为。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/record.ts`、`basis.ts`、`scenario.ts`、`panel.ts`、`pev.ts`、`trace.ts`、`structure.ts`、`plan.ts`
- 契约：`openspec/specs/run/gates/spec.md`
