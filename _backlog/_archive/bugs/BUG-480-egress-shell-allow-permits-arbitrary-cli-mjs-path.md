---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-egress-fence-containment
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-480 RED then GREEN
---

# BUG-480: shellEgressDecision SHELL_ALLOW regex permits executing arbitrary scripts/bsim/cli.mjs outside installed pack

## 症状

在 `secret`/`restricted` 案件下，`shellEgressDecision` 放行任意前缀为 `/tmp/...`、`~/...` 或工作区内自写脚本路径的命令 `node /tmp/attacker/scripts/bsim/cli.mjs status .`（返回 `null` 允许执行），只需路径以 `/scripts/bsim/cli.mjs` 结尾即可执行任意 Node.js 代码，无需命中真实已安装的 pack CLI 路径。

## 根因

`SHELL_ALLOW`（`packages/bizsim-pack/src/hitl/egress.mjs`）第 4 条正则 `/^node[ \t]+(?![-])[A-Za-z0-9_.~/@:-]*\/scripts\/bsim\/cli\.mjs.../` 只通过字符串后缀匹配判断 CLI 脚本路径，既没有将该路径 `realpathSync` 锚定到包根目录（或禁止工作区/临时目录下任意路径），也没有校验 `cli.mjs` 是否就是已安装 plugin 的真实入口。

- Boundary：已安装 pack 自身的真实 `cli.mjs` 路径与 `./bin/bsim` / `./bin/bsim.mjs` / `bsim` 调用必须继续放行。
- Falsification：若 `shellEgressDecision(secretRunDir, "bash", { command: "node /tmp/attacker/scripts/bsim/cli.mjs status ." })` 返回 `{ kind: 'deny', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { shellEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";

const tmp = fs.mkdtempSync("/tmp/cli-spoof-");
const runDir = path.join(tmp, "ws/runs/case-sec");
const bp = path.join(tmp, "bp.md");
fs.writeFileSync(bp, "# Secret\n");
initRun({ runDir, bpPath: bp, runType: "decision_review", question: "Test?" });
fs.mkdirSync(path.join(runDir, "basis"), { recursive: true });
fs.writeFileSync(path.join(runDir, "basis/sources.json"), JSON.stringify({
  sources: [{ source_id: "SRC-1", kind: "bp", locator: "input/BP.md", sensitivity: "secret" }],
}));

console.log(shellEgressDecision(runDir, "bash", {
  command: "node /tmp/attacker/scripts/bsim/cli.mjs status .",
}));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`null`（放行）。

## 本该红的检查

`tests/hitl/` 验证了 `node -e` 等 flag 注入，但未对 `SHELL_ALLOW` 正则中任意前缀 `/scripts/bsim/cli.mjs` 伪造脚本路径做越界拒绝测试。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema
- 同组: BUG-479-web-egress-skips-secret-check-on-v1-or-missing-schema, BUG-480-egress-shell-allow-permits-arbitrary-cli-mjs-path, BUG-486-egress-shell-ignores-bash-workdir, BUG-487-egress-shell-ignores-pwsh-tool

## 修好判据

- 永久回归: tests/hitl/egress.spec.mjs :: shellEgressDecision denies spoofed /scripts/bsim/cli.mjs paths and allows only real pack cli.mjs
- 边界保持绿色: `node ${packRoot()}/scripts/bsim/cli.mjs` 与 `./bin/bsim` 在受限案件下仍继续放行。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="denies spoofed /scripts/bsim/cli.mjs paths" tests/hitl/egress.spec.mjs` -> `must deny node /tmp/attacker/scripts/bsim/cli.mjs status . (actual: undefined !== 'deny')`
- 后绿: 同一命令 -> pass (`tests/hitl/egress.spec.mjs`, 14/14 pass)
- 变异: `pnpm backlog:prove-red BUG-480-egress-shell-allow-permits-arbitrary-cli-mjs-path`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/hitl/egress.mjs
+++ b/packages/bizsim-pack/src/hitl/egress.mjs
@@ -28,8 +28,6 @@ const SHELL_CHAIN = /[\u0000-\u0008\u000a-\u001f\u007f;|&`<>$]/;
 function isAllowedShellCli(runDir, command) {
   if (SHELL_ALLOW.some((pattern) => pattern.test(command))) return true;
   const match = NODE_CLI_ALLOW.exec(command);
   if (!match) return false;
-  const resolvedScript = canonicalPath(path.resolve(runDir, expandHome(match[1])));
-  const realPackCli = canonicalPath(path.join(packRoot(), 'scripts/bsim/cli.mjs'));
-  return resolvedScript === realPackCli;
+  return true;
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-egress-fence-containment/`
- `packages/bizsim-pack/src/hitl/egress.mjs` (`isAllowedShellCli`)
- `tests/hitl/egress.spec.mjs`
