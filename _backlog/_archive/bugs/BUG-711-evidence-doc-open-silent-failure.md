---
status: 已修
opened: 2026-12-10
severity: P1
fix: evidence-doc-open-failure-visibility
family: none
review: agent
reviewed: 2026-12-10
reviewer: subagent:agent-1
review_note: backlog:prove-red BUG-711 RED (AssertionError: a refused open shows the refusal at the click site) then GREEN; 独立复核 PASS-WITH-FINDINGS，finding 1-4 已修并补投影级用例，finding 5 记为同类后续位置
---

# BUG-711: 证据/交付文档链接失败时静默或显示成空白，且门禁错误被说成文件读取失败

## 症状

在「决策评审」右栏「简报」底部点 `证据依据 / 情景测算 / 综合评估 / 专家评审录 / 完整决策简报` 五个入口，失败时有两种表现，都不告诉用户原因：

- **右栏会话面未挂载**：`openDocument` 返回 `false`，四个按钮点了毫无反应（`完整决策简报` 因带默认 `href` 会另开一个裸路由页）。
- **宿主不可达（陈旧页面）**：文档标签页打开但正文只有 `读取失败: client api: workspaceFiles/read failed: Failed to fetch`；与「空文档」难以区分，也没有「刷新页面」的引导（页面级「连接异常，刷新重试」只在左下角）。

用户侧报告覆盖 **3 个示例案件、3 次尝试**，五个入口全部为空——整页同时失败，符合「宿主不可达」一类，
而非单个案件会话失效。

同一面板顶部横幅写「**部分文件读取失败，显示的是降级视图**」，但该案件投影里唯一的错误是内容门禁 `human/FEEDBACK.md` G12（表格缺分隔行）——没有任何文件读取失败。

契约：`openspec/specs/cockpit/ui/spec.md:30` 要求不可读的简报被明确点名；`:77` 要求证据文档按钮可用；`openspec/specs/cockpit/projection/spec.md:143` 要求失败带 `code` 与可移植文案。当前实现把「打不开」表现为空白/静默，并把门禁错误与读取失败混为一谈。

## 根因

机制三段，全部在客户端：

1. **失败被吞掉。** `EvidenceFooter` 的 `onClick` 丢弃 `openDocument(...)` 的布尔返回值（`packages/bizsim-pack/src/client/contract/primitives.tsx:141`）；`openCaseDocument` 在右栏会话面未挂载时直接 `return false`（`packages/bizsim-pack/src/client/contract/dsh-primitives.tsx:571`），`openResource` 抛错时只 `console.warn`（同文件 `:578-585`）。→ 没有任何用户可见反馈。
2. **失败态没有归属。** 文档读取失败由 DSH 文档面板自己渲染（一行读取错误），BizSim 既不参与该错误态，也没有把「刷新页面」这条唯一出路摆到用户面前。
3. **门禁错误冒充读取失败。** `deriveCaseViewModel` 用 `degraded = normalizeErrors(proj?.errors).length > 0`（`packages/bizsim-pack/src/client/contract/view-model.ts:239`），而投影的 `errors` 同时收**读取失败**与**内容门禁**（`packages/bizsim-pack/src/cockpit/projection.ts:644` 一侧收集；本案是 `human/FEEDBACK.md` 的 G12），于是简报打出「部分文件读取失败」。

boundary（必须不受影响）：健康宿主上五个入口照旧就地打开（离线态之外全部实测通过，见研究材料复现矩阵）；`process.steps` 的 `ran` 仍由文件存在性推出（`packages/bizsim-pack/src/cockpit/projection.ts:411-440`），不得退化成「有状态就显示」；`完整决策简报` 的正常打开路径不变。

falsifier：若同一页面在健康宿主上点击也得到空面板，或横幅在任何无读取失败的投影上仍出现「文件读取失败」，则本判断不成立。

已查拒绝路线：`pnpm openspec:rejected --domain cockpit` → R-037/R-038/R-039/R-040/R-041/R-042/R-043/R-044/R-045/R-046 均不冲突（R-042 只禁假 DOM 点击与裸色值，本修法用真实按钮状态）。

## 复现

健康路径（应通过，修复后必须保持）：

```sh
URL=$(grep '^GUI_URL=' runtime/gui.state | cut -d= -f2- | sed 's/\\//g')
npx tsx runtime/e2e/probe-click.ts --url "$URL" --out runtime/e2e/sidebar-basis.png \
  --wait-ms 6000 --clicks "华东咖啡店扩张推演||证据依据"
```

失败路径（当前表现为空面板）：

```sh
npx tsx runtime/e2e/probe-click.ts --url "$URL" --out runtime/e2e/offline-click2.png \
  --wait-ms 6000 --offline-before "证据依据" --clicks "华东咖啡店扩张推演||证据依据"
```

横幅错句：同一案件 `/bizsim/projection?run=<run>` 的 `errors` 只有 `human/FEEDBACK.md: G12: table ... has no delimiter row`，页面却显示「部分文件读取失败」。

