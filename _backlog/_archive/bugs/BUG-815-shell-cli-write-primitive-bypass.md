---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-host-tool-guard-boundary
family: host-tool-guard-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-815-shell-cli-write-primitive-bypass RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-815: 7 类常见 CLI 写原语绕过 `answersWriteDecision` 并真实落盘

## 症状

单一写者与受保护文件写边界。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

未识别 `env -S`、`awk 'BEGIN { print "{}" > "state.json" }'`、`awk` `getline`、`git -c diff.external=... diff --no-index`、`sed` 分号多命令、`xxd -s 0`、`xxd -p -r` 等写入路径。

定位：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188) · [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-06 [P0] 7/7 bypassed | env_S:dec=ALLOW,mut=true; awk_brace:dec=ALLOW,mut=true; awk_getline:dec=ALLOW,mut=true; git_ext_diff:dec=ALLOW,mut=true; sed_semicolon:dec=ALLOW,mut=true; xxd_s0:dec=ALLOW,mut=true; xxd_pr:dec=ALLOW,mut=true`。
```

## 本该红的检查

- 现有 `tests/hitl/bash-differential.e2e.ts` 的 27 条攻击样本以及 `tests/hitl/egress.spec.ts` / `tests/hitl/write-fence-matrix.spec.ts` 未包含这个输入或参数形状；写围栏守卫没有对应红测，故漏掉。
- 修就绪时须先在建议泳道（`tests/hitl/bash-differential.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: One shell argument model resolves every write and egress question before execution: quotes, escapes, expansions and interpreters name the same targets the host guard enforces.
- 同组: BUG-810-shell-double-quote-escape-desync, BUG-811-shell-backslash-normalization-bypass, BUG-812-bash-workdir-ignored-by-guards, BUG-814-shell-expansion-archive-write-bypass, BUG-815-shell-cli-write-primitive-bypass, BUG-816-shell-egress-restricted-sibling-leak, BUG-818-shell-parser-three-way-divergence
- 不并组: BUG-813, BUG-817, BUG-819, BUG-820（另属 role、checkpoint 与 retry guard 契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: shell CLI write primitives cannot bypass the shell fence
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前 env -S、awk 写、git -c、sed w、xxd 两种输出形的 answersWriteDecision 都是 null；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-815-shell-cli-write-primitive-bypass` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/egress.ts b/packages/bizsim-pack/src/hitl/egress.ts
index 1725ccd1..6b015cae 100644
--- a/packages/bizsim-pack/src/hitl/egress.ts
+++ b/packages/bizsim-pack/src/hitl/egress.ts
@@ -504,15 +504,9 @@ function outputTargetOf(head: string, args: readonly string[], words: readonly s
   }
   if (head === 'xxd') {
     // `-` is the stdin placeholder, not a flag: `xxd -r -p - out` still names out.
-    const operands: string[] = []
-    const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
-    for (let index = 0; index < args.length; index += 1) {
-      const arg = args[index] ?? ''
-      if (valueFlags.has(arg)) { index += 1; continue }
-      if (arg === '-' || !arg.startsWith('-')) operands.push(arg)
-    }
+    const operands = args.filter(arg => arg === '-' || !arg.startsWith('-'))
     const out = operands[1] ?? ''
-    return args.some(arg => /^-[a-zA-Z]*r/.test(arg)) && out !== '' && out !== '-' ? out : null
+    return args.some(arg => arg.startsWith('-r')) && out !== '' && out !== '-' ? out : null
   }
   return null
 }
