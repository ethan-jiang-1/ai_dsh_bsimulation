---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: cockpit-projection-truth
---

# BUG-581: PEV 未关闭条件从不渲染：Brief/Process 显示『验证 通过 · 发现 0』，却藏着 major open 条件 PEV-C-1

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（Decision view and brief / Process）要求简报与过程如实呈现独立验证结论；`docs/architecture/cockpit-copy.md` 规则 8「State is worded, not colored」与 `cockpit.md` 的 reliability/PEV 契约要求「验证通过」必须与未关闭条件一致，不得让决策者把一个带 major open 条件的案件当成完全通过。
- **实际观察**（真实 Chromium 打开 `case-rich` 只读查看器，同时核对投影）：
  1. Brief hero：`有条件进入 / 高`；可靠性行：`证据 1/1 · 独立评审 3 席 · 验证 通过`。
  2. Process：`验证 通过 · iter-1 · 发现 0（0 轻微 / 0 重要 / 0 关键）`，页面任何位置都**没有** `PEV-C-1` 或 `cap period unexplained`。
  3. 投影实际携带：`process.conditions = [{ id:"PEV-C-1", severity:"major", status:"open", text:"cap period unexplained" }]`，`brief.instrument.validation.conditions` 有同一行。`grep -rn conditions packages/bizsim-pack/src/client` **零命中**，即客户端从不读取该字段。
  4. 结果：一条 major、open 的验证条件在决策界面上完全不可见；用户看到「验证通过、发现 0」并据此签字。
- **证据**：`runtime/explore/sa-brief/case-rich-brief.png`、`runtime/explore/sa-brief/case-rich-process.png`、`runtime/explore/sa-brief/evidence-conditions.json`、`runtime/explore/verify-subagent-findings.mjs` 输出。


## 根因

- 宿主 `projection.mjs` 把未关闭的 PEV 条件挂在 `process.conditions` 与 `brief.instrument.validation.conditions`；客户端 `surfaces/process.mjs` 的 PEV 块只渲染 `d.pev`（lane/iteration/verdict/findings），`surfaces/brief.mjs` 的 reliability 行只渲染三段文本，两者都不读 `conditions`。
- 必须不受影响的相邻路径：`pev.verdict=pass` 与 findings 计数不变；无条件的案件不得出现空「条件」段；PEV-C 的产品/门禁含义不变（本卡只要求可见）。
- 证伪观察：若任一界面渲染了 `PEV-C-1` 或「N 项未关闭条件」，或客户端代码读取 `conditions`，则本卡不成立。


## 复现

1. 打开隔离 dev GUI → `案件` → `case-rich` → `打开`。
2. 看 Brief 的可靠性行与 `过程` 的 `验证` 块：均为通过/0 发现。
3. `fetch('/bizsim/projection?run=.../runs/case-rich')` 读 `process.conditions`：存在 `PEV-C-1 major open`。
4. 全页 Ctrl+F `PEV-C-1` 无命中。


## 本该红的检查

- **数据字段覆盖**：`tests/contracts/cockpit-documents.spec.mjs` 的 fixture 只有 `conditions: []`，所以「非空 conditions 必须渲染」从未被断言；`probes/e2e/dom-replay.mjs` 也只检查固定字段。
- 这是「payload 有字段、渲染无消费者」的缺口：字段存在但客户端 grep 不到。


## 修复编组

- 编组: cluster
- 共同契约: Cockpit Projection / Process / Cases 必须如实反映运行状态与验证依据：非空 PEV conditions 在 Brief 与 Process 均须渲染，不得静默丢失。
- 同组: `BUG-576` (primary), `BUG-582`, `BUG-585`
- 不并组: BUG-569/580/584 属不同表面。

## 修好判据

- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `a major open PEV condition renders in Brief and Process`
- 保持 `case-c2-e2e` 等无条件案件的 Brief/Process 不出现空条件段。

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
