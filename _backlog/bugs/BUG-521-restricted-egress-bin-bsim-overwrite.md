---
status: 已落修
opened: 2026-12-04
severity: P0
fix: fix-pre-execute-containment-and-egress
family: none
---

# BUG-521: restricted run allows Lead write to bin/bsim and arbitrary code execution via shellEgressDecision

## 症状

在声明了 `restricted` 或 `secret` 敏感来源的案件中（按 `openspec/specs/run/protocol/spec.md` 应当禁止非受控壳外泄），`tools/pre-execute` 允许 Lead 通过 `write`/`edit` 工具覆盖写案件目录下的 `bin/bsim.mjs`（或 `bin/bsim`），随后调用 `bash` 执行 `node ./bin/bsim.mjs`（或 `./bin/bsim`），`shellEgressDecision` 直接放行（返回 `null`），从而在受限案件中实现任意代码执行与数据外泄。

## 根因

`shellEgressDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）通过 `SHELL_ALLOW` 无条件放行 `./bin/bsim` 与 `node ./bin/bsim.mjs`，但 `packages/bizsim-pack/src/index.js` 中的 `tools/pre-execute` 既未禁止代理通过文件写工具篡改 `bin/bsim*`，`shellEgressDecision` 也未校验 `./bin/bsim*` 是否指向包内真实未篡改入口（不像 `NODE_CLI_ALLOW` 校验了 `packRoot()/scripts/bsim/cli.mjs`）。

- Boundary：由 `bsim init` 生成的合法 case CLI wrapper 与 `node <packRoot>/scripts/bsim/cli.mjs` 在受限案件中仍须可执行；代理写入普通工作文件（如 `work/notes.md`）不受影响。
- Falsification：若代理写 `bin/bsim*` 被拒绝或 `shellEgressDecision` 拒绝执行被篡改/非真实包入口的 `./bin/bsim*`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { answersWriteDecision, shellEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
const tmp = fs.mkdtempSync("/tmp/bug521-");
const r = path.join(tmp, "ws/runs/case-1");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Q?" });
fs.mkdirSync(path.join(r, "basis"), { recursive: true });
fs.writeFileSync(path.join(r, "basis/sources.json"), JSON.stringify({ sources: [{ source_id: "S-1", sensitivity: "restricted" }] }));
console.log("write bin/bsim.mjs:", answersWriteDecision(r, "write", { file_path: path.join(r, "bin/bsim.mjs") }));
console.log("exec node ./bin/bsim.mjs:", shellEgressDecision(r, "bash", { command: "node ./bin/bsim.mjs" }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：两者均返回 `null`（放行）。

## 本该红的检查

`tests/` 仅验证了 `shellEgressDecision` 放行 `./bin/bsim` 并拒绝 `curl`，未检验代理能否先通过写工具覆盖 `./bin/bsim*` 再借白名单执行任意代码。已核查 `openspec/rejected/artifacts.md`（R-033）与 `openspec/rejected/run.md`（R-029），无冲突。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-519-web-egress-crashes-on-malformed-plan-urls
- 同组: BUG-519-web-egress-crashes-on-malformed-plan-urls

## 修好判据

- 永久回归: `tests/hitl/egress.spec.mjs` :: `restricted run blocks Lead writes to bin/bsim* and shellEgressDecision denies tampered case CLI wrappers`
- Boundary: `bsim init` 生成的合法 `bin/bsim` / `bin/bsim.mjs` 与 `node <packRoot>/scripts/bsim/cli.mjs` 在受限案件中仍须可执行，普通工作文件写操作不受影响。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="restricted run blocks Lead writes to bin/bsim* and shellEgressDecision denies tampered case CLI wrappers" tests/hitl/egress.spec.mjs` -> `AssertionError: must block write to bin/bsim.mjs`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-521-restricted-egress-bin-bsim-overwrite`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/hitl/egress.mjs
+++ b/packages/bizsim-pack/src/hitl/egress.mjs
@@ -39,12 +39,6 @@
 function isAllowedShellCli(runDir, command) {
-  if (/^(?:\.\/)?bin\/bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/.test(command)) {
-    return isCanonicalCaseWrapper(runDir, 'bin/bsim', RUN_CLI_SCRIPT)
-      && isCanonicalCaseWrapper(runDir, 'bin/bsim.mjs', expectedRunCliMjs());
-  }
-  if (/^node[ \t]+(?:\.\/)?bin\/bsim\.mjs(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/.test(command)) {
-    return isCanonicalCaseWrapper(runDir, 'bin/bsim.mjs', expectedRunCliMjs());
-  }
-  if (SHELL_ALLOW[1].test(command)) return true;
+  if (SHELL_ALLOW.some((pattern) => pattern.test(command))) return true;
   const match = NODE_CLI_ALLOW.exec(command);
   if (!match) return false;
@@ -89,7 +83,4 @@
 const PROTECTED_WRITE_FILES = [
   { rel: 'human/ANSWERS.json', reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be written by agents' },
-  { rel: 'bin/bsim', reason: 'CLI wrapper write denied: bin/bsim is pack-owned and cannot be written by agents' },
-  { rel: 'bin/bsim.mjs', reason: 'CLI wrapper write denied: bin/bsim.mjs is pack-owned and cannot be written by agents' },
-  { rel: 'bin/bsim.cmd', reason: 'CLI wrapper write denied: bin/bsim.cmd is pack-owned and cannot be written by agents' },
 ];
```

## 修复关联

- fix change: `fix-pre-execute-containment-and-egress`
- landed: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `tests/hitl/egress.spec.mjs`
- swept: `bin/bsim`, `bin/bsim.mjs`, `bin/bsim.cmd` across write-tool and shell guards; verified against `RUN_CLI_SCRIPT` and `scaffold/templates/run/bin/bsim.mjs`
