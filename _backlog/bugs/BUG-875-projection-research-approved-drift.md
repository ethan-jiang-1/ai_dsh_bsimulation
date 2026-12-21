---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-875: projection.research.approved disagrees with researchApprovalOf after block, superseded, or revise

## 症状

同一 case 的 `buildProjection(runDir).research.approved` 与权威谓词 `researchApprovalOf` 不一致：

```text
superseded: projection=true, gate=false (the case is superseded; research approval is no longer effective)
blocked:    projection=true, gate=false (the case is blocked; research approval is no longer effective)
after research_approve revise: projection=false, predicate=true
```

dossier 于是显示「research approved」徽章，而 `webEgressDecision` 会拒绝同一 fetch；或反过来不显示仍有效的批准。违反 run/protocol「Public research runs only from an approved frozen batch with provenance」与 Round 1 的「一个 approval 真相源」。

## 根因

cockpit/projection-enrichment.ts 的 `collectResearchState` 用自己更弱的规则：`approved = plan.status === 'approved' && latestDecision(runDir,'research_approve')?.option === 'approve'`。Round 1 BUG-840 修了 `researchApprovalOf`（撤销、blocked/superseded、approved_by 匹配），但投影这一第二推导没改。应直接调用 `researchApprovalOf`。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E3 段）
另：`pnpm exec tsx runtime/round2-hunt/state-sequence/poc-projection-research-approved.ts`

## 本该红的检查

没有「`buildProjection().research.approved === researchApprovalOf(...).approved`」的 oracle；Round 1 测试只验证 researchApprovalOf 自身。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/round2-projection-truth.spec.ts :: `projection research approval equals researchApprovalOf after block, superseded, and revise`
- 必须保持：正常 approve 的投影。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectResearchState`）
- `packages/bizsim-pack/src/lib/research.ts`（`researchApprovalOf`）
- 契约：`openspec/specs/run/protocol/spec.md`
