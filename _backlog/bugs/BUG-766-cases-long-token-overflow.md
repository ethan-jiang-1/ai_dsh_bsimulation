---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
---

# BUG-766: An unbroken token in a case title inflates the Cases grid and pushes every 打开 button off-screen

## 症状

用真实 CLI 建一个 400 字符无空格问题的案件，并在 H0 确认（`RUN.md` 的 Decision question 写入该 token），打开 Cases 页（1280×900）：

~~~text
.bsim-cases-master  clientWidth 995 / scrollWidth 4472
该 section 的所有 .bsim-case  right≈3306（首个 section）/ 4752（关闭 section）
打开按钮 x≈3247（gui-ws longq）/ 4693（fixture），全部在可视区外
~~~

通过 CDP 把该标题文本替换成普通短句后，`scrollWidth` 立刻回到 995、行 right 回到 1227（因果确认）。CJK 与带空格的标题不会触发，必须是连续 token；workspace 名与 unreadable 行的 slug 也能触发同类（995→3585 / 995→2565）。

## 根因

`packages/bizsim-pack/src/client/contract/surface.css`：`.bsim-list{display:grid}`、`.bsim-case` 作为 grid item 保留 `min-width:auto`、`.bsim-case-question-title` 有 line-clamp/overflow 但没有 `overflow-wrap`/`word-break`，min-content 宽度由最长 token 决定；同一 section 的所有行被拉伸，操作按钮被推到视口外。三个独立 CDP 修复（title `overflow-wrap:anywhere`、`.bsim-case{min-width:0}`、`grid-template-columns:minmax(0,1fr)`）各自把宽度恢复为 995。边界：390px DOM replay 的既有通过面、CJK/常规标题不变。

## 复现

~~~sh
bsim init --workspace <ws> --slug longq --bp <bp> --type quick_review --question "$(python3 -c 'print("x"*400)')"
# H0 confirm 后刷新 Cases（真实 GUI 或 runtime/explore/campaign/gui-longq.ts）
node --import tsx/esm runtime/explore/campaign/gui-longq.ts
# {"masterScroll":4472,"masterClient":995,"openLeft":3247}
~~~

## 本该红的检查

gate-space：`dom-replay.ts` 的 geometry 语料没有「无空格 token」的数据形状；现有 surfaceMatrix 只覆盖常规标题。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-775（诊断重复）、BUG-769（空态）——它们缺的是事实，不是几何
- 落地顺序: 2/3

## 修好判据

- 永久回归: `probes/e2e/dom-replay.ts` :: `casesLongToken`（真实 client.js 挂载，断言 Cases master 无横向溢出且每行 打开 在视口内）
- 边界: 390/1280 既有所有 surface 断言保持绿；正常标题布局不变。

## 修复关联

`packages/bizsim-pack/src/client/contract/surface.css`、`packages/bizsim-pack/src/client/cases/case-card.tsx`、`probes/e2e/dom-replay.ts`。
