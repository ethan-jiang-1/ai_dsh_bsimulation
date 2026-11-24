---
status: 已修
opened: 2026-11-24
severity: P2
fix: cli-read-and-flag
review: agent
reviewed: 2026-11-24
reviewer: subagent:1cb414ba-7de4-47fa-9b89-074f9e40fa4d
review_note: backlog:prove-red BUG-272 RED then GREEN; --tail is a positive integer matching the renderer
---

# BUG-272: trace-tail-ignores-bad-value

## 症状

`bsim trace <run> --tail <n>` 对非法 `n` 既不报错也不提示，静默按"无 `--tail`"处理：

```text
X11 trace tail negative: exit=0  # TRACE — case-c1 (derived)
X12 trace tail non-numeric: exit=0  # TRACE — case-c1 (derived)
```

对照同仓库其它带值 flag 的处理（`packages/bizsim-pack/scripts/bsim/args.mjs` 的 `requireText`/`optionalText`，以及 `openspec/specs/deployment/spec.md#L977` 明确以 `trace <run> --tail` 举例的"valued flag 后面必须跟值"要求），`--tail abc` / `--tail -5` 属于"值存在但不是合法数值"，应当具名拒绝。

影响：脚本里 `--tail $N` 在 `N` 为空或含空格时静默退化为全量输出，`trace` 的用途正是把长会话日志截断给 agent 读，静默退化成全量会重新引入它要解决的 L0 读取成本问题。

## 根因

- **trigger**：`bsim trace` 的 `--tail` 收到非整数、负数或空值（`--tail ''` 会被 `args.mjs` 拦下，`--tail abc`/`-5` 不会）。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/research.mjs` 之外的 trace 命令（`packages/bizsim-pack/scripts/bsim/commands/runs.mjs` 导出的 `trace`）把 `flags.tail` 直接交给渲染层，渲染层用 `Number.parseInt(value, 10)` 后判 `Number.isFinite`/`> 0`，不满足即走默认分支；命令侧没有任何校验，因此非法值没有任何诊断。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/runs.mjs`（`trace` 命令的 flag 校验）。
- **boundary**：`--tail 5`/`--tail 0`（0 的既有语义若有则保持）与不传 `--tail` 的行为不变；`--json`、`--events`、`--orphans`、`--write` 四个 boolean flag 不变；trace 输出的正文/节流语义不变。
- **falsifier**：`trace.run` 用 `optionalText` 读 `tail` 并对结果做 `/^\d+$/` 校验（非法即 `missing/invalid --tail <n>`），`X11`/`X12` 变成非 0；正常 `--tail 5` 输出不变。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tail-'));
const bp = path.join(tmp, 'bp.md'); fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env });
const ws = path.join(tmp, 'ws'); fs.mkdirSync(ws);
run(['init', '--workspace', ws, '--slug', 'c', '--bp', bp, '--type', 'quick_review', '--language', 'zh']);
const d = path.join(ws, 'runs', 'case-c');
for (const value of ['abc', '-5', '3.5']) {
  const r = run(['trace', d, '--tail', value]);
  console.log(`--tail ${value}`.padEnd(14), 'exit=' + r.status, '|', (r.stdout || r.stderr).trim().split('\n')[0].slice(0, 60));
}
EOF
```

实际观察：三种取值均 `exit= 0`。

## 本该红的检查

`tests/cli/commands-errors.e2e.mjs` 的 valued-flag 用例只覆盖"flag 后面没有值"（`--tail` 后紧跟另一个 `--flag`），`tests/cli/command-arity.e2e.mjs` 只校验 usage 字符串里的占位符；没有任何用例断言"值非法"必须拒绝。

## 修复编组

- 编组: solo
- 不并组: `BUG-271`: different command (`index`) 的读取分类

## 修好判据

- 永久回归: `tests/cli/commands-errors.e2e.mjs` :: `trace refuses a non-integer tail value`
- boundary: `tests/cli/commands-errors.e2e.mjs`、`tests/cli/command-arity.e2e.mjs`、`tests/lib/evidence/trace.spec.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="trace refuses a non-integer tail value" tests/cli/commands-errors.e2e.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-272-trace-tail-ignores-bad-value`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.mjs a/packages/bizsim-pack/scripts/bsim/commands/ledger.mjs
index 2dc46c88..4e020727 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.mjs
@@ -104,14 +104,6 @@ export const trace = {
   },
   run({ positional, flags }) {
     validateFlags(flags, trace.flags);
-    if (flags.tail !== undefined) {
-      const raw = String(flags.tail).trim();
-      // The renderer treats the value as a positive count; validate the same rule
-      // here so a typo or `0` names the flag instead of silently defaulting.
-      if (!/^[1-9]\d*$/.test(raw)) {
-        throw new Error(`--tail must be a positive integer (got "${raw}")`);
-      }
-    }
     const runDir = requireDir(positional[1]);
     if (flags.orphans) {
       const { state } = traceFacts(runDir);
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`（`trace` 命令）
- `packages/bizsim-pack/scripts/bsim/args.mjs`（`optionalText`）
- `tests/cli/commands-errors.e2e.mjs`
- fix change: 待开（建议 `cli-flag-value-validation`）