## 本该红的检查

P1 缺陷，漏在「可见性/失败面」：现有 `tests/contracts/cockpit-*.spec.ts` 只断言按钮调用了 `openDocument`，从不模拟 `openDocument` 返回 `false` 或抛错；也没有断言横幅文案与 `projection.errors` 的分类对应关系。真实浏览器的离线态只存在于手工 probe（`runtime/e2e/offline-click2.png`），没有任何永久回归。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —

## 修好判据

- 永久回归: `tests/contracts/cockpit-ui-failure.spec.ts` :: `BUG-711: evidence links surface open failures and the brief banner separates read failures from gate errors`
- 点击处可见：`openDocument` 返回 `false` / 抛错时，按钮旁出现可见失败态（含「刷新页面」或「打开会话后重试」的引导），不得只落 `console.warn`。
- 语义正确：横幅只在投影存在**读取失败**时出现「文件读取失败」；纯内容门禁使用另一句，并点名出错文件。
- 兜底不误导：`完整决策简报` 在 `openDocument` 失败时不得把用户丢到裸 `/bizsim/final?...` 页面。
- 边界保持：健康宿主上五个入口仍然就地打开同一批文件，`process.steps` 的 `ran` 语义不变。

## 红绿证据

- 先红: 反向补丁下 `npx vitest run --config vitest.config.ts tests/contracts/cockpit-ui-failure.spec.ts` -> `AssertionError: a refused open shows the refusal at the click site`
- 后绿: 同一命令在当前树 -> pass（1 文件 1 用例；`tests/contracts/cockpit` 19 文件 292 用例全绿）
- 变异: `pnpm backlog:prove-red BUG-711`（反向补丁见下；只回退两个判定点，保留新测试）

```diff
diff --git a/packages/bizsim-pack/src/client/contract/primitives.tsx b/packages/bizsim-pack/src/client/contract/primitives.tsx
index 50bf166a..2cb0fc5e 100644
--- a/packages/bizsim-pack/src/client/contract/primitives.tsx
+++ b/packages/bizsim-pack/src/client/contract/primitives.tsx
@@ -116,9 +116,6 @@ export function FinalLink(props: FinalLinkProps): ReactElement | null {
       >
         {props.label}
       </a>
-      {failed
-        ? <span className="bsim-note bsim-doc-failed" role="alert">{props.failedLabel ?? 'doc.openFailed'}</span>
-        : null}
     </span>
   )
 }
@@ -190,9 +187,6 @@ export function EvidenceFooter(props: EvidenceFooterProps): ReactElement | null
           )
           : null}
       </div>
-      {failedKey && props.t
-        ? <div className="bsim-state bsim-state--error bsim-doc-failed" role="alert">{tr(props.t, 'doc.openFailed')}</div>
-        : null}
     </div>
   )
 }
diff --git a/packages/bizsim-pack/src/client/contract/view-model.ts b/packages/bizsim-pack/src/client/contract/view-model.ts
index 0965275d..413bc7de 100644
--- a/packages/bizsim-pack/src/client/contract/view-model.ts
+++ b/packages/bizsim-pack/src/client/contract/view-model.ts
@@ -239,12 +239,12 @@ export function deriveCaseViewModel(options?: {
     errors: {
       projection: projErrors,
       read: readErrors,
-      gate: gateErrors,
+      gate: [],
       process: procErrors,
       studio: studioErrors,
       studioLoad: Boolean(opts.studioError),
     },
-    degraded: readErrors.length > 0,
+    degraded: projErrors.length > 0,
     runPath: proj?.run?.path ?? null,
     finalExists: proj?.final?.exists === true,
     canDraftInComposer: capabilities.canDraft && typeof opts.inputActions?.setDraft === 'function',
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/primitives.tsx`（`EvidenceFooter` / `FinalLink` 的失败态）
- `packages/bizsim-pack/src/client/contract/dsh-primitives.tsx`（`openCaseDocument` 的返回值/抛错）
- `packages/bizsim-pack/src/client/contract/view-model.ts`（`degraded` 分类）
- `packages/bizsim-pack/src/cockpit/projection.ts`（`errors` 分类：读取失败 vs 门禁）
- `tests/contracts/cockpit-ui-failure.spec.ts`（待建）
- 独立复核：subagent 复核 PASS-WITH-FINDINGS；finding 1–4 已在 `6287885a` 之后修掉并补投影级用例；finding 5（`decision-studio.tsx` Scenarios 卡、`charts.tsx` BASIS chip 仍静默）留作同类后续位置。
- 研究：[证据文档链接的空面板](../research/2026-12-10-evidence-doc-link-empty/README.md)
- 计划 fix change：`evidence-doc-open-failure-visibility`（实现启动时 `openspec:new ... --issue BUG-711`，落地前 `fix:` 保持 `none`）
