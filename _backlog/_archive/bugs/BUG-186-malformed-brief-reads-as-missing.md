---
status: 已修
opened: 2026-11-21
severity: P2
fix: brief-readiness-attribution
review: agent
reviewed: 2026-11-22
reviewer: subagent:3618c149-5e2a-4547-97f1-090650e45aa9
review_note: independent reviewer conditional approve; J8 deferred and pre-fix report qualified; client accepted-contract reverse mutation recorded; backlog:prove-red BUG-186-malformed-brief-reads-as-missing RED (not ok 1 - a truncated brief is unreadable, not missing) then GREEN; host 2/2, cockpit-documents 11/11
---

# BUG-186: A truncated DECISION.json is reported as a missing brief and the parse error is hidden

## 症状

把一个 v10 run 的 `assessment/DECISION.json` 截断成 `{"call":` 后，Cockpit 的决策简报
显示：

```text
未就绪
简报还没准备好: 还缺 brief
FINAL
```

也就是说，**解析失败**被说成“文件还没写”。同一 run 的只读投影其实知道真相：

```json
{
  "readiness": {
    "state": "not_ready",
    "completeness": "missing:brief",
    "missing": [{ "field": "brief", "why": "assessment/DECISION.json is not written", "owner_file": "assessment/DECISION.json" }],
    "errors": ["brief: missing assessment/DECISION.json"]
  },
  "brief": null,
  "errors": [
    "assessment/DECISION.json: Unexpected end of JSON input",
    "... pev/a/iter-1/VALIDATE.md: G11 ..."
  ]
}
```

`openspec/specs/cockpit/spec.md` 的
“A half-written brief” 要求：`WHEN assessment/DECISION.json is truncated THEN the
projection returns a degraded shape with brief: null and errors[], not a 500`。
投影确实返回了 `errors[]`，但 readiness 把它归类为“未写”，Brief 又只渲染
`brief.notReady` + missing，不渲染 `errors[]`；用户看到的是错误的归因，无法知道
文件已损坏、需要修复而不是“去写 brief”。

## 根因

触发：`assessment/DECISION.json` 存在但 JSON 解析失败。
机制：`briefStatus` 在 `readBrief` 抛错时走
`readiness(runDir, { state, brief: null })`；`readiness` 对 `brief === null` 一律返回
`missing:brief` + `why: 'assessment/DECISION.json is not written'`，不区分“文件不存在”
与“文件不可解析”。投影虽然把解析错误放进 `errors[]`，但客户端的 not_ready 分支只读
`missing[]`，不展示 `errors[]`，所以两处都把“损坏”讲成“缺失”。
owner：`packages/bizsim-pack/src/lib/brief-readiness.mjs` 的 `briefStatus` / `readiness`，
以及 `packages/bizsim-pack/src/client/surfaces/brief.mjs` 的 not_ready 分支。
boundary：真正缺失 brief 的 run 仍必须显示 `not_ready` + `missing: brief`；legacy
（v8）仍走 legacy；一个可解析但字段非法的 brief 仍走 `validateBrief` 的字段级错误；
不能把任何解析错误当成 500。
证伪：若截断文件时 readiness 的 `why` 变成“unreadable/parse error”，且 Brief 显示
读取失败而不是“还缺 brief”，本判断不成立。

## 复现

真实入口：

```sh
cp -R runtime/final-page-workspace/runs/case-fixture /tmp/case-bad
printf '{"call":' > /tmp/case-bad/assessment/DECISION.json
node --input-type=module -e '
import path from "node:path";
import { buildProjection } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
const p = buildProjection(path.resolve("/tmp/case-bad"));
console.log(JSON.stringify({ readiness: p.readiness, errors: p.errors }, null, 2));
'
```

Observed：`readiness.missing[0].why === "assessment/DECISION.json is not written"`，
`brief: null`，`errors` 含 `Unexpected end of JSON input`。
Expected：readiness 区分 unreadable 与 missing；Brief 显示“读取失败/损坏”，至少不
声称文件未写。

页面入口：`node probes/e2e/journey.mjs --only J8`（夹具 `case-malformed`）。

## 本该红的检查

`tests/contracts/cockpit-documents.spec.mjs` 与 `tests/lib/cockpit/` 覆盖了
“半写 brief → brief null + errors[]”，但没有断言 readiness 的 `missing`/`why` 不得
把解析失败归为缺失；客户端契约也没有“not_ready 且有 errors[] 时显示读取失败”的
文案断言。检查面停在“不 500”，没走到“归因正确”。

## 修复编组

