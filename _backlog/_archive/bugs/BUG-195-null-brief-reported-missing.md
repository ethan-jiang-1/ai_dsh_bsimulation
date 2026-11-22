---
status: 已修
opened: 2026-11-22
severity: P2
fix: read-failure-attribution
review: agent
reviewed: 2026-11-22
reviewer: subagent:0afc3539-0c4e-4725-a2ea-11341dc1331e
review_note: backlog:prove-red BUG-195-null-brief-reported-missing RED then GREEN; cluster carried by BUG-194-corrupt-settings-overwrite. REVIEW PASS (subagent 0afc3539): a parsed non-object brief is unreadable with a why naming the JSON object; missing and field-invalid stay distinct.
---

# BUG-195: A NULL DECISION.json is reported as a missing brief

## 症状

`assessment/DECISION.json` 的内容是合法 JSON `null`（文件存在、能解析，但不是 schema
对象）。Cockpit 的 readiness 给出：

```json
{
  "readiness": {
    "state": "not_ready",
    "completeness": "missing:brief",
    "missing": [{ "field": "brief", "why": "assessment/DECISION.json is not written", ... }],
    "errors": []
  },
  "brief": null,
  "errors": []
}
```

Brief 因此显示 `简报还没准备好: 还缺 brief`，把“文件存在但内容为 null”说成“文件没写”。
同一类 JSON 非对象输入（`[]`、`"x"`）走的是字段校验分支，`why` 至少是
`brief: must be a JSON object`；只有 `null` 被当成缺失，且 `errors[]` 为空。

## 根因

触发：`assessment/DECISION.json` 解析成功但顶层是 `null`。
机制：`packages/bizsim-pack/src/lib/brief-core.mjs` 的 `readBrief` 对 `null` 返回
`{ brief: null }`（没有抛错）；`briefStatus` 只在 `readBrief` **抛错**时设置 `briefError`。
`readiness` 收到 `brief === null` 会走“absent”分支：
`completeness: missing:brief` + `why: "assessment/DECISION.json is not written"`。
BUG-186 的修复把“解析异常”和“缺失”分开了，但没有把“解析成功但顶层非对象”纳入
不可读/非法；`null` 是唯一落进 absent 分支的非对象形状。
owner：`packages/bizsim-pack/src/lib/brief-core.mjs`（`readBrief` 对 `null` 的返回值）与
`packages/bizsim-pack/src/lib/brief-readiness.mjs`（absent 分支）。
boundary：真正缺失的文件仍 `missing:brief` + `not written`；截断/不可解析仍
`unreadable:brief`；字段非法仍 `missing:<fields>`；`null`/`[]`/`"x"` 这类非对象应统一
归为不可读/非法，不能谎称文件未写。
证伪：若 `null` 的 readiness `why` 不再是 `not written`，或 Brief 显示“内容非法”而不是
“还缺 brief”，本判断不成立。

## 复现

```sh
cp -R runtime/e2e-operator/project/runs/case-rich /tmp/case-null-brief
printf 'null' > /tmp/case-null-brief/assessment/DECISION.json
node --input-type=module -e '
import path from "node:path";
import { buildProjection } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
const p = buildProjection(path.resolve("/tmp/case-null-brief"));
console.log(JSON.stringify({ readiness: p.readiness, errors: p.errors }, null, 2));
'
```

Observed：`completeness: missing:brief`，`why: ... is not written`，`errors: []`。
Expected：`completeness: unreadable:brief`（或等价的非法形状）且 `why` 说明顶层必须是对象；
页面不再显示“还缺 brief”。

## 本该红的检查

`tests/lib/cockpit/brief-readiness.spec.mjs` 覆盖了截断/缺失/字段非法，没有 `null`/`[]`/`"x"`
这类“JSON 合法但顶层非对象”的 case；`tests/contracts/cockpit-documents.spec.mjs` 也只测
schema 对象。检查面停在“JSON.parse 成功 = 有 brief”，没有检查顶层形状。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-194-corrupt-settings-overwrite
- 同组: BUG-194-corrupt-settings-overwrite（primary）
- 不并组: BUG-186 (truncated JSON) is repaired; this is the parsed-but-non-object sibling in the same rule family
- 落地顺序: 1/1（一个 change：`read-failure-attribution`）

## 修好判据

- 永久回归: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `a null brief is unreadable, not missing`
- 附加判据: `tests/contracts/cockpit-documents.spec.mjs` :: `the Brief does not say missing for a null brief`
- 必须覆盖五种输入：`null`、`[]`、`"x"`（解析成功但顶层非对象 → `unreadable:brief`，`why`
  命名顶层必须是对象）、`{`（截断 → `unreadable:brief`）、缺失（→ `missing:brief` +
  `not written`）；对象内字段非法仍走字段级 `missing:<fields>`；都不 500。
- boundary: 缺失仍 `not written`；截断仍 `unreadable`；合法 schema 对象不受影响；
  legacy/field-invalid 行为不变。

## 红绿证据

- 先红: `f8f40316` 的 `node --test --test-name-pattern="a null brief is unreadable, not missing" tests/lib/cockpit/brief-readiness.spec.mjs`：`null` 得到 `missing:brief`（`expected: "unreadable:brief"`, `actual: "missing:brief"`）——存在但顶层非对象被说成“没写”。
- 后绿: 同一用例 PASS；settings/brief/cockpit 七个 suite 137/137；`pnpm test` 全 lane 除两条
  release-record 用例外绿（重切 `c5a41d64` 后全绿）；`build:client` 重建 `client.js`。 `null`/`[]`/`"x"` 统一为 `unreadable:brief`，`why` 命名 JSON object；缺失仍 `missing:brief`。
- 变异: `pnpm backlog:prove-red BUG-195-null-brief-reported-missing` 在下面的反向补丁上 RED
  （`not ok 1 - a null brief is unreadable, not missing`），HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/lib/brief-core.mjs b/packages/bizsim-pack/src/lib/brief-core.mjs
index 8b451576..8444784c 100644
--- a/packages/bizsim-pack/src/lib/brief-core.mjs
+++ b/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -86,5 +86,2 @@ export function readBrief(runDir) {
   const brief = JSON.parse(text);
-  // A parsed non-object (null, array, scalar) is not a brief; it is an invalid
-  // shape, not an absent file. The caller's unreadable branch names it.
-  if (!isObject(brief)) throw new Error('assessment/DECISION.json must contain a JSON object');
   return { brief, text };
```

## 修复关联

- 读 owner: `packages/bizsim-pack/src/lib/brief-core.mjs`（`readBrief`：解析成功但顶层非对象
  抛 “must contain a JSON object”，缺失仍返回 `{brief:null}`）
- readiness: `packages/bizsim-pack/src/lib/brief-readiness.mjs`（既有 `briefError` 分支 →
  `unreadable:brief`，`why` 命名读取失败，`next_action: repair the file`）
- 写路径: `packages/bizsim-pack/src/lib/brief-render.mjs`（`writeBrief` 保持
  `{ok:false, errors}` 契约，不把 shape 错误抛出 CLI）
- 客户端: `packages/bizsim-pack/src/client/surfaces/brief.mjs`（既有 unreadable 渲染，无需新 key）
- 关联 spec: `openspec/specs/cockpit/spec.md` “An unreadable brief is named as unreadable”
- change: `read-failure-attribution`
- 本地证据: `runtime/e2e-quality/brief-variants/null/`（gitignored）
