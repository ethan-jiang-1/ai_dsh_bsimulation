---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-cli-flags-contract
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1015-cli-parse-duplicate-flags-and-help-bypass: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1015: CLI parseCommand and isHelpRequest silently overwrite duplicate flags, reject -- and --flag=val, and exit 0 on --unknown --help

## 症状

`bsim` CLI 参数解析器（`packages/bizsim-pack/scripts/bsim/args.ts`）与帮助探测（`packages/bizsim-pack/scripts/bsim/cli-main.ts`）存在四类参数契约缺口：
1. 重复传入同一带值标志（如 `--out safe.tar --out evil.tar`）时静默用后者覆盖前者，无任何报错。
2. 不支持标准 `--` 选项结束分隔符（传入 `-- foo` 报 `unknown flag(s): --`）。
3. 不支持 `--flag=value` 形式（传入 `--out=a.tar` 报 `unknown flag(s): --out=a.tar`）。
4. 对已知命令同时传入未知标志与 `--help`（如 `bsim status --unknown-flag --help`）时，`isHelpRequest` 忽略 `--unknown-flag` 直接打印帮助并退出 `0`，而不是报告未知标志（与 `BUG-889` 修复未知命令 + `--help` 相反）。

## 根因

Trigger → mechanism → symptom：
- `parseCommand`（`packages/bizsim-pack/scripts/bsim/args.ts`）直接执行 `flags[key] = next` 未检测 `Object.hasOwn(flags, key)`；未在遇到 `'--'` 时停止标志解析；未拆分 `'='` 键值对。
- `isHelpRequest`（`packages/bizsim-pack/scripts/bsim/cli-main.ts`）跳过所有不在 `schema` 中的 `--*` 标志并继续扫描后续 `--help`，导致含未知标志的已知命令静默退出 `0`。

Owner：`packages/bizsim-pack/scripts/bsim/args.ts`（`parseCommand`）与 `packages/bizsim-pack/scripts/bsim/cli-main.ts`（`isHelpRequest`）。

Boundary：
- 合法的 `bsim <cmd> --help`、`bsim help`、`bsim --help` 仍必须打印帮助并退出 `0`。
- `allowFlagLike: true` 的自由文本标志（如 `feedback --text --foo`）在非已知标志值时仍必须按字面值解析。

## 复现

执行（`laneC-repro.ts` C-19）：

```ts
parseCommand(['--out', 'safe.tar', '--out', 'evil.tar'], { out: { type: 'string' } })
parseCommand(['--', 'foo'], { out: { type: 'string' } })
parseCommand(['--out=a.tar'], { out: { type: 'string' } })
await cliMain(['status', '--unknown-flag', '--help'])
```

观察输出：

```text
C-19 OBSERVED: {
  dupOut: 'evil.tar',
  dashDashErr: 'unknown flag(s): --; allowed: --out',
  eqErr: 'unknown flag(s): --out=a.tar; allowed: --out',
  unknownPlusHelpPrintedHelp: true
}
```

预期输出：
- 重复标志报错拒绝（不得静默覆盖）。
- 支持 `--` 分隔符与 `--flag=value`（或明确在帮助与错误中说明不支持）。
- `status --unknown-flag --help` 报错并退出非零，而不是打印帮助退出 `0`。

## 本该红的检查

**缺失检查面：CLI 参数解析边界矩阵**。`BUG-889` 覆盖了“未知命令 + `--help`”，但未覆盖重复标志、`--` 分隔符、`--flag=val` 与“已知命令 + 未知标志 + `--help`”。

## 修复编组

