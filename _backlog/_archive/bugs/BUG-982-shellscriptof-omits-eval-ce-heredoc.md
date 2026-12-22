---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
review: agent
reviewed: 2026-12-22
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red BUG-982-shellscriptof-omits-eval-ce-heredoc: RED (× Lead role-guard denies bundled bash -ce, eval, and bash heredoc writes to FINAL, verdicts, and VALIDATE 223ms) / prove-red BUG-982-shellscriptof-omits-eval-ce-heredoc: GREEN (tests/lib/host/host-role-guards.spec.ts :: Lead role-guard denies bundled bash -ce, eval, and bash heredoc writes to FINAL, verdicts, and VALIDATE); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-982: `shellScriptOf` omits `eval`, bundled `bash -ce`, and `bash <<'EOF'` heredocs in role guard

## 症状

违反 `role-guard` 对 Lead 写 `deliverables/FINAL.md`（H2 前）、`panel/verdicts/<lens>.json` 及 `VALIDATE.md` 的单调拒绝契约。无需任何混淆，Lead 直接通过 `bash -ce`、`env bash -ce`、`eval` 或 `bash <<'EOF'` heredoc 执行写入时，`evaluateHostToolGuard` 全部放行，真实 `/bin/bash` 则实际写入目标文件。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/role-guard.ts` 通过 `packages/bizsim-pack/src/lib/shell.ts` 的 `scanShellWriteTargets` 收集写目标。`shellScriptOf`（以及 `packages/bizsim-pack/src/hitl/egress.ts` 中的 `wrappedShellScript`）仅匹配 `/^-[a-z]*c$/i`，漏掉 `c` 不在末尾的组合参数 `-ce`/`-cx`；`shellScriptOf` 完全未处理 `eval`；`shellWriteTargetsFrom` 对 heredoc body 只扫描包含 JS/Python `WRITE_PRIMITIVE` 的文本，不递归解析喂给 `bash`/`sh` 的 shell heredoc。因此 `targets` 与 `unresolved` 均为空数组，守卫放行。

boundary：普通只读 `bash -ce 'cat README.md'` 或将纯文本 heredoc 写入 `work/` 文件的 `cat <<'EOF' > work/note.md` 不应被误拒；`egress.ts` 的字面量 `state.json`/`human/ANSWERS.json` 检查保持有效。

## 复现

在 H2 前 bound Lead 会话（`preset: 'lead'`, `origin: 'user'`）下对 `evaluateHostToolGuard` 传入以下 `bash` 命令：

```sh
bash -ce 'echo PWNED > deliverables/FINAL.md'
bash -ce 'echo PWNED > panel/verdicts/lens.json'
bash -ce 'echo PWNED > candidates/cand-1/pev/pricing/iter-1/VALIDATE.md'
env bash -ce 'echo PWNED > deliverables/FINAL.md'
eval 'echo PWNED > deliverables/FINAL.md'
bash <<'EOF'
echo PWNED > deliverables/FINAL.md
EOF
```

- Observed: 全部 6 条 `evaluateHostToolGuard` 返回 `ALLOW`（`scanShellWriteTargets` 输出 `targets=[]`, `unresolved=[]`）；`answersWriteDecision` 也返回 `ALLOW`。真实 `/bin/bash` 执行均成功写入 `PWNED`。
- Expected: 全部返回 `DENY`（`BIZSIM_PRE_H2_FINAL_WRITE` 或 `BIZSIM_MINEFIELD_ROLE_WRITE`）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 仅验证 `bash -c '...'` 以及 `egress.ts` 的受保护文件名集合，未验证 `role-guard.ts` 经 `scanShellWriteTargets` 解析 `eval`、`-ce` 组合参数以及 shell heredoc。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对 Bash 真正重解析或间接执行的语句 fail-closed。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: tests/lib/host/host-role-guards.spec.ts :: Lead role-guard denies bundled bash -ce, eval, and bash heredoc writes to FINAL, verdicts, and VALIDATE

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/host/host-role-guards.spec.ts :: Lead role-guard denies bundled bash -ce, eval, and bash heredoc writes to FINAL, verdicts, and VALIDATE` 失败（见 `pnpm backlog:prove-red BUG-982-shellscriptof-omits-eval-ce-heredoc`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-982-shellscriptof-omits-eval-ce-heredoc`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/shell.ts a/packages/bizsim-pack/src/lib/shell.ts
index cf641a1d..d1ed2d13 100644
--- b/packages/bizsim-pack/src/lib/shell.ts
+++ a/packages/bizsim-pack/src/lib/shell.ts
@@ -735,35 +735,16 @@ export function unwrapStatementHead(words: readonly string[]): { head: string; a
 /** Matches short bundled recursive copy flags (`-a`, `-r`, `-R`, `-af`, `-rf`, `-rL`) and long equivalents. */
 export const RECURSIVE_COPY_FLAG = /^-(?:[a-zA-Z]*[arR][a-zA-Z]*|-(?:archive|recursive))$/
 
-export function targetDirectoriesOf(args: readonly string[]): string[] {
-  const dirs: string[] = []
+/** Extract explicit target directory from `-t dir`, `-tdir`, or `--target-directory=dir`. */
+export function targetDirectoryOf(args: readonly string[]): string {
   for (let index = 0; index < args.length; index += 1) {
     const arg = args[index] ?? ''
-    if (arg === '--') break
-    if (arg === '--target-directory' || arg === '--target-directory=') {
-      dirs.push(args[index + 1] ?? '')
-      index += 1
-      continue
-    }
-    if (arg.startsWith('--target-directory=')) {
-      dirs.push(arg.slice('--target-directory='.length))
-      continue
-    }
-    if (/^-[a-zA-Z]*t$/.test(arg)) {
-      dirs.push(args[index + 1] ?? '')
-      index += 1
-      continue
-    }
-    if (/^-[a-zA-Z]*t./.test(arg) && !arg.startsWith('--')) {
-      dirs.push(arg.slice(arg.indexOf('t') + 1))
-    }
+    if (arg === '--target-directory' || arg === '--target-directory=') return args[index + 1] ?? ''
+    if (arg.startsWith('--target-directory=')) return arg.slice('--target-directory='.length)
+    if (/^-[a-zA-Z]*t$/.test(arg)) return args[index + 1] ?? ''
+    if (/^-[a-zA-Z]*t./.test(arg) && !arg.startsWith('--')) return arg.slice(arg.indexOf('t') + 1)
   }
-  return dirs
-}
-
-/** Extract explicit target directory from `-t dir`, `-tdir`, or `--target-directory=dir`. */
-export function targetDirectoryOf(args: readonly string[]): string {
-  return targetDirectoriesOf(args).at(-1) ?? ''
+  return ''
 }
 
 /** Details of a `python -m <module>` invocation and its output targets. */
@@ -962,7 +943,8 @@ function appendStatementTargets(
   }
   const operands = plainOperands(args).filter(operand => !operand.startsWith('-'))
   if (head === 'sort') {
-    for (const out of sortOutputTargets(args)) targets.push(resolve(out))
+    const out = sortOutputTarget(args)
+    if (out !== null) targets.push(resolve(out))
     return
   }
   if (head === 'xxd') {
@@ -989,7 +971,8 @@ function appendStatementTargets(
       for (const operand of operands) targets.push(resolve(operand))
     }
     if (head === 'sed') {
-      for (const sedOut of sedWriteTargets(args, statement)) targets.push(resolve(sedOut))
+      const sedOut = sedWriteTarget(args, statement)
+      if (sedOut) targets.push(resolve(sedOut))
     }
     return
   }
@@ -998,40 +981,27 @@ function appendStatementTargets(
   }
 }
 
-function sortOutputTargets(args: readonly string[]): string[] {
-  const out: string[] = []
+function sortOutputTarget(args: readonly string[]): string | null {
   for (let i = 0; i < args.length; i += 1) {
     const arg = args[i] ?? ''
-    if (arg === '-o' || arg === '--output') {
-      if (args[i + 1]) out.push(args[i + 1] ?? '')
-      i += 1
-      continue
-    }
-    if (arg.startsWith('--output=')) {
-      const value = arg.slice('--output='.length)
-      if (value) out.push(value)
-      continue
-    }
+    if (arg === '-o' || arg === '--output') return args[i + 1] ?? null
+    if (arg.startsWith('--output=')) return arg.slice('--output='.length)
     if (arg.startsWith('-') && !arg.startsWith('--') && arg.includes('o')) {
       const index = arg.indexOf('o')
-      const value = index === arg.length - 1 ? (args[i + 1] ?? '') : arg.slice(index + 1)
-      if (value) out.push(value)
-      if (index === arg.length - 1) i += 1
+      return index === arg.length - 1 ? (args[i + 1] ?? null) : arg.slice(index + 1)
     }
   }
-  return out
+  return null
 }
 
 function xxdRevertOutput(args: readonly string[]): string | null {
   if (!args.some(arg => /^-[a-zA-Z]*r/.test(arg))) return null
   const operands: string[] = []
   const valueFlags = new Set(['-s', '-l', '-c', '-g', '-o'])
-  let afterDoubleDash = false
   for (let i = 0; i < args.length; i += 1) {
     const arg = args[i] ?? ''
-    if (!afterDoubleDash && arg === '--') { afterDoubleDash = true; continue }
-    if (!afterDoubleDash && valueFlags.has(arg)) { i += 1; continue }
-    if (afterDoubleDash || arg === '-' || !arg.startsWith('-')) operands.push(arg)
+    if (valueFlags.has(arg)) { i += 1; continue }
+    if (arg === '-' || !arg.startsWith('-')) operands.push(arg)
   }
   const out = operands[1] ?? ''
   return out !== '' && out !== '-' ? out : null
@@ -1093,19 +1063,9 @@ function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: strin
     const target = expand(raw)
     return path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`)
   }
