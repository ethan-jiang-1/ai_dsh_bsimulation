---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-egress-fence-containment
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-486 RED then GREEN
---

# BUG-486: shellEgressDecision ignores bash args.workdir allowing ./bin/bsim execution from writable work subdir

## 症状

在包含 `secret` 或 `restricted` 信源的案件下，调用 `shellEgressDecision(runDir, 'bash', { command: './bin/bsim', workdir: 'work' })`（DSH `tool-bash` 支持用 `workdir` 指定子目录或外部工作路径）会返回 `null`（放行），允许模型在可写的 `work/bin/bsim`（或外部 `workdir`）中放置任意可执行脚本绕过 shell 外泄围栏。

## 根因

`shellEgressDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）只检查 `args.command` 字符串是否匹配 `SHELL_ALLOW`，完全忽略 `args.workdir`（以及类似 cwd 参数）。DSH `vendor/dsh/packages/shell/tool-bash/src/index.ts` 会将 `./bin/bsim` 解析到 `args.workdir` 之下执行，于是相对路径 `./bin/bsim` 或 `./bin/bsim.mjs` 在切换 `workdir` 时指向非案件入口。

- Boundary：不传 `workdir` 或 `workdir` 严格规范化等于 `runDir` 自身时，正常的 `./bin/bsim` 仍放行。
- Falsification：若 `shellEgressDecision(secRun, 'bash', { command: './bin/bsim', workdir: 'work' })` 返回 `{ kind: 'deny', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { shellEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
const tmp = fs.mkdtempSync("/tmp/eg-wd-");
const r = path.join(tmp, "ws/runs/case-s");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# Secret\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(r, "basis"), { recursive: true });
fs.writeFileSync(path.join(r, "basis/sources.json"), JSON.stringify({ schema: 1, sources: [{ source_id: "SRC-1", sensitivity: "restricted" }] }));
console.log(shellEgressDecision(r, "bash", { command: "./bin/bsim", workdir: "work" }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`null`（放行）。

## 本该红的检查

`tests/hitl/` 仅测试传入单一 `{ command }` 对象的 `bash` 拦截，未测 DSH `tool-bash` 真实的 `workdir` 参数。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema
- 同组: BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema, BUG-480-egress-shell-allow-permits-arbitrary-cli-mjs-path, BUG-486-egress-shell-ignores-bash-workdir, BUG-487-egress-shell-ignores-pwsh-tool

## 修好判据

- 永久回归: tests/hitl/egress.spec.mjs :: shellEgressDecision denies escaping bash workdir on restricted runs while allowing runDir itself
- 边界保持绿色: 未设 `workdir` 或 `workdir` 指向 `.` / `runDir` 自身时继续放行 `./bin/bsim`。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="denies escaping bash workdir" tests/hitl/egress.spec.mjs` -> `actual: undefined !== 'deny'`
- 后绿: 同一命令 -> pass (`tests/hitl/egress.spec.mjs`, 14/14 pass)
- 变异: `pnpm backlog:prove-red BUG-486-egress-shell-ignores-bash-workdir`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/hitl/egress.mjs
+++ b/packages/bizsim-pack/src/hitl/egress.mjs
@@ -54,14 +54,6 @@ export function shellEgressDecision(runDir, toolName, args = {}) {
   const blocked = restrictedSourceOf(runDir);
   if (!blocked) return null;
   const label = `${blocked.source_id ?? 'a source'} is ${blocked.sensitivity}`;
-  if (args?.workdir !== undefined && args?.workdir !== null && args?.workdir !== '') {
-    const resolvedWorkdir = typeof args.workdir === 'string'
-      ? canonicalPath(path.resolve(runDir, args.workdir))
-      : null;
-    if (!resolvedWorkdir || resolvedWorkdir !== canonicalPath(runDir)) {
-      return { kind: 'deny', reason: `shell access denied: ${label}; shell workdir escapes run directory` };
-    }
-  }
   const command = typeof args?.command === 'string' ? args.command.trim() : '';
   if (SHELL_CHAIN.test(command)) {
     return { kind: 'deny', reason: `shell access denied: ${label}; shell chaining or substitution is not allowed` };
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-egress-fence-containment/`
- `packages/bizsim-pack/src/hitl/egress.mjs` (`shellEgressDecision`)
- `tests/hitl/egress.spec.mjs`