- 编组: cluster
- 共同契约: CLI 参数解析与 `--json` / 路径标志合同不得静默忽略、覆盖或篡改调用方显式传入的参数。
- 同组: BUG-1007, BUG-1014, BUG-1015

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `parseCommand rejects duplicate flags and handles --, --flag=val, and unknown flag before --help`
- boundary：`bsim <cmd> --help` 仍退出 `0`；`feedback --text --not-a-flag` 仍正常接收文本。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/cli/commands.spec.ts -t "parseCommand rejects duplicate flags and handles --, --flag=val, and unknown flag before --help"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/cli/commands.spec.ts -t "parseCommand rejects duplicate flags and handles --, --flag=val, and unknown flag before --help"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1015-cli-parse-duplicate-flags-and-help-bypass` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/args.ts a/packages/bizsim-pack/scripts/bsim/args.ts
index 5cce897d..957a5c90 100644
--- b/packages/bizsim-pack/scripts/bsim/args.ts
+++ a/packages/bizsim-pack/scripts/bsim/args.ts
@@ -75,22 +75,14 @@ function missingValueError(key: string, spec: CliFlagSpec): Error {
 export function parseCommand(argv: readonly string[], schema: Readonly<Record<string, CliFlagSpec>> = {}): ParsedCommand {
   const positional: string[] = []
   const flags: Record<string, string | boolean | undefined> = {}
-  let endOfFlags = false
   for (let i = 0; i < argv.length; i += 1) {
     const arg = argv[i]
     if (arg === undefined) continue
-    if (endOfFlags || !arg.startsWith('--')) {
+    if (!arg.startsWith('--')) {
       positional.push(arg)
       continue
     }
-    if (arg === '--') {
-      endOfFlags = true
-      continue
-    }
-    const rawFlag = arg.slice(2)
-    const eqIdx = rawFlag.indexOf('=')
-    const key = eqIdx >= 0 ? rawFlag.slice(0, eqIdx) : rawFlag
-    const inlineVal = eqIdx >= 0 ? rawFlag.slice(eqIdx + 1) : undefined
+    const key = arg.slice(2)
     if (!Object.hasOwn(schema, key)) {
       throw unknownFlagsError([key], schema)
     }
@@ -100,18 +92,9 @@ export function parseCommand(argv: readonly string[], schema: Readonly<Record<st
       throw new Error(spec.message ?? `removed flag: --${key}`)
     }
     if (spec.type === 'boolean') {
-      if (inlineVal !== undefined) throw new Error(`boolean flag --${key} does not accept a value`)
       flags[key] = true
       continue
     }
-    if (Object.hasOwn(flags, key)) {
-      throw new Error(`duplicate flag: --${key}`)
-    }
-    if (inlineVal !== undefined) {
-      if (inlineVal.trim() === '') throw missingValueError(key, spec)
-      flags[key] = inlineVal
-      continue
-    }
     const next = argv[i + 1]
     const looksLikeFlag = next !== undefined && next.startsWith('--')
     const knownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2))
diff --git b/packages/bizsim-pack/scripts/bsim/cli-main.ts a/packages/bizsim-pack/scripts/bsim/cli-main.ts
index 9757b0e0..674d0ee1 100644
--- b/packages/bizsim-pack/scripts/bsim/cli-main.ts
+++ a/packages/bizsim-pack/scripts/bsim/cli-main.ts
@@ -94,15 +94,10 @@ function isHelpRequest(raw: readonly string[]): boolean {
   for (let i = startIndex; i < raw.length; i += 1) {
     const arg = raw[i]
     if (!arg) continue
-    if (arg === '--') return false
     if (arg === '--help') return true
-    if (!arg.startsWith('--')) continue
-    const rawFlag = arg.slice(2)
-    const eqIdx = rawFlag.indexOf('=')
-    const key = eqIdx >= 0 ? rawFlag.slice(0, eqIdx) : rawFlag
-    if (!schema || !Object.hasOwn(schema, key)) return false
+    const key = arg.slice(2)
+    if (!arg.startsWith('--') || !schema || !Object.hasOwn(schema, key)) continue
     const spec = schema[key]
-    if (eqIdx >= 0) continue
     const next = raw[i + 1]
     const knownNext = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2))
     const takesValue = next !== undefined && (!next.startsWith('--') || (spec?.allowFlagLike === true && !knownNext))
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/args.ts`（`parseCommand`）
- `packages/bizsim-pack/scripts/bsim/cli-main.ts`（`isHelpRequest`）
- `tests/cli/commands.spec.ts`
- 相关历史卡：`BUG-889`