- 编组: solo
- 共同契约: an unreadable brief and an absent brief are different readiness facts; every consumer that renders not_ready must preserve the distinction.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `a truncated brief is unreadable, not missing`
  （客户端文案另加 `tests/contracts/cockpit-documents.spec.mjs` 的 case）；同时保持真正缺失 brief
  的 `missing: brief`、legacy、字段级 invalid、以及不 500。
- 页面: J8 的 `read failure is named` 仍未采集（需要 dev GUI）；`runtime/e2e/journey/J8-malformed-brief.png` 与 `report.json` 是修复前的症状观察，不作为修复证据。

## 红绿证据

- 先红: `07c1b03` 的 `node --test --test-name-pattern="a truncated brief is unreadable, not missing" tests/lib/cockpit/brief-readiness.spec.mjs`：`expected 'unreadable:brief', actual 'missing:brief'`。
- 后绿: host case 2/2（含 absent boundary）；`tests/contracts/cockpit-documents.spec.mjs` 11/11（含 unreadable 与 shared-use）；`cockpit.e2e` 的 legacy/absent/no-500 3/3；`node tools/build/client.mjs` 重建。
- client 反向变异（accepted-contract consistency，不是 prove-red）: 在 HEAD 临时移除 `briefNotReady` 的 unreadable 分支并重建 `client.js`，`an unreadable brief is named as unreadable, not missing` 报 `The input did not match the regular expression /brief\.unreadable/. Input: 'brief.notReady: brief.missing brief FINAL'`；恢复并重建后 1/1 pass。
- 变异: `pnpm backlog:prove-red BUG-186-malformed-brief-reads-as-missing`: `RED (not ok 1 - a truncated brief is unreadable, not missing)` then `GREEN (tests/lib/cockpit/brief-readiness.spec.mjs :: ...)`。

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-readiness.mjs a/packages/bizsim-pack/src/lib/brief-readiness.mjs
index 3b63f17..13fd961 100644
--- b/packages/bizsim-pack/src/lib/brief-readiness.mjs
+++ a/packages/bizsim-pack/src/lib/brief-readiness.mjs
@@ -40,7 +40,7 @@ function processState(runDir, runType) {
 }
 
 /** Derived readiness: completeness x evidence x judgments, never authored. */
-export function readiness(runDir, { state = null, brief = null, validation = null, briefError = null } = {}) {
+export function readiness(runDir, { state = null, brief = null, validation = null } = {}) {
   let runState = state;
   if (runState === null) {
     try { runState = readState(runDir); } catch { runState = null; }
@@ -48,17 +48,6 @@ export function readiness(runDir, { state = null, brief = null, validation = nul
   if (runState && Number.isInteger(runState.run_schema_version) && runState.run_schema_version < BRIEF_SCHEMA_VERSION) {
     return { state: 'legacy', completeness: 'legacy', evidence: 'legacy', judgments: 'legacy', missing: [], errors: [] };
   }
-  if (briefError) {
-    const why = `assessment/DECISION.json is unreadable: ${briefError}`;
-    return {
-      state: 'not_ready',
-      completeness: 'unreadable:brief',
-      evidence: 'unknown',
-      judgments: 'draft',
-      missing: [{ field: 'brief', why, owner_file: 'assessment/DECISION.json', next_action: 'repair the file' }],
-      errors: [`assessment/DECISION.json: ${briefError}`],
-    };
-  }
   const result = validation ?? (brief ? validateBrief(brief, { runType: runState?.run_type }) : { errors: ['brief: missing assessment/DECISION.json'], missing: ['brief'] });
   const errors = result.errors;
   if (!brief) {
@@ -133,7 +122,7 @@ export function briefStatus(runDir) {
     return {
       ok: false,
       errors: [`assessment/DECISION.json: ${error.message}`],
-      readiness: readiness(runDir, { state, brief: null, briefError: error.message }),
+      readiness: readiness(runDir, { state, brief: null }),
       brief: null,
       digest: null,
     };
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/brief-readiness.mjs`（`briefStatus` / `readiness`）
- 客户端: `packages/bizsim-pack/src/client/surfaces/brief.mjs`（共享 `briefNotReady`，not_ready 分支）
- 永久回归: `tests/lib/cockpit/brief-readiness.spec.mjs`、`tests/contracts/cockpit-documents.spec.mjs`
- 相邻消费者: `packages/bizsim-pack/src/lib/brief.mjs`、`packages/bizsim-pack/src/cockpit/projection.mjs`
- 关联 spec: `openspec/specs/cockpit/spec.md` “A half-written brief”
- 本地证据（修复前症状观察，不是修复证据）: `runtime/e2e/journey/J8-malformed-brief.png`、`runtime/e2e/journey/report.json`（gitignored）
