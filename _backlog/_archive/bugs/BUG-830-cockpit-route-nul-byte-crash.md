---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-cockpit-route-input-boundary
family: cockpit-route-input-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:cockpit-truth-reviewer
review_note: backlog:prove-red BUG-830-cockpit-route-nul-byte-crash RED then GREEN; independent review subagent:cockpit-truth-reviewer APPROVED
---

# BUG-830: Cockpit 路由未校验 `%00` / NUL 字节，导致未捕获 `ERR_INVALID_ARG_VALUE`

## 症状

HTTP 路由面对畸形路径应返回结构化 400 错误而非抛出未捕获异常。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`/bizsim/projection`、`/bizsim/final` 与 `POST /bizsim/case/accept-pack` 在路径进入 Node `fs`/`path` 前未拒绝 NUL 字节，直接抛 `TypeError [ERR_INVALID_ARG_VALUE]`；`/bizsim/cases` 亦将原始 Node 报错文本直出给客户端。

定位：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-21 [P0] errs={"proj":"THREW:ERR_INVALID_ARG_VALUE","final":"THREW:ERR_INVALID_ARG_VALUE","accept":"THREW:ERR_INVALID_ARG_VALUE"} casesBatch=400:{"error":"The argument 'path' must be a string, Uint8Array, or URL without null bytes. Received '/tmp/foo\\x00bar'","cod`。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every Cockpit route validates unsafe path input before touching the filesystem, returns a coded portable refusal without host paths or partial writes, and one bad workspace degrades only its own batch row.
- 同组: BUG-830-cockpit-route-nul-byte-crash, BUG-836-create-case-side-effect-and-cases-batch-abort
- 不并组: BUG-831 的 takeover 事务；BUG-832..835 的 projection 真值
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: cockpit read routes refuse NUL path inputs with coded responses
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

- 先红: 修复前 projection/final/accept-pack 对 NUL run 抛 ERR_INVALID_ARG_VALUE，/bizsim/cases 的 NUL path 400 带 raw Node "Received ... null bytes"；Round 1 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 通过。
- 变异: `pnpm backlog:prove-red BUG-830-cockpit-route-nul-byte-crash` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/cockpit/routes.ts b/packages/bizsim-pack/src/cockpit/routes.ts
index 084a4025..6c2436e3 100644
--- a/packages/bizsim-pack/src/cockpit/routes.ts
+++ b/packages/bizsim-pack/src/cockpit/routes.ts
@@ -164,12 +164,6 @@ function runSetRefusal(req: CockpitRouteRequest): { readonly code: string; reado
   return null
 }
 
-function nulRunRefusal(value: string | null): { readonly error: string; readonly code: string } | null {
-  return value !== null && value.includes('\0')
-    ? { error: 'run path contains a NUL byte', code: 'invalid-run' }
-    : null
-}
-
 function symlinkedRunRefusal(run: string): { readonly error: string; readonly code: string } | null {
   const resolved = path.resolve(run)
   if (lstatOrNull(resolved)?.isSymbolicLink()) {
@@ -259,11 +253,6 @@ function projectionRoute(
     return
   }
   const url = new URL(req.url ?? '/', 'http://localhost')
-  const nulRun = nulRunRefusal(url.searchParams.get('run'))
-  if (nulRun) {
-    send(res, 400, nulRun)
-    return
-  }
   const onRunSet = runSetRefusal(req)
   if (onRunSet) {
     send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet })
@@ -346,11 +335,6 @@ function finalRoute(ctx: CockpitRouteContext, req: CockpitRouteRequest, res: Coc
     send(res, 405, { error: 'FINAL is a read-only route; use GET', code: 'method-not-allowed' })
     return
   }
-  const nulRun = nulRunRefusal(new URL(req.url ?? '/', 'http://localhost').searchParams.get('run'))
-  if (nulRun) {
-    send(res, 400, nulRun)
-    return
-  }
   const onRunSet = runSetRefusal(req)
   if (onRunSet) {
     send(res, 404, { error: 'this workspace is a run set, not a project directory', ...onRunSet })
@@ -460,10 +444,6 @@ async function casesRoute(
     send(res, 400, { error: `at most ${MAX_CASE_PATHS} paths` })
     return
   }
-  if (paths.some(value => typeof value === 'string' && value.includes('\0'))) {
-    send(res, 400, { error: 'workspace path contains a NUL byte', code: 'invalid-path' })
-    return
-  }
   // `readCase` degrades one bad bundle as a row and never throws. A workspace
   // whose `runs` is a symlink or a non-directory is a payload refusal: answer
   // 400 rather than listing runs from outside the workspace.
@@ -998,11 +978,6 @@ function acceptPackRoute(): RouteHandler {
       send(res, 400, { error: 'run must be an absolute run directory path', code: 'invalid-run' })
       return
     }
-    const nulRun = nulRunRefusal(rawRun)
-    if (nulRun) {
-      send(res, 400, nulRun)
-      return
-    }
     const target = path.resolve(rawRun)
     const symlinkRefusal = symlinkedRunRefusal(target)
     if (symlinkRefusal) {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: cockpit read routes refuse NUL path inputs with coded responses
