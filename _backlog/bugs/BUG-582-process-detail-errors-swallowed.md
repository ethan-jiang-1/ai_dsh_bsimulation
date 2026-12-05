---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: cockpit-projection-truth
---

# BUG-582: Process 吞掉 detail=process 的 errors：FINAL 被 G18 拒绝仍显示『已关闭/完成』且无 FINAL 链接

## 症状

- **契约要求**：`openspec/specs/cockpit/projection/spec.md`（Process projection）要求 `detail=process` 的读取/拒绝错误可被界面如实提示；`openspec/specs/cockpit/ui/spec.md` 要求降级/异常必须可见，不得把交付失败当成完成。
- **实际观察**（真实 Chromium 打开 `case-symlink` 只读查看器 → `过程`）：
  1. 过程 rail 显示 `已关闭 / 完成 / 待关闭与交付`，无任何错误或降级提示，也没有 FINAL 链接。
  2. `detail=process` 投影实际返回 `errors: ["deliverables/FINAL.md: G18: .../deliverables is a symlink -> ...; refusing to write through it"]`；`pev.verdict = pass`。
  3. 同案的 `简报` 会显示 `部分文件读取失败，显示的是降级视图`，两个表面不一致。
  4. `surfaces/process.mjs` 的 `processDocument` 不读 `d.errors`（顶部只处理 scope/exception，底部 EvidenceFooter 不看 errors），所以用户在过程页可以得出「已交付」的错觉。
- **证据**：`runtime/explore/sa-brief/case-symlink-process.png`、`runtime/explore/sa-brief/case-symlink-brief.png`、`runtime/explore/sa-brief/evidence-process-errors.json`。


## 根因

- `processDocument` 只消费 `d.phases/gates/verdicts/pev/hitl/checks/subagents`，没有 `d.errors` 分支；`EvidenceFooter` 的 `finalExists` 来自基础投影（false），于是 FINAL 消失但没有任何解释。Brief 的 `briefDocument` 有 `p.errors` 降级横幅，过程页没有对应实现。
- 必须不受影响的相邻路径：健康案件的 Process 不应出现错误横幅；G18 拒绝仍必须阻止 FINAL；`技术明细` 的行为不变。
- 证伪观察：若过程页在 `d.errors` 非空时渲染了带 artifact 名称的降级横幅，或对 `closedDelivered` 做了限定，则本卡不成立。


## 复现

1. 打开隔离 dev GUI → `案件` → `case-symlink` → `打开`。
2. 右栏 `过程`：`已关闭/完成/待关闭与交付`，无错误、无 FINAL。
3. `fetch('/bizsim/projection?run=.../runs/case-symlink&detail=process')` → `errors[0]` 为 G18 symlink 拒绝；对照 `简报` 的降级横幅。


## 本该红的检查

- **错误可见性**：`tests/contracts/cockpit-documents.spec.mjs` 的 process 用例只喂健康 payload；`probes/e2e/dom-replay.mjs` 没有 detail=process 错误注入。`BUG-569` 修的是 studio 错误，不是 process errors。
- 这是「detail 的错误字段无消费者」的缺口。


## 修复编组

- 编组: cluster
- 共同契约: Cockpit Projection / Process / Cases 必须如实反映运行状态与验证依据：`detail=process` 的 errors 在过程页可见且交付声明与 FINAL 可用性一致。
- 同组: `BUG-576` (primary), `BUG-581`, `BUG-585`
- 不并组: BUG-569（studio 错误被吞）不同表面；BUG-580（settings）无关。

## 修好判据

- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `process detail errors render a degraded banner naming the artifact`
- 健康案件过程页仍无错误横幅；G18 案件 FINAL 仍不可用。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
