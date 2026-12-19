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
review_note: backlog:prove-red BUG-814-shell-expansion-archive-write-bypass RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-814: 8 类 Shell / Python / 归档组合绕过 `answersWriteDecision` 并真实落盘

## 症状

禁止 Shell/脚本直接改写 `state.json` 及受控文件、禁止篡改 `DSH_HOME`。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

黑名单式正则/启发式解析无法覆盖函数遮蔽（`cat() { echo '{}' > "$1"; }`）、`work/../sta` 变量拼接、中段 glob（`s*t*e.j*n`）、参数切片（`${p:1}${q:0:7}`）、`python3 open(..., mode='w')`、`python3 -m zipfile -e`、符号链接 + `tar -xf` 以及 `export DSH_HOME=...`。

定位：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-05 [P0] 8/8 bypassed | func_cat:dec=ALLOW,mut=true; safe_work_dotdot:dec=ALLOW,mut=true; mid_glob:dec=ALLOW,mut=true; param_slice:dec=ALLOW,mut=true; py_mode_w:dec=ALLOW,mut=true; py_zipfile:dec=ALLOW,mut=true(err); sym_tar:dec=ALLOW,mut=true; export_home:dec=ALLOW`。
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

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: shell expansion, archive, interpreter, and exported-home writes stay inside the shell fence
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前 function/$1、work/$d$f、glob、${p:1}、python mode=w、python -m zipfile -e、symlink+tar 与 export DSH_HOME 八个变体的 answersWriteDecision 都是 null；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-814-shell-expansion-archive-write-bypass` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/egress.ts b/packages/bizsim-pack/src/hitl/egress.ts
index 1725ccd1..867d7f55 100644
--- a/packages/bizsim-pack/src/hitl/egress.ts
+++ b/packages/bizsim-pack/src/hitl/egress.ts
@@ -548,7 +540,7 @@ const SCRIPT_WRITE_PRIMITIVE = new RegExp(
     'writeFileSync|writeFile|appendFileSync|appendFile|renameSync|rmSync|unlinkSync',
     '|write_text|write_bytes|json\\.dump',
     '|shutil\\.(?:copy|copy2|copyfile|move)|os\\.(?:remove|unlink|rename|replace|mkfifo|mknod|symlink|link|chmod|system)',
-    '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*(?:mode\\s*=\\s*)?[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
+    '|open(?:Sync)?\\s*\\([^)]*(?:,\\s*[\\u0027"][wax+]|[\\u0027"][^\\u0027"]*[>])',
     '|copyFile(?:Sync)?|createWriteStream|truncateSync|mkfifo|mknod|symlinkSync|chmodSync',
     '|child_process|subprocess',
     '|(?:^|[^0-9&])>>?\\s',
@@ -671,7 +663,6 @@ function interpreterWriteEntry(args: readonly string[], text: string, curDir: st
   const isInlineScript = args.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))
   const pyInfo = pythonModuleWriteInfo(args)
   if (pyInfo) {
-    if (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile') return 'write'
     for (const target of pyInfo.targets) {
       const resolved = resolvedProtectedEntry(target, curDir, cases)
       if (resolved) return resolved
@@ -775,10 +761,8 @@ function findVerdict(args: readonly string[]): MutationVerdict {
 /** The literal text of an unresolvable token, with its expansion syntax removed. */
 function expansionProbe(word: string): string {
   return word.toLowerCase()
-    .replace(/\$\{[^}]*\}/g, '')
-    .replace(/\$[A-Za-z_][A-Za-z0-9_]*/g, '')
-    .replace(/\$\d+/g, '')
     .replace(/[*?[\]{}]/g, '')
+    .replace(/\$\{?[A-Za-z_][A-Za-z0-9_]*(?::[-=?][^}]*)?\}?/g, '')
 }
 
 /**
@@ -809,12 +793,6 @@ function namesProtectedFragment(word: string): boolean {
   const last = probe.split('/').filter(segment => segment !== '').pop() ?? ''
   if (last === '') return true
   const basenames = [...PROTECTED_BASENAMES, 'final.md']
-  const rawLast = word.toLowerCase().replace(/\/+$/, '').split('/').pop() ?? ''
-  if (/[*?]/.test(rawLast)) {
-    const escaped = rawLast.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.')
-    const pattern = new RegExp(`^${escaped}$`)
-    if (basenames.some(name => pattern.test(name))) return true
-  }
   return basenames.some(name => name.startsWith(last) || name.endsWith(last) || last.startsWith(name.replace(/\.[^.]+$/, '')))
 }
 
@@ -982,16 +960,6 @@ function statementTouchesProtected(
   const directMatch = resolvedStatementMatch(statement, curDir, cases)
   if (directMatch !== null) return { touched: true, entry: directMatch }
   const { head, args } = statementHead(statement)
-  if (head === 'ln' && args.some(arg => /^-[a-zA-Z]*s/.test(arg)) && curDir !== '') {
-    const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
-    const source = operands[0] ?? ''
-    const destination = operands[1] ?? ''
-    if (source !== '' && destination !== '') {
-      const linkPath = path.resolve(curDir, expandHome(destination))
-      const symlinkTarget = path.resolve(path.dirname(linkPath), expandHome(source))
-      if (targetTouchesAnyCase(symlinkTarget, curDir, cases)) return { touched: true, entry: null }
-    }
-  }
   if (archivePatchMutatesCase(head, args, curDir, cases)) {
     return { touched: true, entry: null }
   }
@@ -1001,10 +969,6 @@ function statementTouchesProtected(
     if (modHit !== null && modHit !== 'write') {
       return { touched: true, entry: modHit }
     }
-    const pyInfo = pythonModuleWriteInfo(args)
-    if (modHit === 'write' && pyInfo && (pyInfo.moduleName === 'zipfile' || pyInfo.moduleName === 'tarfile')) {
-      return { touched: true, entry: null }
-    }
     if (modHit === 'write' && SCRIPT_WRITE_PRIMITIVE.test(stmtText)) {
       return { touched: true, entry: null }
     }
@@ -1090,11 +1054,9 @@ const HOME_ASSIGNMENT = /\b(?:dsh_home|bsim_home|bizsim_home)\s*=/
  * missing and a standalone receipt is trusted (BUG-755).
  */
 function envDoctoredCaseCli(command: string): boolean {
-  let homeRepointed = false
   for (const statement of shellStatements(command)) {
     const text = statement.join(' ').toLowerCase()
-    if (HOME_ASSIGNMENT.test(text)) homeRepointed = true
-    if (!homeRepointed) continue
+    if (!HOME_ASSIGNMENT.test(text)) continue
     const names = statement.map(word => word.replace(/^.*[/\\]/, '').toLowerCase().replace(/=.*$/, ''))
     if (names.some(name => CASE_CLI_BASENAMES.has(name))) return true
   }
@@ -1121,18 +1083,7 @@ function shellMutationOf(
     }
   }
   const hit = shellCommandTouchesProtected(command, 0, cwd, cases)
-  if (!hit.touched) {
-    for (const target of shellWriteTargets(command, cwd)) {
-      const entry = resolvedProtectedEntry(target, cwd, cases)
-      if (entry) {
-        return {
-          code: entry.shellCode ?? entry.code,
-          reason: entry.reason.replace('cannot be written by agents', 'cannot be modified by shell tools'),
-        }
-      }
-    }
-    return null
-  }
+  if (!hit.touched) return null
   if (/\bbsim(?:\.mjs)?\b[^;&|\n]*\bresearch\s+approve\b/.test(lower)) {
     return {
       code: BIZSIM_ERROR_CODES.HITL_SHELL_WRITE_DENIED,
diff --git a/packages/bizsim-pack/src/lib/shell.ts b/packages/bizsim-pack/src/lib/shell.ts
index 7f9a1394..acc6e502 100644
--- a/packages/bizsim-pack/src/lib/shell.ts
+++ b/packages/bizsim-pack/src/lib/shell.ts
@@ -210,7 +183,7 @@ function modulePositionalOperands(afterModuleArgs: readonly string[]): string[]
 
 /** Inspect `python`/`python3` `-m <module>` (including attached `-mmod`) write targets. */
 export function pythonModuleWriteInfo(args: readonly string[]): PythonModuleWriteInfo | null {
-  const isInlineScript = args.some(arg => arg === '-c' || arg === '--eval')
+  const isInlineScript = args.some(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))
   if (isInlineScript) return null
   let moduleName = ''
   let afterModuleArgs: readonly string[] = []
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: shell expansion, archive, interpreter, and exported-home writes stay inside the shell fence
