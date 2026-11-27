---
status: 已修
opened: 2026-11-27
severity: P2
fix: process-blocked-exception-active-phase-only
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED -> GREEN; 43/43 cockpit-process+documents PASS
---

# BUG-309: 运行阻塞时 Process 页向全部 8 个阶段重复附加运行已暂停红字告警

## 症状

当案件处于 `status: "blocked"`（例如停在 `reviewed` 阶段且存在阻塞态）时，右栏 `过程 / Process` 页面的顶部「`需要处理`」区块与下方 8 个阶段条几乎全部重复出现红字「`运行已暂停：需人工处置`」——包括已经显示绿点「`完成`」的早期阶段（`立项`、`已框定`、`基准`）、`已模拟 (返工)`，以及尚未走到的 `候选`、`已验证`、`已关闭`（`未走`）阶段。单次阻塞在顶部产生多达 8 行冗余红色警告。

证据：
- 截图：`runtime/e2e/audit-r3/wave4/02-stress-process-truncated-findings.png` 与 `runtime/e2e/audit-r3/wave4/05-slash-pace-after-enter.png`（顶部 `需要处理` 连续列出 8 条红色阶段异常，且 `立项 · 完成` 等已完成行尾部均带红字 `运行已暂停：需人工处置`）

## 根因

`packages/bizsim-pack/src/cockpit/process.mjs` 中阶段状态判定与阶段异常判定未共享同一作用域守卫：

1. Trigger：`state.status === 'blocked'` 时打开该案件的 `Process` 页。
2. Mechanism：`phaseStates()` 仅将**当前阶段**（`value === 'current'`）标记为 `'blocked'`；但紧随其后的 `exceptionOf(phase, state, pev)` 只检查 `if (state.status === 'blocked') return { key: 'blocked' };`，没有校验 `phase.state === 'blocked'` 或 `phase.state === 'current'`，导致在 `PHASES.map(...)` 中对全部 8 个阶段无差别注入 `{ key: 'blocked' }`。
3. Symptom：`ProcessTab`（`surfaces/process.mjs`）遍历阶段 `exception` 渲染顶部「`需要处理`」列表与行内异常文案时，把本已 `done` 或 `pending`/`skipped` 的阶段全部标成阻塞告警。
4. Boundary & falsification：仅当前阻塞阶段（`phase.state === 'blocked'`，以及在无覆盖它的 `validation` 失败说明时或并发显示）需要携带阻塞异常；验证失败（`pev.verdict === 'fail'` on `reviewed`）与 `phase.stage === 'blocked'` 的 gate 失败行为必须保持不变。当 `status === 'blocked'` 时，`done`/`pending`/`skipped` 阶段的 `exception` 必须为 `null`。

## 复现

1. 取一个包含已执行历史阶段的案件，在 `state.json` 设置 `"status": "blocked"`（例如停在 `"phase": "reviewed"`）。
2. 打开该案件并切换到右侧栏「`过程` / `Process`」页签。
3. 观察「`需要处理`」与「`阶段`」列表：全部非当前阶段（含「`完成`」与「`未走`」）均附带红色「`运行已暂停：需人工处置`」。

## 本该红的检查

`tests/` 中针对 `buildProcessDetail` / `Process` 的测试未断言当 `state.status === 'blocked'` 时仅阻塞/当前阶段携带 `exception.key === 'blocked'`，已完成阶段 (`done`) 与未走阶段 (`pending`/`skipped`) 必须保持 `exception === null`。

## 修复编组

- 编组: solo
- 共同契约: `buildProcessDetail` 中 `{ key: 'blocked' }` 阶段异常仅附着于受影响的当前/阻塞阶段，不广播到 `done`/`pending`/`skipped` 阶段
- 不并组: BUG-306: `closed` 阶段摘要文字判断与失效子会话分支；BUG-308: Cases 卡片错误归因文案

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail attaches blocked exception only to the active blocked phase
- 真机验证：在 `status: "blocked"` 案件下打开 `过程 / Process` 页，「`立项` / `已框定` / `基准`」等已完成阶段与未走阶段不再显示红字「`运行已暂停：需人工处置`」。

## 红绿证据

- 先红: `node --test tests/lib/cockpit/cockpit-process.spec.mjs` (`buildProcessDetail attaches blocked exception only to the active blocked phase` FAIL: `intake (done)` carried `{ key: 'blocked' }`)
- 后绿: `node --test tests/lib/cockpit/cockpit-process.spec.mjs tests/contracts/cockpit-documents.spec.mjs` 43/43 PASS + `pnpm typecheck` PASS
- 变异: `pnpm backlog:prove-red BUG-309-process-blocked-stamps-all-phases`

```diff
diff --git b/packages/bizsim-pack/src/cockpit/process.mjs a/packages/bizsim-pack/src/cockpit/process.mjs
index 9cfaa78b..c90955de 100644
--- b/packages/bizsim-pack/src/cockpit/process.mjs
+++ a/packages/bizsim-pack/src/cockpit/process.mjs
@@ -391,5 +391,5 @@ function exceptionOf(phase, state, pev) {
     return { key: 'validation', params: { iteration: pev.iteration } };
   }
-  if (state.status === 'blocked' && phase.state === 'blocked') return { key: 'blocked' };
+  if (state.status === 'blocked') return { key: 'blocked' };
   if (phase.stage === 'blocked') return { key: 'gate' };
   return null;
```

## 修复关联

- [`packages/bizsim-pack/src/cockpit/process.mjs`](../../packages/bizsim-pack/src/cockpit/process.mjs) (`exceptionOf`, `phaseStates`, `buildProcessDetail`)
- [`packages/bizsim-pack/src/client/surfaces/process.mjs`](../../packages/bizsim-pack/src/client/surfaces/process.mjs)
- 截图证据：`runtime/e2e/audit-r3/wave4/02-stress-process-truncated-findings.png`
