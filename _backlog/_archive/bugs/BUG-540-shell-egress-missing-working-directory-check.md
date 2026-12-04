---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-pre-execute-containment-and-egress
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:b0489d73-93d4-4edd-b57e-b6da7bd4a1e3
review_note: backlog:prove-red BUG-540 RED then GREEN; omitted workdir workspace cwd check pass
---

# BUG-540: shellEgressDecision omits session workingDirectory check when args.workdir is omitted

## 症状

在受限（`restricted`/`secret`）案件中，当会话的 DSH `workingDirectory` 仍为项目工作区 `<ws>`（尚未切换到 `<runDir>`），且模型调用 `bash({ command: "./bin/bsim" })` 时未显式传递 `args.workdir`，`shellEgressDecision` 直接放行（返回 `null`），使 `./bin/bsim` 实际在 `<ws>` 下执行（`<ws>/bin/bsim`）而非受限于 `<runDir>`。

## 根因

`shellEgressDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）仅在 `args.workdir` 非空时校验工作目录等于 `runDir`，未校验省略 `args.workdir` 时会话当前的 `workingDirectory` 是否已位于 `runDir`（当 `sessionDirectoryOf` 经 `owner`/`single` 兜底命中时两者并不相等）。

- Boundary：当会话 `workingDirectory` 已是 `runDir` 且省略 `args.workdir`，或显式 `args.workdir` 指向 `runDir` 时，`./bin/bsim` 仍应放行。
- Falsification：若受限案件中省略 `args.workdir` 但实际执行工作目录不是 `runDir` 时 `shellEgressDecision` 拒绝执行，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { shellEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug540-"));
const rd = path.join(tmp, "ws/runs/case-a");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: rd, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(rd, "basis"), { recursive: true });
fs.writeFileSync(path.join(rd, "basis/sources.json"), JSON.stringify({ sources: [{ source_id: "S-1", sensitivity: "restricted" }] }));
console.log("shellEgressDecision without workdir:", shellEgressDecision(rd, "bash", { command: "./bin/bsim" }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`shellEgressDecision without workdir: null`。

## 本该红的检查

`tests/` 仅测试了显式传递逃逸 `args.workdir` 的拒绝用例，未覆盖省略 `args.workdir` 而会话 `workingDirectory` 仍位于项目根目录的情形。已核查 `openspec/rejected/run.md`（R-020），无冲突。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-519-web-egress-crashes-on-malformed-plan-urls
- 同组: BUG-519-web-egress-crashes-on-malformed-plan-urls

## 修好判据

- 永久回归: `tests/hitl/egress.spec.mjs` :: `shellEgressDecision denies restricted shell CLI calls when omitted workdir leaves session cwd at workspace root`
- Boundary: 会话 `workingDirectory` 已是 `runDir` 且省略 `args.workdir` 时，`./bin/bsim` 仍放行。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="shellEgressDecision denies restricted shell CLI calls when omitted workdir leaves session cwd at workspace root" tests/hitl/egress.spec.mjs` -> `AssertionError: Expected values to be strictly equal: undefined vs 'deny'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-540-shell-egress-missing-working-directory-check`（反向补丁见下）

```diff
--- b/packages/bizsim-pack/src/hitl/egress.mjs
+++ a/packages/bizsim-pack/src/hitl/egress.mjs
@@ -72,22 +49,18 @@ function restrictedSourceOf(runDir) {
  * missing ledger means no restricted source is declared, so an intake run can
  * still call `bsim`.
  */
-export function shellEgressDecision(runDir, toolName, args = {}, options = {}) {
+export function shellEgressDecision(runDir, toolName, args = {}) {
   if (!SHELL_TOOLS.has(toolName)) return null;
   const blocked = restrictedSourceOf(runDir);
   if (!blocked) return null;
   const label = `${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}`;
-  const hasCwd = typeof options?.cwd === 'string' && options.cwd.trim() !== '';
-  const baseCwd = hasCwd ? options.cwd : runDir;
   if (args?.workdir !== undefined && args?.workdir !== null && args?.workdir !== '') {
     const resolvedWorkdir = typeof args.workdir === 'string'
-      ? canonicalPath(path.resolve(baseCwd, expandHome(args.workdir)))
+      ? canonicalPath(path.resolve(runDir, args.workdir))
       : null;
     if (!resolvedWorkdir || resolvedWorkdir !== canonicalPath(runDir)) {
       return { kind: 'deny', reason: `shell access denied: ${label}; shell workdir escapes run directory` };
     }
-  } else if (hasCwd && canonicalPath(options.cwd) !== canonicalPath(runDir)) {
-    return { kind: 'deny', reason: `shell access denied: ${label}; session working directory is outside run directory` };
   }
   const command = typeof args?.command === 'string' ? args.command.trim() : '';
   if (SHELL_CHAIN.test(command)) {
```

## 修复关联

- fix change: `fix-pre-execute-containment-and-egress`
- landed: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `tests/hitl/egress.spec.mjs`
- swept: `bash` and `pwsh` both pass through `shellEgressDecision` with `effectiveWorkingDirOf` in `src/index.js`
