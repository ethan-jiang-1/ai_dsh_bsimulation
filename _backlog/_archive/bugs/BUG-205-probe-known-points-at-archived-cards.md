---
status: 已修
opened: 2026-11-22
severity: P2
fix: probe-known-guard
review: agent
reviewed: 2026-11-22
reviewer: subagent:5e4f254b-5c28-4864-b986-aa592d8b51c6
review_note: backlog:prove-red BUG-205-probe-known-points-at-archived-cards RED then GREEN; REVIEW PASS (subagent 5e4f254b): all six KNOWN rows are real checks, J17 asserts the 200/brief:null/G18/unreadable:brief contract, and docs-links requires a live card for every known() id. Findings addressed after PASS: the scan reads a 400-character window (multiline, 3/4-digit ids) and a positive-control case pins a live-card pass; the helper is documented as the live-bug marker.
---

# BUG-205: the e2e probe keeps KNOWN rows for archived bugs

## 症状

`probes/e2e/journey.mjs` 用 `known(result, label, ok, bug)` 标“已知缺陷”。本轮 J1–J19 全跑后：

- J17 的 `known(..., 'BUG-198')` 仍然触发：它要求 `GET /bizsim/projection` 对 escaping brief
  返回 **400 + G18**，但实际返回 **200**，body 是 `not_ready` 投影（`brief:null` + `errors[]`）。
  cockpit spec “An unreadable brief is named as unreadable” 明确要求 200 + `brief:null` +
  `errors[]`，所以探针的断言与契约相反，`--strict` 会因此失败。
- 其余 `known(..., 'BUG-192/193/194/197')` 在各自的修复后已经通过，但 `KNOWN` 行仍指着
  **已归档**的卡；一旦回归，报告会写成“known”而不是失败，等于把已修缺陷的检查降级为静默。

这是证据系统的缺陷（探针断言 + 指针对照），不是产品行为缺陷。

## 根因

`probes/e2e/journey.mjs` 的 `known()` 把被检查项分成 `check` 与 `known` 两桶；
`KNOWN` 行是手写的 `bug` 字符串，没有“卡必须还活着”的校验。J17 的期望写于 BUG-198
修复前的旧路由行为（400），W2 定稿为 200 + errors 后没有同步探针。探针没有 gate
（`probes/` 不是 `checks/`），所以这条漂移不会被 `pnpm verify` 抓到。
boundary：修复后 J17 仍必须断言“不跟随外部 brief 且错误可见”；其它已修卡的 KNOWN 行为
应转为真实检查（回归即 FAIL），不是删除检查。

## 复现

1. dev GUI + CDP 起好后，`node probes/e2e/journey.mjs --only J17 ...`；
2. 输出 `KNOWN BUG-198: symlinked brief is refused`，报告 `J17.ok=true`；
3. `--strict` 运行 → 退出码 1。

## 本该红的检查

`KNOWN` 的卡指针没有校验；探针不在任何 gate 的扫描面里。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-199..204、206（产品缺陷）；本卡是证据系统

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.mjs` :: `docs-links gate flags a probe KNOWN row for an archived bug`
  （repo gate 扫描 `probes/e2e/journey.mjs`：`known(..., 'BUG-xxx')` 的卡必须在 `_backlog/bugs/` 活着；
  J17 的期望改为 200 + `brief:null` + `errors[]` 含 G18 语义，且不再走 `known`）
- boundary: 探针的 J1–J19 语义不变；`--strict` 在无真实 known 时应通过；其它 `checks` 套件不受影响。

## 红绿证据

- 先红: `d135fa3e` 的 `node --test --test-name-pattern="docs-links gate flags a probe KNOWN row for an archived bug" tests/checks/gates/repo-gates.test.mjs`：
  gate 不扫 `probes/`，archived `known(..., 'BUG-192')` 不产生错误。
- 后绿: 同一用例 PASS；repo-gates 42/42；`verify:fast` PASS；真仓 `docs-links` 无 KNOWN 残留；
  J17 改为断言 200 + `brief:null` + G18 + `unreadable:brief`。
- 变异: `pnpm backlog:prove-red BUG-205-probe-known-points-at-archived-cards` 在下面的反向补丁上 RED
  （`not ok 1 - docs-links gate flags a probe KNOWN row for an archived bug`），HEAD 上 GREEN。
- 反向补丁（移除 gate 的 probe 扫描）：

```diff
diff --git b/checks/gates/docs-links.mjs a/checks/gates/docs-links.mjs
index cacce0bb..0f1f648c 100644
--- b/checks/gates/docs-links.mjs
+++ a/checks/gates/docs-links.mjs
@@ -194,35 +194,6 @@ export function checkDocsLinks(root) {
   if (files.length === 0) {
     errors.push('docs-links: no live Markdown carrier found (an empty scan proves nothing)');
   }
-
-  // A probe's KNOWN row names a *filed* bug. Once its card archives the row is a
-  // stale pointer: it would report a fixed check as known and hide a regression.
-  let probeFiles = [];
-  try {
-    probeFiles = globFiles(path.join(root, 'probes/**/*.mjs'));
-  } catch {
-    probeFiles = [];
-  }
-  for (const file of probeFiles) {
-    const rel = path.relative(root, file).split(path.sep).join('/');
-    const text = fs.readFileSync(file, 'utf8');
-    const calls = /\bknown\(/g;
-    let call;
-    while ((call = calls.exec(text)) !== null) {
-      // A call may span lines; a 400-character window carries its bug id.
-      const tail = text.slice(call.index, call.index + 400);
-      const id = /['"](BUG-\d{3,4})['"]/.exec(tail);
-      if (!id) continue;
-      let live = false;
-      try {
-        live = fs.readdirSync(path.join(root, '_backlog/bugs'))
-          .some((name) => name.startsWith(`${id[1]}-`) && name.endsWith('.md'));
-      } catch {
-        live = false;
-      }
-      if (!live) errors.push(`${rel} -> KNOWN ${id[1]} is not a live bug card`);
-    }
-  }
   for (const file of files) {
     if (!file.endsWith('.md')) continue;
     // Archive is history: an old change's test paths were true when it landed,
```

## 修复关联

- owner: `probes/e2e/journey.mjs`（六条 `known` 转 `check`；J17 断言 200 + `brief:null` + G18 +
  `unreadable:brief`）
- gate: `checks/gates/docs-links.mjs`（扫 `probes/**/*.mjs` 的 `known(..., 'BUG-NNN')`，要求
  `_backlog/bugs/<id>-*.md` 活卡）
- 回归: `tests/checks/gates/repo-gates.test.mjs`
- change: `probe-known-guard`（skip_specs）
