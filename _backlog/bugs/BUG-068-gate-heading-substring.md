---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-gate-section-fence
---

# BUG-068: gate 的 section 检查用 substring，代码块标题也能通过

## 症状

三个 gate 把“section 存在”实现成对全文的子串查找；把标题放进代码块就能通过：

```text
structure: CURRENT.md 实际 `- phase: intake`，代码块里写 `- phase: framed`
           -> runGate(run,'structure') ok:true
assessment: `## Core conclusion` 只在 fenced code block 里
           -> checkAssessment ok:true
basis: `## Readiness Summary` 只在 fenced code block 里
           -> checkBasis ok:true
```

`CURRENT.md` 实际是 stale（phase 不匹配），但 structure 仍 PASS。

## 根因

- `packages/bizsim-pack/src/lib/gates/structure.mjs` 用
  `has(read(current), '- phase: ' + state.phase)`；
- `gates/assessment.mjs` 用 `has(text, '## Core conclusion')` 与
  `has(text, '## Human decisions needed')`；
- `gates/basis.mjs` 用 `has(text, '## Readiness Summary')`。

`has()` 是大小写不敏感的全文包含，不区分 fenced code block、引用或普通 prose；
没有复用 `sectionBody`，也没有 fence-aware 的 section 解析。

## 复现

```sh
# 1) 建 quick_review，confirmFrame，advance framed；
#    把 CURRENT.md 的 - phase 改成 intake，并在代码块写 - phase: framed；
#    runGate(run,'structure') => ok:true
# 2) 复制 case-setv；把 ## Core conclusion / ## Readiness Summary
#    各放进 fenced code block；checkAssessment/checkBasis => ok:true
```


## 本该红的检查

各 gate 只测“真实 section 缺失”，没有“标题只在代码块/prose 里”的负例；
`sectionBody` 已有 fence-unaware 行为，但 gate 没用/没测 fence。

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` ::
  `a heading inside a fenced block does not satisfy the gate`（structure/assessment/basis 各一条）。
- 提供/复用一个 fence-aware 的 section 检测（跳过 ``` / ~~~ 块内的 `##`），
  gate 用 section 而非 `has`；CURRENT 的 phase 必须是真实行。
- 保持真实 section 的通过。

## 修复关联

- 期望 `fix: direct`（共享 markdown section 检测 + 三个 gate）。
- oracle：`run-protocol` 的 `CURRENT.md` 派生要求；
  `openspec/specs/assessment/spec.md` 的 Core conclusion；
  `openspec/specs/simulation-basis/spec.md` 的
  Readiness Summary。
