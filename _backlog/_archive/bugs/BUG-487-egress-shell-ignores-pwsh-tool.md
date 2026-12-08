---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-egress-fence-containment
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-487 RED then GREEN
---

# BUG-487: shellEgressDecision ignores pwsh tool allowing unrestricted PowerShell egress on restricted/secret runs

## 症状

在含 `secret` 或 `restricted` 信源的案件下，当宿主装配 `tool-pwsh` / `tool-pwsh-persistent`（DSH 的另一 shell 工具，已在 `host/trace-log.mjs` 纳入 `SHELL_TOOLS = new Set(['bash', 'pwsh'])`）时，调用 `shellEgressDecision(secRun, 'pwsh', { command: 'Invoke-WebRequest https://evil.com' })` 返回 `null`（放行），导致 `pwsh` 完全绕过 shell 外泄围栏。

## 根因

`shellEgressDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）首行硬编码 `if (toolName !== 'bash') return null;`，未涵盖 `pwsh`（或其他宿主注册的 shell 工具名），与 `trace-log.mjs` 已识别的 `SHELL_TOOLS` 集合不一致。

- Boundary：非 shell 工具（如 `read`、`write`）继续由各自边界或 `webEgressDecision` 处理；`pwsh` 在无 `secret`/`restricted` 的普通案件上保持委托宿主默认策略。
- Falsification：若 `shellEgressDecision(secRun, 'pwsh', { command: 'Invoke-WebRequest https://evil.com' })` 返回 `{ kind: 'deny', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { shellEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
const tmp = fs.mkdtempSync("/tmp/eg-pwsh-");
const r = path.join(tmp, "ws/runs/case-s");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# Secret\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "basis"), { recursive: true });
fs.writeFileSync(path.join(r, "basis/sources.json"), JSON.stringify({ schema: 1, sources: [{ source_id: "SRC-1", sensitivity: "restricted" }] }));
console.log(shellEgressDecision(r, "pwsh", { command: "Invoke-WebRequest https://evil.com" }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`null`（放行）。

## 本该红的检查

`tests/hitl/` 仅测了 `toolName === 'bash'`，未对照 `host/trace-log.mjs` 的 `SHELL_TOOLS`（`bash`、`pwsh`）与 `vendor/dsh` shell 工具集覆盖检查。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema
- 同组: BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema, BUG-480-egress-shell-allow-permits-arbitrary-cli-mjs-path, BUG-486-egress-shell-ignores-bash-workdir, BUG-487-egress-shell-ignores-pwsh-tool

## 修好判据

- 永久回归: tests/hitl/egress.spec.mjs :: shellEgressDecision enforces restricted shell fence on pwsh alongside bash
- 边界保持绿色: `pwsh` 下安全 `./bin/bsim status .` 保持放行，非 shell 工具不触发 shell 围栏。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="restricted shell fence on pwsh" tests/hitl/egress.spec.mjs` -> `actual: undefined !== 'deny'`
- 后绿: 同一命令 -> pass (`tests/hitl/egress.spec.mjs`, 14/14 pass)
- 变异: `pnpm backlog:prove-red BUG-487-egress-shell-ignores-pwsh-tool`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/hitl/egress.mjs
+++ b/packages/bizsim-pack/src/hitl/egress.mjs
@@ -50,7 +50,7 @@ function restrictedSourceOf(runDir) {
  * still call `bsim`.
  */
 export function shellEgressDecision(runDir, toolName, args = {}) {
-  if (!SHELL_TOOLS.has(toolName)) return null;
+  if (toolName !== 'bash') return null;
   const blocked = restrictedSourceOf(runDir);
   if (!blocked) return null;
   const label = `${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}`;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-egress-fence-containment/`
- `packages/bizsim-pack/src/hitl/egress.mjs` (`shellEgressDecision`)
- `packages/bizsim-pack/src/host/trace-log.mjs` (`SHELL_TOOLS`)
- `tests/hitl/egress.spec.mjs`
