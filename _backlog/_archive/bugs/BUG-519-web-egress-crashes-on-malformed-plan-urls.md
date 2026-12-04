---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-pre-execute-containment-and-egress
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:b0489d73-93d4-4edd-b57e-b6da7bd4a1e3
review_note: backlog:prove-red BUG-519 RED then GREEN; 50/50 hitl/host/defensive pass; independent subagent PASS
---

# BUG-519: webEgressDecision throws TypeError on null or non-array urls in research/plan.json

## 症状

当 `research/plan.json` 的 `status` 为 `"approved"` 且 `urls` 字段为非数组（如 `"https://example.com"`、`{}`）或数组中包含 `null`/非对象元素（如 `[null]`）时，Lead 调用 `web_fetch` 触发 `tools/pre-execute` 钩子，直接抛出未捕获 `TypeError: Cannot read properties of null (reading 'url')`（或 `(plan.urls ?? []).some is not a function`），而不是按 `openspec/specs/run/protocol/spec.md` 要求 fail-closed 返回 `{ kind: 'deny', reason: ... }`。

## 根因

`webEgressDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）虽通过 `readJsonObject` 校验了 `research/plan.json` 顶层为 plain object，但未校验 `plan.urls` 为数组且元素为对象，直接执行 `(plan.urls ?? []).some((entry) => entry.url === url)`；同时 `packages/bizsim-pack/src/index.js` 中的 `tools/pre-execute` 监听器未对 `webEgressDecision` 捕获异常。

- Boundary：合法的 `plan.urls` 数组对象结构在 `status: 'approved'` 且 URL 精确匹配时仍应放行（返回 `null`）。
- Falsification：若 `plan.urls` 为 `[null]`、`{}` 或 `"https://..."` 时 `webEgressDecision` 返回 `{ kind: 'deny', ... }` 而不抛出异常，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { webEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
const tmp = fs.mkdtempSync("/tmp/bug519-");
const r = path.join(tmp, "ws/runs/case-1");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Q?" });
fs.mkdirSync(path.join(r, "basis"), { recursive: true });
fs.writeFileSync(path.join(r, "basis/sources.json"), JSON.stringify({ sources: [{ source_id: "S-1", sensitivity: "public" }] }));
fs.mkdirSync(path.join(r, "research"), { recursive: true });
fs.writeFileSync(path.join(r, "research/plan.json"), JSON.stringify({ status: "approved", urls: [null] }));
try {
  console.log(webEgressDecision(r, "web_fetch", { url: "https://example.com" }));
} catch (e) {
  console.error("THREW:", e.name, e.message);
  process.exitCode = 1;
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
'
```

实测输出：`THREW: TypeError Cannot read properties of null (reading 'url')`（退出码 `1`）。

## 本该红的检查

`tests/hitl/` 与 `tests/lib/` 仅覆盖了顶层 `research/plan.json` 为 `null` / `[]` 的场景，未测试 `plan.urls` 为非数组或含 `null` 元素时 `webEgressDecision` 是否 fail-closed 且不抛异常。已核查 `openspec/rejected/run.md`（R-029），无冲突。

## 修复编组

- 编组: cluster
- 共同契约: `tools/pre-execute` 钩子与 `hitl/egress.mjs` 守卫（`answersWriteDecision`、`shellEgressDecision`、`webEgressDecision`）必须基于真实 DSH `workingDirectory` 统一实施 fail-closed 隔离：畸形 `research/plan.json` 拒绝而非抛错、禁止代理通过写/链接/脚本/相对路径绕过篡改 `human/ANSWERS.json` 或 `bin/bsim*`、受限案件拒绝被篡改 wrapper 及非 `runDir` cwd 的 shell 调用。
- 同组: BUG-519-web-egress-crashes-on-malformed-plan-urls, BUG-520-answers-write-guard-shell-bypass, BUG-521-restricted-egress-bin-bsim-overwrite, BUG-538-answers-write-relative-path-workspace-cwd-bypass, BUG-540-shell-egress-missing-working-directory-check
- 不并组: `BUG-522`（属于 `run/gates` `pev.mjs` 事后日志篡改检测，非 `tools/pre-execute` 运行前拦截）；`BUG-539`（属于 `host/workspace.mjs` 单案归属解析）。
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/egress.spec.mjs` :: `webEgressDecision fails closed without throwing on non-array or null-entry plan.urls and tools/pre-execute catches exceptions`
- Boundary: 合法 `research/plan.json`（对象数组且 URL 精确匹配）在 `approved` 且 `phase` 早于 `reviewed` 时仍放行（返回 `null`）。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="webEgressDecision fails closed without throwing on non-array or null-entry plan.urls and tools/pre-execute catches exceptions" tests/hitl/egress.spec.mjs` -> `TypeError: Cannot read properties of null (reading 'url')`
- 后绿: 同一命令 -> pass (`50/50` across hitl/host/defensive suites)
- 变异: `pnpm backlog:prove-red BUG-519-web-egress-crashes-on-malformed-plan-urls`（反向补丁见下）

```diff
--- b/packages/bizsim-pack/src/hitl/egress.mjs
+++ a/packages/bizsim-pack/src/hitl/egress.mjs
@@ -219,13 +166,7 @@ export function webEgressDecision(runDir, toolName, args = {}) {
   }
   const url = typeof args?.url === 'string' ? args.url : null;
   if (!url) return { kind: 'deny', reason: 'web access denied: web_fetch has no URL' };
-  if (!Array.isArray(plan.urls)) {
-    return { kind: 'deny', reason: 'web access denied: research plan urls must be an array' };
-  }
-  if (plan.urls.some((entry) => !entry || typeof entry !== 'object' || Array.isArray(entry))) {
-    return { kind: 'deny', reason: 'web access denied: research plan urls must contain objects' };
-  }
-  const allowed = plan.urls.some((entry) => entry.url === url);
+  const allowed = (plan.urls ?? []).some((entry) => entry.url === url);
   if (!allowed) {
     return { kind: 'deny', reason: `web access denied: ${url} is not in the approved research plan` };
   }
```

## 修复关联

- fix change: `fix-pre-execute-containment-and-egress`
- landed: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `tests/hitl/egress.spec.mjs`
- swept: audited `readJsonObject` callers in `egress.mjs`; added fail-closed `try/catch` around `tools/pre-execute` in `src/index.js`
