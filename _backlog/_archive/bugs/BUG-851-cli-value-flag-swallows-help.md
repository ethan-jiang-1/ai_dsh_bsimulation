---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cli-deployment-trace-integrity
family: cli-deployment-trace-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-851-cli-value-flag-swallows-help RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-851: CLI 参数解析把 `--help` / 未知旗标吞作值参数并真实执行写操作

## 症状

传入 `--help` 应只打印帮助并退出，不得产生状态或账本变更。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

带值旗标后紧跟 `--help` 时被直接吞为该旗标的字符串值（`note="--help"`），并成功写入反馈（exit 0）。

定位：[scripts/bsim/args.ts](../../packages/bizsim-pack/scripts/bsim/args.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-43 [P1] parsedNote="--help" cliStatus=0 feedbackHasHelp=true`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: CLI input, profile-patch ownership, deployment isolation, trace projection, session summary, and migration/navigation boundaries fail closed without residue or host-path leakage.
- 同组: BUG-851-cli-value-flag-swallows-help, BUG-852-profile-patch-yaml-destruction-symlink, BUG-853-doctor-home-warning-setup-leftover, BUG-854-trace-summary-host-path-and-broken-table, BUG-855-session-summary-tool-latch-zstd-crash, BUG-856-v8-gates-migrate-adopt-start-boundaries
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: CLI flags refuse help-like values instead of swallowing them
- 必须保持绿色：既有对应的 calc / CLI / trace / session 套件。

## 红绿证据

- 先红: R1-43 saw parsed note/reason `--help` and reason `--bogus`, CLI block status 0, and feedback containing `--help`. After the fix parseCommand throws missing-value and the CLI prints help without writing feedback.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-851-cli-value-flag-swallows-help` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/args.ts a/packages/bizsim-pack/scripts/bsim/args.ts
index 957a5c90..3a0a5342 100644
--- b/packages/bizsim-pack/scripts/bsim/args.ts
+++ a/packages/bizsim-pack/scripts/bsim/args.ts
@@ -4,8 +4,6 @@ import { simulationMethodOf, type RunState, type SimulationState } from '../../s
 /** Declaration for one CLI flag schema entry read by `parseCommand` and `validateFlags`. */
 export interface CliFlagSpec {
   readonly type: string
-  /** A free-form literal (for example feedback --text) may begin with `--`. */
-  readonly allowFlagLike?: boolean | undefined
   readonly role?: string | undefined
   readonly missingMessage?: string | undefined
   readonly message?: string | undefined
@@ -96,10 +94,8 @@ export function parseCommand(argv: readonly string[], schema: Readonly<Record<st
       continue
     }
     const next = argv[i + 1]
-    const looksLikeFlag = next !== undefined && next.startsWith('--')
-    const knownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2))
-    const literalValue = looksLikeFlag && spec.allowFlagLike === true && !knownFlag
-    if (next === undefined || next.trim() === '' || (looksLikeFlag && !literalValue)) {
+    const isKnownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2))
+    if (next === undefined || next.trim() === '' || isKnownFlag) {
       throw missingValueError(key, spec)
     }
     flags[key] = next
diff --git b/packages/bizsim-pack/scripts/bsim/cli-main.ts a/packages/bizsim-pack/scripts/bsim/cli-main.ts
index 2e3a68e5..8f976593 100644
--- b/packages/bizsim-pack/scripts/bsim/cli-main.ts
+++ a/packages/bizsim-pack/scripts/bsim/cli-main.ts
@@ -96,11 +96,7 @@ function isHelpRequest(raw: readonly string[]): boolean {
     const key = arg.slice(2)
     if (!arg.startsWith('--') || !schema || !Object.hasOwn(schema, key)) continue
     const spec = schema[key]
-    const next = raw[i + 1]
-    const knownNext = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2))
-    const takesValue = next !== undefined && (!next.startsWith('--') || (spec?.allowFlagLike === true && !knownNext))
-    if (spec && spec.type !== 'boolean' && spec.type !== 'removed'
-      && takesValue) {
+    if (spec && spec.type !== 'boolean' && spec.type !== 'removed' && raw[i + 1] !== undefined) {
       i += 1
     }
   }
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
index d4d83a94..27357ad5 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
@@ -101,7 +101,7 @@ export const feedback = {
   usage: 'bsim feedback <runDir> --text <text> [--source human|system] [--disposition <state>] [--route <route>] [--evidence <ref>]',
   positionalMax: 1,
   flags: {
-    text: { type: 'string', allowFlagLike: true },
+    text: { type: 'string' },
     source: { type: 'string' },
     disposition: { type: 'string' },
     route: { type: 'string' },
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[scripts/bsim/args.ts](../../packages/bizsim-pack/scripts/bsim/args.ts)
- 永久回归落点：`tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: CLI flags refuse help-like values instead of swallowing them