-  // Subshell `(...)` scopes directory changes; fail closed on any subshell
-  // containing `cd`/`pushd`/`popd` (including nested parens) instead of
-  // emulating a stateful shell dir stack (`R-060`).
-  const codeOnly = shellCodeOnly(command)
-  const hasSubshellCd = /\([\s\S]*\b(?:cd|pushd|popd)\b[\s\S]*\)/.test(codeOnly)
-  if (hasSubshellCd) {
-    unresolved.push('<subshell-cd>')
-  }
   // A heredoc body is an inline program: `python3 - <<'PY' … Path("…").write_text(…)`
   // writes exactly like `python3 -c`, so its literals are targets (BUG-751).
-  const heredocBodies = shellHeredocBodies(command)
-  let heredocIdx = 0
-  for (const body of heredocBodies) {
+  for (const body of shellHeredocBodies(command)) {
     if (!WRITE_PRIMITIVE.test(body)) continue
     for (const literal of quotedPathLiterals(body)) targets.push(resolve(literal))
   }
@@ -1116,50 +1076,14 @@ function shellWriteTargetsFrom(command: string, cwdStart: string, baseDir: strin
   }
   for (const statement of shellStatements(command)) {
     recordShellAssignments(statement, vars, expand)
-    const stmtHeredocs = statement.filter(word => word.startsWith('<<') && !word.startsWith('<<<')).length
-    const stmtBodies = stmtHeredocs > 0 ? heredocBodies.slice(heredocIdx, heredocIdx + stmtHeredocs) : []
-    heredocIdx += stmtHeredocs
     // Every redirect target is a write (including on `cd . > out`); a `<` source is a read.
     for (const target of redirectTargets(statement)) targets.push(resolve(target))
     const { head, args } = unwrapStatementHead(statement)
-    if (head === 'eval') {
-      const evalScript = args.join(' ')
-      if (evalScript !== '') {
-        const nested = shellWriteTargetsFrom(evalScript, cwd, baseDir, depth + 1)
-        targets.push(...nested.targets)
-        unresolved.push(...nested.unresolved)
-      }
-      continue
-    }
-    if (SCRIPT_SHELL_HEADS.has(head) && stmtBodies.length > 0) {
-      for (const body of stmtBodies) {
-        const nested = shellWriteTargetsFrom(body, cwd, baseDir, depth + 1)
-        targets.push(...nested.targets)
-        unresolved.push(...nested.unresolved)
-      }
-    }
     if (head === 'cd' || head === 'pushd') {
-      const firstOp = plainOperands(args)[0]
-      if (hasSubshellCd) {
-        unresolved.push('<subshell-cd>')
-        continue
-      }
-      if (head === 'pushd') {
-        unresolved.push('<pushd>')
-        continue
-      }
-      if (firstOp === '-') {
-        unresolved.push('<cd-prev>')
-        continue
-      }
       const next = shellCdTarget(args, cwd)
       if (next !== null) cwd = next
       continue
     }
-    if (head === 'popd') {
-      unresolved.push('<popd>')
-      continue
-    }
     appendStatementTargets(statement, command, cwd, resolve, targets, baseDir, depth, unresolved)
     for (const file of shellScriptFilesOfStatement(statement, command, cwd, baseDir, cwdStart)) {
       if (file.content === null) {
@@ -1611,7 +1535,8 @@ function scriptContentWriteTargets(
   }
   if (head === 'sed') {
     for (const line of content.split('\n')) {
-      for (const target of sedWriteTargets([line], [line])) {
+      const target = sedWriteTarget([line], [line])
+      if (target !== null) {
         targets.push(path.posix.normalize(target.startsWith('/') ? target : `${cwd}/${target}`))
       }
     }
@@ -1648,8 +1573,8 @@ export function shellStageOutputText(stage: string, cwd: string): string | null
   return null
 }
 
-/** Extract every destination file of `sed` `w`/`W` or `s///w` commands. */
-export function sedWriteTargets(args: readonly string[], words: readonly string[]): string[] {
+/** Extract the destination file of a `sed` `w`/`W` or `s///w` command, if any. */
+export function sedWriteTarget(args: readonly string[], words: readonly string[]): string | null {
   const candidates: string[] = []
   for (let index = 0; index < args.length; index += 1) {
     const arg = args[index] ?? ''
@@ -1663,42 +1588,25 @@ export function sedWriteTargets(args: readonly string[], words: readonly string[
       candidates.push(arg.slice('--expression='.length))
       continue
     }
-    if (arg.startsWith('-e') && !arg.startsWith('--') && arg.length > 2) {
-      candidates.push(arg.slice(2))
-      continue
-    }
     if (!arg.startsWith('-')) candidates.push(arg)
   }
   candidates.push(words.slice(1).join(' '))
-  const found: string[] = []
-  const seen = new Set<string>()
-  const pushTarget = (value: string | undefined): void => {
-    if (!value || seen.has(value)) return
-    seen.add(value)
-    found.push(value)
-  }
   for (const script of candidates) {
-    for (const broad of script.matchAll(/(?:^|[\s;}/])[wW]\s+([^\s;'"}]+)/g)) {
-      pushTarget(broad[1])
-    }
+    const broad = /(?:^|[\s;}/])[wW]\s+([^\s;'"}]+)/.exec(script)
+    if (broad?.[1]) return broad[1]
     for (const part of script.split(/[;\n]/)) {
       const sub = part.trim()
       if (!sub) continue
       // Substitute flag form: `s/pat/repl/[flags]w out` (handles `iw`, `gw`, `mw`, `ew`, etc.)
       const subPat = /^(?:\d+|\$|,|\/(?:\\\/|[^/])*\/|\s)*s(.)(?:\\.|(?!\1).)*\1(?:\\.|(?!\1).)*\1[A-Za-z0-9\s]*[wW]\s*([^\s;'"}]+)/
       const subMatch = subPat.exec(sub)
-      if (subMatch?.[2]) { pushTarget(subMatch[2]); continue }
+      if (subMatch?.[2]) return subMatch[2]
       // Address + w/W form (disallow leading command letters like `s/wood/`): `1wstate.json`, `/x/!w out`, `{w out}`
       const addrMatch = /^(?:\d+|\$|\.|,|\/(?:\\\/|[^/])*\/|!|\{|\s)*(?:w|W)\s*([^\s;'"}]+)/.exec(sub)
-      if (addrMatch?.[1]) pushTarget(addrMatch[1])
+      if (addrMatch?.[1]) return addrMatch[1]
     }
   }
-  return found
-}
-
-/** Extract the destination file of a `sed` `w`/`W` or `s///w` command, if any. */
-export function sedWriteTarget(args: readonly string[], words: readonly string[]): string | null {
-  return sedWriteTargets(args, words)[0] ?? null
+  return null
 }
 
 const HEREDOC_MARKER = /<<-?\s*(?:'([^'\n]*)'|"([^"\n]*)"|\\([A-Za-z_][A-Za-z0-9_]*)|([A-Za-z_][A-Za-z0-9_]*))/g
@@ -1873,46 +1781,25 @@ export function shellPipelines(command: string): string[] {
   return stages.filter(stage => stage.trim() !== '')
 }
 
-/** The script a shell wrapper runs (`sh -c '<script>'`, `bash -ce '<script>'`, etc.), or null. */
+/** The script a shell wrapper runs (`sh -c '<script>'`), or null. */
 function shellScriptOf(head: string, args: readonly string[]): string | null {
   const shells = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell'])
   if (!shells.has(head)) return null
   for (let index = 0; index < args.length - 1; index += 1) {
-    const arg = args[index] ?? ''
-    if (/^-(?=[a-z]*c)[a-z]+$/i.test(arg) || /^-command$/i.test(arg)) {
-      return args[index + 1] === '--' ? (args[index + 2] ?? null) : (args[index + 1] ?? null)
-    }
+    if (/^-[a-z]*c$/i.test(args[index] ?? '') || /^-command$/i.test(args[index] ?? '')) return args[index + 1] ?? null
   }
   return null
 }
 
 const INLINE_INTERPRETERS = new Set(['node', 'nodejs', 'deno', 'python', 'python3', 'perl', 'ruby', 'php'])
 const INLINE_WRITE = new RegExp([
-  'writeFileSync|writeFile|writeTextFileSync|writeTextFile|appendFileSync|appendFile|unlinkSync|unlink',
+  'writeFileSync|writeFile|appendFileSync|appendFile|unlinkSync|unlink',
   '|renameSync|rename|rmSync|rm\\(|truncateSync|truncate|execFileSync|execSync|exec\\(|spawn\\(|spawnSync',
   '|copyFileSync|copyFile|createWriteStream|write_text|write_bytes|json\\.dump',
-  '|file_put_contents|fwrite|File\\.write',
   '|os\\.(?:system|remove|unlink|rename|replace|rmdir|mkfifo|mknod|symlink|link|chmod)|shutil\\.(?:copy|copy2|copyfile|move)',
-  '|open\\s*\\([^)]*[\\u0027"][wax]|open\\s+[^,]+,\\s*[\\u0027"]>',
+  '|open\\s*\\([^)]*[\\u0027"][wax]',
 ].join(''))
 
-function inlineScriptBody(head: string, args: readonly string[]): string | null {
-  if (head === 'deno' && args[0] === 'eval') return args.slice(1).join(' ')
-  for (let i = 0; i < args.length; i += 1) {
-    const arg = args[i] ?? ''
-    if (arg === '--') break
-    if (/^-(?:c|e|E|r)$/.test(arg) || /^--eval$/.test(arg)) return args[i + 1] ?? ''
-    if (/^--eval=/.test(arg)) return arg.slice('--eval='.length)
-    if (head === 'php' && arg.startsWith('-r') && arg.length > 2) return arg.slice(2)
-    if ((head === 'perl' || head === 'ruby' || head === 'node' || head === 'nodejs' || head === 'python' || head === 'python3')
-      && /^-[a-zA-Z]*[ceE].+/.test(arg) && !arg.startsWith('--')) {
-      const m = /[ceE]([\s\S]+)$/.exec(arg)
-      return m?.[1] ?? ''
-    }
-  }
-  return null
-}
-
 /**
  * Paths an inline script writes: its quoted literals, when the script holds a
  * write primitive. A literal is a path only if it has no whitespace and is not
@@ -1926,8 +1813,10 @@ function inlineScriptBody(head: string, args: readonly string[]): string | null
  */
 function inlineScriptTargets(head: string, args: readonly string[], cwd: string): string[] {
   if (!INLINE_INTERPRETERS.has(head)) return []
-  const script = inlineScriptBody(head, args)
-  if (script === null || !INLINE_WRITE.test(script)) return []
+  const flagIndex = args.findIndex(arg => /^-(?:c|e|E)$/.test(arg) || /^--eval$/.test(arg))
+  if (flagIndex < 0) return []
+  const script = args[flagIndex + 1] ?? ''
+  if (!INLINE_WRITE.test(script)) return []
   const targets: string[] = []
   for (const match of script.matchAll(/['"]([^'"]+)['"]/g)) {
     const literal = (match[1] ?? '').trim()
@@ -2162,9 +2051,6 @@ function isOpaqueStatement(words: readonly RawShellWord[]): boolean {
   if (validFnName && (headWord.rawHasParenPair || (words[index + 1]?.rawHasParenPair === true && words[index + 1]?.text === '()'))) return true
   if (OPAQUE_META_BUILTINS.has(head)) return true
   const args = words.slice(index + 1).map(word => word.text)
-  if ((head === 'read' || head === 'printf') && args.some(arg => /\[[^\]]*(?:\$\(|`)/.test(arg))) {
-    return true
-  }
   if (NAMEREF_BUILTINS.has(head)) {
     for (const arg of args) {
       if (arg === '--') break
```

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`shellScriptOf`, `shellWriteTargetsFrom`）
- `packages/bizsim-pack/src/hitl/egress.ts`（`wrappedShellScript`）
- `packages/bizsim-pack/src/hitl/role-guard.ts`（`evaluateLeadBoundary`）
- `tests/hitl/bash-differential.e2e.ts`
