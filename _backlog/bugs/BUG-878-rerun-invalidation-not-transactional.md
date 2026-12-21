---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-878: bsim rerun commits state and history before the invalidation write; a marker write failure leaves the run advanced and unretryable

## 症状

reviewed 阶段把 logs/present.invalidated.json 预先建成目录，然后 `bsim rerun`：命令 exit 2 报 `G19: cannot write logs/present.invalidated.json: it is a directory, not a regular file`，但状态已经推进：

```text
before {phase:reviewed, iteration:0, revision:0}
after  {phase:basis,    iteration:1, revision:1}
history/iter-0 exists, deliverables moved, old receipts removed
retry -> rerun is allowed at simulated|reviewed|validated (current: basis)
```

违反 run/lifecycle「rerun SHALL … commit state and compass as one transaction … commit failures SHALL roll back all partial moves, leaving iteration directories intact and retryable」。

## 根因

commands/rerun.ts 顺序为 rotate → `mutateStateWithAudit`（state+CURRENT+appends）→ `invalidatePresentEvidence`，后者在事务外先删 logs/present.jsonl 再 `writeAtomic logs/present.invalidated.json`。marker 路径为目录（或其他写失败）时命令 exit 2 但前面的 commit 已落盘，重试又被 phase 规则拒绝。需要把 evidence invalidation 纳入同一事务或先验 marker 可写。

## 复现

`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-rerun-invalidation-partial.ts`

## 本该红的检查

`failure-rerun.e2e` 只注入 pre-commit 冲突/commit 失败；没有在 Round 1 新增的 post-commit invalidation 写入上注入失败，也没有「state 与 evidence 失效是一笔提交」的不变量。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-rerun-transaction.spec.ts :: `a failed invalidation write rolls back the rerun`
- 必须保持：成功 rerun 的 history/迭代与失效标记。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- `packages/bizsim-pack/src/lib/present-receipt.ts`（`invalidatePresentEvidence`）
- `packages/bizsim-pack/src/lib/write.ts`（transaction）
- 契约：`openspec/specs/run/lifecycle/spec.md`
