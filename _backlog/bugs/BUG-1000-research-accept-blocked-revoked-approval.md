---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-state-owner-parity
---

# BUG-1000: bsim research accept mutates blocked/superseded cases and ignores revoked research_approve

## 症状

在 `phase: 'reviewed'`、`status: 'blocked'` 的案件上，即使之前的 `research_approve approve`（`DEC-001`）已被后续的 `research_approve reject`（`DEC-002`）撤回，调用 `bsim research accept <runDir> --source SRC-1 --reviewer DEC-001` 仍退出 0 并输出 `SRC-1 -> evidence_ready (DEC-001)`，同时修改 `basis/sources.json`、`basis/BASIS.md` 并向 `journal.md` 追加记录。

对照同文件内 `research plan`（拒绝 `blocked`/`superseded`/`closed`）和 `research record`（通过 `researchApprovalOf` 拒绝 `blocked`/`superseded` 及被 `reject` 撤回的审批），`research accept` 在状态和审批守卫上发生明显漂移。

## 根因

Trigger → mechanism → symptom：
- `research.subcommands.accept.run`（`packages/bizsim-pack/scripts/bsim/commands/research.ts`）只校验 `state.phase !== 'reviewed'` 与 `hasDecision(runDir, reviewer)`。
- 它既没有拒绝 `state.status === 'blocked' || state.status === 'superseded'`，也没有调用 `researchApprovalOf` 检查研究审批是否被后续 `reject` 撤回。
- 结果：已阻塞、已取代或审批已撤回的案件仍会被写入 `evidence_ready` 并追加 journal。

Owner：`packages/bizsim-pack/scripts/bsim/commands/research.ts`（`accept`）。

Boundary：
- 处于 `phase: 'reviewed'`、非 `blocked`/`superseded` 且 `research_approve` 有效（及 reviewer `DEC-*` 存在于账本）的正常 `research accept` 必须继续成功。
- `research accept` 的 `basis/sources.json`、`basis/BASIS.md`、`journal.md` 事务原子性保持不变。

## 复现

在隔离临时目录用真实 `initRun` 创建案件，写入含 `SRC-1`（`kind: 'url'`, `readiness: 'reference_only'`）的 `basis/BASIS.md` 与 `basis/sources.json`，依次 `appendDecision` 记录 `research_approve approve`（`DEC-001`）与 `research_approve reject`（`DEC-002`），修改 `state.json` 为 `phase: 'reviewed', status: 'blocked'`，然后调用：

```ts
research.subcommands.accept.run({
  positional: ['accept', runDir],
  flags: { source: 'SRC-1', reviewer: 'DEC-001' },
})
```

观察输出（`laneC-repro.ts` C-4）：

```text
C-4 OBSERVED (blocked + revoked research_approve): {
  out: 'SRC-1 -> evidence_ready (DEC-001)',
  readiness: 'evidence_ready',
  status: 'blocked'
}
```

预期输出：拒绝修改（报告案件处于 `blocked` 或研究审批已撤回），`basis/sources.json` 保持 `reference_only`。

## 本该红的检查

**缺失检查面：空间/状态序列断言**。`tests/lib/method/research.e2e.ts` 覆盖了正常 `accept` 和 `BASIS.md` 写失败回滚，未覆盖 `blocked`/`superseded` 与 `approve → reject → accept` 序列。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/method/research.e2e.ts` :: `research accept refuses blocked or superseded cases and revoked research_approve`
- boundary：正常 `reviewed` 案件在有效审批下 `research accept` 仍原子更新 `sources.json`、`BASIS.md` 与 `journal.md`。

## 红绿证据

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/research.ts`（`plan`、`record`、`accept`）
- `packages/bizsim-pack/src/lib/research.ts`（`researchApprovalOf`、`hasDecision`）
- `tests/lib/method/research.e2e.ts`
