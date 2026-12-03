---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-ui-state-routing-and-bilingual-copy
review: agent
reviewed: 2026-12-03
reviewer: subagent:631155ee-b3b3-4daa-a18f-a6a36a94fcec
review_note: C7b cockpit-ui-state-routing-and-bilingual-copy verified on 30a41ea0: 170/170 client tests + 126/126 bilingual tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-372: CaseDetailPane omits p.legacy branch and renders broken empty brief for legacy runs

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）。

## 症状

对 legacy 案件（`state.run_schema_version = 8`，`/bizsim/projection` 返回 `legacy: true, readiness.state: "legacy", brief: null`）：
- `Brief` 标签页（`packages/bizsim-pack/src/client/surfaces/brief.mjs`）显式分支 `else if (p.legacy)` 渲染 `StateBox(tr(t, 'brief.legacy'))`。
- **`CaseDetailPane`（`packages/bizsim-pack/src/client/surfaces/cases.mjs`）漏掉了 `p.legacy` 检查**，因为 `'legacy' !== 'not_ready'` 直接落入 `briefDocument({ ..., p })`（此时 `p.brief === null`）。

真实 Chrome DOM 实测（点击 Cases 页 `case-legacy-reviewed` 卡片）：`hasBriefDoc: true, hasStateBox: false`，渲染出无建议/无置信度的残缺空 Hero（`"反方 无已记录的反方"`、`"还不知道的 无已记录缺口"`），完全未显示旧版案件提示。

预期行为出处：`openspec/specs/cockpit/ui/spec.md` 及 `packages/bizsim-pack/src/client/surfaces/brief.mjs`。

## 根因

- **trigger**：在 Cases 侧栏选中一个 `legacy: true`（`readiness.state === 'legacy'`, `brief: null`）的旧版案件。
- **mechanism**：`packages/bizsim-pack/src/client/surfaces/cases.mjs::CaseDetailPane` 缺少 `p.legacy` 分支（对比 `surfaces/brief.mjs`），导致直接落入 `briefDocument()` 渲染空 `p.brief`。
- **symptom**：预览窗格渲染出无建议/无置信度的残缺空壳简报，而非 `brief.legacy` 提示与 `FINAL` 链接。
- **boundary**：非 legacy 的 `not_ready` 与 `ready` 案件预览保持原样。

## 复现

```sh
node runtime/explore/c1-r2-2026-12-02/repro/dom-audit-previews.mjs
# 查看 runtime/explore/c1-r2-2026-12-02/evidence/dom-audit-r2.json 中 previews["case-legacy-reviewed"]
```

证据：`runtime/explore/c1-r2-2026-12-02/evidence/dom-audit-r2.json`、`runtime/explore/c1-r2-2026-12-02/evidence/dom-preview-case-legacy-reviewed.png`。

## 本该红的检查

- 客户端 `cases.mjs` 单测/wholeClient 测试未覆盖 `p.legacy === true` 时的 `CaseDetailPane` 渲染分支。

## 修复编组

- 编组: cluster
- 共同契约: 客户端所有 UI 视图状态路由（`projectionState`/`legacy`）、双语词典完整度与错误文案本地化均以唯一协议枚举与统一分类器为源（Family F9b）
- 同组: BUG-352, BUG-372, BUG-411, BUG-413, BUG-414
- 不并组: BUG-407/408/409/410/412（C7a：客户端异步生命周期与缓存隔离，已归档）

## 修好判据

- 永久回归: tests/contracts/cockpit-cases-client.spec.mjs :: CaseDetailPane renders legacy state and FINAL link for legacy runs instead of empty briefDocument

## 红绿证据

- 先红: `node --test --test-name-pattern="CaseDetailPane renders legacy state and FINAL link for legacy runs instead of empty briefDocument" tests/contracts/cockpit-cases-client.spec.mjs` -> FAIL (`legacy run in CaseDetailPane must render brief.legacy state`)
- 后绿: 同一命令 -> pass (1/1); 客户端契约 170/170 pass
- 变异: `pnpm backlog:prove-red BUG-372-cases-detail-pane-ignores-legacy-brief`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -100,6 +100,2 @@
           ? React.createElement(StateBox, { error: true }, tr(t, 'brief.error'))
-          : p.legacy
-            ? React.createElement(StateBox, null,
-              React.createElement('div', null, tr(t, 'brief.legacy')),
-              React.createElement(FinalLink, { cwd: selected.row.path, sessionId: null, runPath: p.run ? p.run.path : selected.row.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }))
             : p.readiness && p.readiness.state === 'not_ready'
```

## 修复关联

- 修复 change：`cockpit-ui-state-routing-and-bilingual-copy`
- 落地系统路径：`packages/bizsim-pack/src/client/surfaces/cases.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-cases-client.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`CaseDetailPane` 与 `Brief` 对齐 `p.legacy` 分支，渲染 `brief.legacy` 与 `FinalLink` 而非空 `briefDocument`。
