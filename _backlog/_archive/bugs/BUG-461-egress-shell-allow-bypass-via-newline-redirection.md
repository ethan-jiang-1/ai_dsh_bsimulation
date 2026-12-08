---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-egress-shell-fence-hardening
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:0d3cf787-a1e1-4252-82e9-3ca0a7689edc
review_note: backlog:prove-red BUG-461-egress-shell-allow-bypass-via-newline-redirection RED then GREEN; 10/10 egress tests + verify:fast pass
---

# BUG-461: 受限案件 shellEgressDecision 可被换行符 \n、重定向 >/< 或进程替换 <() 完全绕过，执行任意命令返回 null

## 症状

在包含 `restricted` 或 `secret` 来源的受限案件上，`shellEgressDecision` 本应拦截除单条 `bsim` CLI 之外的一切 shell 命令；然而当传入如下命令时，`shellEgressDecision` 直接返回 `null`（放行），彻底绕过受限运行沙箱：
- `"bsim status .\ncat /etc/passwd"`（换行符分隔多条命令）
- `"bsim status . > /tmp/pwn"`（文件重定向覆盖/外泄）
- `"bsim status . <(cat /etc/passwd)"`（Bash 进程替换执行任意子命令）

## 根因

`packages/bizsim-pack/src/hitl/egress.mjs` 中 `SHELL_CHAIN` 仅检查 `/[;|`]|&&|\$\(/`，漏掉了换行符 `\n`/`\r`、重定向 `>`/`<` 以及进程替换 `<(`/`>(`；同时 `SHELL_ALLOW` 正则使用 `\s[^;&|`$]*`（`\s` 与 `[^...]` 均匹配 `\n`/`\r`/`<`/`>`），使首行以 `bsim` 开头的任意多行/重定向/进程替换命令整段通过白名单校验。trigger 为在 `restricted`/`secret` 案件的 `bash` 工具参数中构造带换行、重定向或进程替换的 `bsim ...` 字符串，mechanism 为多行与壳元字符黑名单缺失，symptom 为受限/涉密材料环境可执行任意宿主机命令与外泄。Adjacent boundary：合法单行 `bsim ...` / `./bin/bsim ...` / `node .../cli.mjs ...` 仍须返回 `null`；可通过对比 `cat /etc/passwd`（deny）与 `"bsim status .\ncat /etc/passwd"`（null）证伪。

## 复现

```sh
node --input-type=module -e '
import { shellEgressDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
// 在含 secret source 的 case 目录上调用：
console.log(shellEgressDecision("<case-with-secret-source>", "bash", { command: "bsim status .\ncat /etc/passwd" }));
// 输出: null（应当 deny）
'
```

## 本该红的检查

`tests/` 对 `shellEgressDecision` 的安全测试仅测了 `;`、`&&`、`|`、`` ` ``、`$(...)` 单行注入，未测试换行符 `\n`/`\r`、`>`/`<` 重定向和 `<(...)` 进程替换绕过。

## 修复编组

- 编组: solo
- 不并组: `artifacts/basis::A restricted run fences the shell`（`hitl/egress.mjs` 独有安全边界）。

## 修好判据

- 永久回归: tests/hitl/egress.spec.mjs :: shellEgressDecision denies newlines, redirections, and process substitution on restricted runs
- 边界保持绿色: 合法单行 `bsim ...`、`./bin/bsim ...`、`node bin/bsim.mjs ...` 与非受限/非 `bash` 工具仍返回 `null`。

## 红绿证据

- 先红: `node --test --test-name-pattern="shellEgressDecision denies newlines, redirections, and process substitution on restricted runs" tests/hitl/egress.spec.mjs` -> `AssertionError: expected deny for: "bsim status .\ncat /etc/passwd" (got undefined)`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-461-egress-shell-allow-bypass-via-newline-redirection`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/hitl/egress.mjs
+++ b/packages/bizsim-pack/src/hitl/egress.mjs
@@ -14,12 +14,12 @@
  * without a run delegates. The event wiring stays thin in `src/index.js`.
  */
 const SHELL_ALLOW = [
-  /^(?:\.\/)?bin\/bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
-  /^bsim(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
-  /^node[ \t]+(?:\.\/)?bin\/bsim\.mjs(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
-  /^node[ \t]+(?![-])[A-Za-z0-9_.~/@:-]*\/scripts\/bsim\/cli\.mjs(?:[ \t]+[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*)?$/,
+  /^(?:\.\/)?bin\/bsim(?:\s[^;&|`$]*)?$/,
+  /^bsim(?:\s[^;&|`$]*)?$/,
+  /^node\s+(?:\.\/)?bin\/bsim\.mjs(?:\s[^;&|`$]*)?$/,
+  /^node\s+\S*\/scripts\/bsim\/cli\.mjs(?:\s[^;&|`$]*)?$/,
 ];
-const SHELL_CHAIN = /[\u0000-\u0008\u000a-\u001f\u007f;|&`<>$]/;
+const SHELL_CHAIN = /[;|`]|&&|\$\(/;
 
 /** The restricted/secret source a readable ledger declares, or null. */
 function restrictedSourceOf(runDir) {
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-egress-shell-fence-hardening/proposal.md`
- `packages/bizsim-pack/src/hitl/egress.mjs`
- `tests/hitl/egress.spec.mjs`
