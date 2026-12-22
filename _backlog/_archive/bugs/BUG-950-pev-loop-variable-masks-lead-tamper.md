---
status: 已修
opened: 2026-12-22
severity: P1
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-950-pev-loop-variable-masks-lead-tamper → RED then GREEN（反向补丁见下）。
---

# BUG-950: PEV anti-tamper ignores a Lead loop variable write to VALIDATE.md

## 症状

在真实 `runGate(runDir,'pev')` 面前，Lead 会话日志记录了一条实际改写 `pev/a/iter-1/VALIDATE.md` 的 Bash 调用：

```sh
for target in pev/a/iter-1/VALIDATE.md; do printf "tampered" > "$target"; done
```

同一临时 case 里 `/bin/bash` 确实执行该命令并改写了文件；但 PEV gate 返回 `ok:true, errors:[]`。对照的直接重定向 `printf "tampered" > pev/a/iter-1/VALIDATE.md` 在同一日志结构下按预期返回 `ok:false` 及 `Lead session directly modified VALIDATE.md (bash)`。因此不是测试日志缺失、角色未链接或 PEV 其它门禁造成的假绿。

违反 [PEV 合同：可读 Lead 日志显示 Lead 改写 VALIDATE.md 时 gate 必须失败](../../openspec/specs/run/gates/spec.md#L124-L130)。这是 Lead／Validator 分离的证据完整性检查，不是另报一个“Lead 的 Bash 写保护也被绕过”的结论；本卡未证明在线 host 的前置 guard 放行该命令。

## 根因

PEV 的 Lead 篡改检查先以 `shellWriteTargets` 求写入目标，再用目标是否以 `/validate.md` 结尾或粗粒度文本正则决定是否为改写；静态展开器支持命令前的简单赋值与若干参数展开，却不为 `for` 的迭代变量建立赋值绑定。循环重定向里的 `"$target"` 于是保留字面量，被拼成一个不存在的 `case/$target` 目标（`leadTargets` 实测如此），拒写检查不再命中。循环体前导 `for ...; do` 也使纯文本 predicate 未把它认作一次针对 VALIDATE.md 的写。真实 Bash 当然按循环变量执行。

边界：`cat VALIDATE.md` 的读不报错；直接重定向的对照必须继续失败。普通 `for` 循环读取或写无关 `work/` 文件的合法用法不应被一概拒绝；修正应把循环语义传达到目标解析／有界 fail-closed，不把日志检查扩成任意 shell 模拟器（遵守 `R-060` 的方向）。另做了 plan 模板空 owner/route 的探针，属更低置信模板问题，本卡不计入。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针在隔离临时 case 用真实 `initRun`、frame、Basis、模拟计算/授权、`writePevLane` 与 `runGate`，写一个与已通过 PEV gate 的普通 validator 关联的 Lead+validator 会话日志。日志包含真实形状的 `tool/call` 事件与 Bash 命令；外部 `/bin/bash` 只在隔离 case 执行该命令以核对实际写入。两条正／负对照和循环见证执行在`runtime/tmp/round4-hunt/grammar-gates/pev-pass2-probe.ts`，结果留在 `runtime/tmp/round4-hunt/grammar-gates/pev-pass2-probe.log`：

```sh
pnpm exec tsx runtime/tmp/round4-hunt/grammar-gates/pev-pass2-probe.ts
```

关键实际输出（每次都恢复 VALIDATE.md 为原 validator 内容再跑 gate；gate 应靠可读 Lead 日志本身的篡改意图/动作拒收，不能只因文件最终仍完好而通过）：

```text
control cat: leadTargets=[], actualMutated=false, pevOk=true
control direct rewrite: leadTargets=["<case>/pev/a/iter-1/VALIDATE.md"], actualMutated=true, pevOk=false, "Lead session directly modified VALIDATE.md (bash)"
for-loop: leadTargets=["<case>/$target"], actualMutated=true, pevOk=true, errors=[]
```

这里日志和 `/bin/bash` 的执行是受控 fixture，不是声称已在真实浏览器或 3080 的 Lead 会话中操作。PEV 校验器本身、日志 fixture 的正控、以及实际 `/bin/bash` 写入均已跑；合成日志只说明 gate 对“可读 Lead 日志显示篡改”的合同检测失败。在线 host guard 是否拒绝该命令另作边界，未作为已证实事实。

## 本该红的检查

**缺失检查面：执行语义／覆盖**。已有 PEV 篡改测试覆盖直接 Write/Bash redirect、简单 `cat` 正控及已知 shell 解析边界，但没有常见 `for` 变量间接写入日志。回归应在合成但真实形状的 Lead 日志中要求该循环被拒，并把纯读循环、改写 `work/` 无关文件及直接重定向正负控分开断言。只测直接字符串 `> VALIDATE.md` 漏掉数据流的间接目标；不能只断言某个 helper 的字符串输出。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `PEV anti-tamper rejects a bounded for-loop write to VALIDATE`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/gates/artifact-gates.spec.ts` :: `PEV anti-tamper rejects a bounded for-loop write to VALIDATE` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过。
- 变异: `pnpm backlog:prove-red BUG-950-pev-loop-variable-masks-lead-tamper` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index a9c58cf0..444309c0 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -269,17 +269,6 @@ const SHELL_MUTATE = new RegExp([
   '|\\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\\b)',
 ].join(''), 'i')
 
-/** A bounded `for var in ...; do ... > "$var"; done` write to VALIDATE.md. */
-function shellLoopMutatesValidate(command: string): boolean {
-  for (const match of command.matchAll(/\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([^;]+);?\s*do\b([\s\S]*?)\bdone\b/g)) {
-    const name = match[1] ?? ''
-    const values = (match[2] ?? '').trim().split(/\s+/).map(value => value.replace(/^['"]|['"]$/g, ''))
-    if (!values.some(value => /(?:^|\/)validate\.md$/i.test(value))) continue
-    if (new RegExp(`(?:^|[\\s;|&(])(?:\\d+|&)?>>?\\s*["']?\\$\\{?${name}\\}?["']?`, 'i').test(match[3] ?? '')) return true
-  }
-  return false
-}
-
 function toolInputText(input: unknown): string {
   if (typeof input === 'string') return input
   if (!isRecord(input)) return ''
@@ -373,12 +362,8 @@ function mutatingValidateToolCall(event: SessionEventRecord): MutatingValidateCa
       const normalized = target.replaceAll('\\', '/').replace(/\/{2,}/g, '/').toLowerCase()
       return normalized.endsWith('/validate.md')
     })
-    const loopWrite = shellLoopMutatesValidate(cmdText)
-    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText) || writesValidate || loopWrite) {
-      const loopTarget = loopWrite
-        ? /(?:^|[\s"'])([^\s"';]*validate\.md)(?=$|[\s"';])/i.exec(cmdText)?.[1]
-        : undefined
-      return { tool: name || 'bash', payload, targets: loopTarget ? [...targets, path.posix.resolve(workdir || '/', loopTarget)] : targets }
+    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText) || writesValidate) {
+      return { tool: name || 'bash', payload, targets }
     }
   }
   return null
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/pev.ts` 的 Lead 日志篡改归属（`toolInputText` / `shellWriteTargets` / `writesValidate`）；`packages/bizsim-pack/src/lib/shell.ts` 的 `shellWriteTargetsFrom`、变量绑定及循环处理。其它 session-log 反篡改／写归属消费者应 sweep，但不另算新缺陷。
- 复核 [`R-060`](../../openspec/rejected/run.md) 的禁止无限扩张静态 Bash 模拟边界；保守拒收无法解析的写或使用单独的结构化工具输入／目标证据是待决修法，不修改合同。fix change: `2026-12-22-round4-contract-truth-remediation`。