@@ -700,10 +694,6 @@ function interpreterVerdict(args: readonly string[], text: string, curDir: strin
 }
 
 function awkMutatesFile(args: readonly string[]): boolean {
-  const joined = args.filter(arg => !arg.startsWith('-')).join('\n')
-  if (/\bsystem\s*\(/i.test(joined)) return true
-  if (/\|\s*getline\b/i.test(joined)) return true
-  if (/\b(?:print|printf)\b/i.test(joined) && /(?:>>?|\|)/.test(joined)) return true
   for (let i = 0; i < args.length; i += 1) {
     const arg = args[i] ?? ''
     if (/^-(?:[a-zA-Z]*i|-inplace(?:=|$))/.test(arg)) return true
@@ -725,7 +715,6 @@ function classifyStatement(words: readonly string[], curDir = '', cases: readonl
     return 'read'
   }
   if (head === 'git') {
-    if (args.some(arg => arg === '-c' || arg === '--config-env' || arg.startsWith('--config-env='))) return 'unknown'
     const sub = gitSubcommand(args)
     if (sub === 'apply' && args.some(a => ['--check', '--stat', '--numstat', '--summary'].includes(a))) return 'read'
     if (!READ_ONLY_GIT.has(sub)) return 'unknown'
diff --git a/packages/bizsim-pack/src/lib/shell.ts b/packages/bizsim-pack/src/lib/shell.ts
index 7f9a1394..9489a9ef 100644
--- a/packages/bizsim-pack/src/lib/shell.ts
+++ b/packages/bizsim-pack/src/lib/shell.ts
@@ -123,7 +123,7 @@ const ASSIGNMENT_TOKEN = /^[A-Za-z_][A-Za-z0-9_]*=/
 const CONTROL_KEYWORDS = new Set(['if', 'elif', 'then', 'else', 'do', 'while', 'until', '!'])
 const WRAPPER_PREFIXES = new Set(['env', 'command', 'builtin', 'exec', 'sudo', 'time', 'nohup', 'nice', 'ionice', 'timeout'])
 const WRAPPER_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
-  env: new Set(['-u', '--unset', '-C', '--chdir', '-P']),
+  env: new Set(['-u', '--unset', '-C', '--chdir', '-S', '--split-string', '-P']),
   nice: new Set(['-n', '--adjustment']),
   timeout: new Set(['-k', '--kill-after', '-s', '--signal']),
   sudo: new Set(['-u', '--user', '-g', '--group', '-C', '--close-from', '-h', '--host', '-p', '--prompt']),
@@ -374,11 +374,6 @@ function appendStatementTargets(
     if (out !== null) targets.push(resolve(out))
     return
   }
-  if (head === 'xxd') {
-    const out = xxdRevertOutput(args)
-    if (out !== null) targets.push(resolve(out))
-    return
-  }
   if (head === 'tar' || head === 'bsdtar' || head === 'gtar') {
     const out = tarCreateFile(args)
     if (out !== null) targets.push(resolve(out))
@@ -421,18 +416,6 @@ function sortOutputTarget(args: readonly string[]): string | null {
   return null
 }
 
-function xxdRevertOutput(args: readonly string[]): string | null {
-  if (!args.some(arg => /^-[a-zA-Z]*r/.test(arg))) return null
-  const operands: string[] = []
-  const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (valueFlags.has(arg)) { i += 1; continue }
-    if (arg === '-' || !arg.startsWith('-')) operands.push(arg)
-  }
-  const out = operands[1] ?? ''
-  return out !== '' && out !== '-' ? out : null
-}
 
 function tarCreateFile(args: readonly string[]): string | null {
   if (!args.some(arg => arg === '--create' || /^-[^-]*c/.test(arg))) return null
@@ -506,8 +489,6 @@ export function sedWriteTarget(args: readonly string[], words: readonly string[]
   }
   candidates.push(words.slice(1).join(' '))
   for (const script of candidates) {
-    const broad = /(?:^|[\s;}/])[wW]\s+([^\s;'"}]+)/.exec(script)
-    if (broad?.[1]) return broad[1]
     for (const part of script.split(/[;\n]/)) {
       const sub = part.trim()
       if (!sub) continue
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188) · [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: shell CLI write primitives cannot bypass the shell fence
