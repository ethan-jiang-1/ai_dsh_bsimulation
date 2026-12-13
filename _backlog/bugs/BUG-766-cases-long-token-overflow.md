---
status: 已落修
opened: 2026-12-14
severity: P1
fix: case-list-token-containment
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

- 永久回归: `tests/checks/e2e/dom-replay-geometry.test.ts` :: `a list card that an unbreakable token widened is reported, a contained one is not`
  （判据函数覆盖 `evaluateCardOverflow`；**真机证明在 `probes/e2e/dom-replay.ts` 的 `casesLongTokenReplay`**：1280×900 渲染真实 Cases 列表，`checks.zeroMasterOverflow` / `checks.actionsInsideViewport` 进入探针判定）
- 边界: 390/1280 既有所有 surface 断言保持绿；正常标题布局不变。

## 红绿证据

- 先红: 撤掉三条 CSS 规则并重建 client 后跑 `pnpm test:page` → **exit 1**，`report.casesLongToken.checks.zeroMasterOverflow = false`、`actionsInsideViewport = false`（1280×900，400 字符无空格标题）
- 后绿: 恢复三条规则（`.bsim-list` 轨道 `minmax(0,1fr)`、`.bsim-case{min-width:0}`、标题 `overflow-wrap:anywhere`）→ **exit 0**，两项 checks 均为 true
- 为什么换面: 早先两次尝试都无法观测——矩阵卡片的标题被 `-webkit-line-clamp` + `overflow:hidden` 裁掉，且矩阵包装层已带 `min-width:0`；`pnpm test:page` 因此撤不撤 CSS 都退出 0。真机 Cases 页在 1280 下才由**行**（grid track）撑开
- 变异: 上面两行即反向实验（撤规则→红、恢复→绿）。`pnpm backlog:prove-red BUG-766-cases-long-token-overflow` 目前无法覆盖本卡：它接受 `tests|checks/**` 或 probe 视图，而 probe 读取被 gitignore 的 `packages/bizsim-pack/lib/client.js`，在 prove-red 的一次性 worktree 里不存在（reviewer5 指出代码支持 probe 视图，因此这是 build 缺口，不是路径限制）

```diff
diff --git b/packages/bizsim-pack/src/client/contract/surface.css a/packages/bizsim-pack/src/client/contract/surface.css
index e4fc1b40..62a4b886 100644
--- b/packages/bizsim-pack/src/client/contract/surface.css
+++ a/packages/bizsim-pack/src/client/contract/surface.css
@@ -56,7 +56,4 @@
 @keyframes bsim-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.65; } }
-/* A grid item keeps `min-width:auto`, so the widest unbreakable token sets the
-   column width and pushes every row action off-screen; the explicit minmax(0,…)
-   track plus a zero min-width lets the row shrink and wrap instead (BUG-766). */
-.bsim-list { display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); }
-.bsim-case { min-width: 0; border: 0.5px solid transparent; border-radius: var(--dsw-radius-md); padding: 12px 14px; background: transparent; cursor: pointer; transition: background 120ms, border-color 120ms; }
+.bsim-list { display: grid; gap: 10px; }
+.bsim-case { border: 0.5px solid transparent; border-radius: var(--dsw-radius-md); padding: 12px 14px; background: transparent; cursor: pointer; transition: background 120ms, border-color 120ms; }
 .bsim-case:hover { background: var(--dsw-alias-interactive-bg-hover); }
@@ -109,3 +106,3 @@
 .bsim-menu-surface { background: var(--dsw-alias-bg-module-platform); }
-.bsim-case-question-title { overflow-wrap: anywhere; word-break: break-word; margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
+.bsim-case-question-title { margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
 .bsim-case-ws-pill { display: inline-flex; align-items: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 999px; corner-shape: round; padding: 1px 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border: 0.5px solid var(--dsw-alias-border-l2); }
diff --git b/probes/e2e/dom-replay-geometry.ts a/probes/e2e/dom-replay-geometry.ts
index 05142b13..775c7048 100644
--- b/probes/e2e/dom-replay-geometry.ts
+++ a/probes/e2e/dom-replay-geometry.ts
@@ -450,26 +450 @@ export function evaluateInteractiveNesting(violations: readonly InteractiveNesti
 }
-
-/**
- * A card whose content is wider than its own box.
- *
- * A grid item keeps `min-width:auto`, so one unbreakable token widens the track
- * and pushes the row actions out of the card; `clientWidth`/`scrollWidth` is the
- * observable that catches it without reading the CSS (BUG-766).
- *
- * @param cards - the measured cards (`id`, `clientWidth`, `scrollWidth`)
- * @returns `ok` plus the ids that overflow, with the extra width each carries
- */
-export function evaluateCardOverflow(cards?: ReadonlyArray<{ id?: unknown; clientWidth?: unknown; scrollWidth?: unknown }> | null): {
-  ok: boolean
-  overflowing: string[]
-} {
-  const overflowing: string[] = []
-  for (const card of cards ?? []) {
-    const id = typeof card.id === 'string' ? card.id : ''
-    const client = typeof card.clientWidth === 'number' ? card.clientWidth : 0
-    const scroll = typeof card.scrollWidth === 'number' ? card.scrollWidth : 0
-    if (id === '' || client === 0) continue
-    if (scroll > client + 2) overflowing.push(id)
-  }
-  return { ok: overflowing.length === 0, overflowing }
-}
diff --git b/probes/e2e/dom-replay.ts a/probes/e2e/dom-replay.ts
index 35d9494f..95f6e22a 100644
--- b/probes/e2e/dom-replay.ts
+++ a/probes/e2e/dom-replay.ts
@@ -34,3 +34,2 @@ import {
   SurfaceMatrixGeom,
-  evaluateCardOverflow,
   evaluateComposerGeometry,
@@ -1583,15 +1582,2 @@ body { margin: 0; padding: 0; font-family: system-ui, sans-serif; background: va
                 updatedAt: '2026-11-29T00:00:00.000Z',
-              }, {
-                // One unbreakable token: a grid item keeps min-width auto, so if
-                // the row cannot shrink the whole list widens and the row actions
-                // are pushed out of the card (BUG-766).
-                isRun: true,
-                path: '/fixture/ws/runs/case-long-token',
-                slug: 'case-long-token',
-                phase: 'reviewed',
-                runType: 'quick_review',
-                question: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
-                ready: 'ready',
-                session: 'unlinked',
-                updatedAt: '2026-11-28T00:00:00.000Z',
               }],
@@ -1742,3 +1728,3 @@ body { margin: 0; padding: 0; font-family: system-ui, sans-serif; background: va
       zeroDocOverflow: Boolean(g && !g.docOverflow),
-      zeroCardOverflow: Boolean(g) && evaluateCardOverflow((g?.cardOverflows ?? []) as never).ok,
+      zeroCardOverflow: Boolean(g && (g.cardOverflows ?? []).length === 0),
       pairwiseZeroOverlap: Boolean(g && (g.overlapButtons ?? []).length === 0),
```

## 修复关联

`packages/bizsim-pack/src/client/contract/surface.css`、`packages/bizsim-pack/src/client/cases/case-card.tsx`、`probes/e2e/dom-replay.ts`。
