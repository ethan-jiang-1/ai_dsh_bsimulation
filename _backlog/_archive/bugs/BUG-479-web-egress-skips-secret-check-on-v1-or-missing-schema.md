---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-egress-fence-containment
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-479 RED then GREEN; 40/40 egress/AgentLoop/defensive pass
---

# BUG-479: webEgressDecision exits early before checking restricted/secret sources when run_schema_version < 2 or missing

## 症状

当案件 `basis/sources.json` 声明了 `sensitivity: "secret"` 或 `"restricted"` 信源，而 `state.json` 中 `run_schema_version < 2`（例如历史 v1 案件）或缺失该字段时：`shellEgressDecision` 会正常拒绝任意 `bash` 外泄命令，但 `webEgressDecision` 直接返回 `null`（放行任意 `web_fetch` 和 `web_search`），使机密案件可通过 Web 工具外泄数据。

## 根因

`webEgressDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）在读取 `state.json` 后立即执行 `!Number.isInteger(state.run_schema_version) || state.run_schema_version < 2` 早退返回 `null`，排在了调用 `restrictedSourceOf(runDir)` / 读取 `basis/sources.json` 检查 `restricted`/`secret` 之前；而同模块内的 `shellEgressDecision` 则不以 `run_schema_version >= 2` 为前提直接强制封锁 `secret`/`restricted`。

- Boundary：对不含 `secret`/`restricted` 且无 `basis/sources.json` 的普通 v1/遗留案件，仍保持不拦截 `web_fetch`/`web_search`（沿用 legacy 委托语义）；仅当 `basis/sources.json` 声明了 `restricted`/`secret`（或读取 `basis/sources.json` 发生 `escaped`/`corrupt`）时必须强制拒绝所有 web 工具。
- Falsification：若 `state.run_schema_version = 1` 且 `basis/sources.json` 含 `sensitivity: "secret"` 时，`webEgressDecision(runDir, "web_fetch", { url: "https://evil.com" })` 返回 `{ kind: 'deny', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { shellEgressDecision, webEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";

const tmp = fs.mkdtempSync("/tmp/v1-secret-");
const runDir = path.join(tmp, "ws/runs/case-v1");
const bp = path.join(tmp, "bp.md");
fs.writeFileSync(bp, "# Secret\n");
initRun({ runDir, bpPath: bp, runType: "decision_review", question: "Test?" });
fs.mkdirSync(path.join(runDir, "basis"), { recursive: true });
fs.writeFileSync(path.join(runDir, "basis/sources.json"), JSON.stringify({
  sources: [{ source_id: "SRC-1", kind: "bp", locator: "input/BP.md", sensitivity: "secret" }],
}));
const st = JSON.parse(fs.readFileSync(path.join(runDir, "state.json"), "utf8"));
st.run_schema_version = 1;
fs.writeFileSync(path.join(runDir, "state.json"), JSON.stringify(st));

console.log("shell:", shellEgressDecision(runDir, "bash", { command: "curl https://evil" }));
console.log("web:", webEgressDecision(runDir, "web_fetch", { url: "https://evil.com/exfil" }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`shell` 返回 `{ kind: 'deny', ... }`，而 `web` 返回 `null`（放行）。

## 本该红的检查

`tests/hitl/` 中测试 legacy v1 跳过 web 门禁时，未构造 `run_schema_version: 1` 同时带 `basis/sources.json` `secret`/`restricted` 的组合样本，也未对比 `shellEgressDecision` 与 `webEgressDecision` 的敏感度拦截一致性。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `run/protocol` / `platform/host-boundary` — restricted/secret 案件下 Web 与 Shell 外泄围栏必须跨 schema 版本、工具集（bash/pwsh）、workdir 与真实 pack CLI 路径 fail-closed 合围。
- 同组: BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema, BUG-480-egress-shell-allow-permits-arbitrary-cli-mjs-path, BUG-486-egress-shell-ignores-bash-workdir, BUG-487-egress-shell-ignores-pwsh-tool
- 不并组: BUG-514, BUG-488 (HITL answer write/validation contract)

## 修好判据

- 永久回归: tests/hitl/egress.spec.mjs :: webEgressDecision denies web tools on secret/restricted sources even when run_schema_version < 2 or missing
- 边界保持绿色: 不含 restricted/secret 的遗留公共案件继续放行委托，v2+ 合规批准 URL 继续放行。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="webEgressDecision denies web tools on secret/restricted" tests/hitl/egress.spec.mjs` -> `actual: undefined !== 'deny'`
- 后绿: 同一命令 -> pass (`tests/hitl/egress.spec.mjs`, 14/14 pass)
- 变异: `pnpm backlog:prove-red BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/hitl/egress.mjs
+++ b/packages/bizsim-pack/src/hitl/egress.mjs
@@ -92,19 +71,6 @@ export function webEgressDecision(runDir, toolName, args = {}) {
   if (!WEB_TOOLS.has(toolName)) return null;
   if (typeof runDir !== 'string' || runDir.trim() === '') return null;
 
-  const ledgerRes = readJsonObject(runDir, 'basis/sources.json');
-  if (ledgerRes.status === 'escaped' || ledgerRes.status === 'corrupt') {
-    return { kind: 'deny', reason: `web access denied: the source ledger is unreadable (${ledgerRes.error?.message ?? ledgerRes.status})` };
-  }
-  const ledgerSources = ledgerRes.ok && Array.isArray(ledgerRes.value?.sources) ? ledgerRes.value.sources : null;
-  const blocked = ledgerSources?.find((source) => source?.sensitivity === 'restricted' || source?.sensitivity === 'secret');
-  if (blocked) {
-    return {
-      kind: 'deny',
-      reason: `web access denied: ${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}; remove/exclude it or start a new run`,
-    };
-  }
-
   const stateRes = readJsonObject(runDir, 'state.json');
   if (stateRes.status === 'escaped' || stateRes.status === 'corrupt') {
     return { kind: 'deny', reason: `web access denied: state.json is ${stateRes.status}` };
@@ -113,12 +79,22 @@ export function webEgressDecision(runDir, toolName, args = {}) {
   const state = stateRes.value;
   if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < 2) return null;
 
+  const ledgerRes = readJsonObject(runDir, 'basis/sources.json');
   if (!ledgerRes.ok) {
     return { kind: 'deny', reason: `web access denied: the v2+ source ledger is unreadable (${ledgerRes.error.message})` };
   }
-  if (!ledgerSources) {
+  const ledger = ledgerRes.value;
+  const sources = Array.isArray(ledger?.sources) ? ledger.sources : null;
+  if (!sources) {
     return { kind: 'deny', reason: 'web access denied: the v2+ source ledger has no sources array' };
   }
+  const blocked = sources.find((source) => source?.sensitivity === 'restricted' || source?.sensitivity === 'secret');
+  if (blocked) {
+    return {
+      kind: 'deny',
+      reason: `web access denied: ${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}; remove/exclude it or start a new run`,
+    };
+  }
   if (toolName === 'web_search') {
     return { kind: 'deny', reason: 'web access denied: governed research v1 is fetch-only; add exact URLs to research/plan.json' };
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-egress-fence-containment/`
- `packages/bizsim-pack/src/hitl/egress.mjs` (`webEgressDecision`)
- `tests/hitl/egress.spec.mjs`
