---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-966-pack-json-ignores-out → RED then GREEN（反向补丁见下）。
---

# BUG-966: Pack --json silently ignores --out and skips in-case refusal

## 症状

在真实 CLI 的 `bsim pack <runDir> [--out <file>] [--json]` 用法中，`--json` 与 `--out` 都是公开可选参数，帮助未声明互斥。只传 `--out control-out.md` 会退出 0 并写出 107 字节 Markdown；只传 `--json` 会正常输出 JSON。同时传 `--out probe-out.md --json` 则退出 0、只打印 JSON，`probe-out.md` 根本不存在，没有关于忽略 `--out` 的报错。更严重的是，只传 `--out <run>/leak.md` 会被退出 2 拒绝 `bsim: pack target is inside the case: ...`，而同一非法路径加 `--json`（`pack <run> --json --out <run>/leak.md`）退出 0，既不按合同拒绝，也没写文件。

违反 [Decision pack 合同：`bsim pack` 只写 `--out`（或 stdout），并且对任何解析到 case 内部的 `--out` 路径或 symlink 必须拒绝；对应 scenario 要求在 case 内 `--out` 时失败不写](../../openspec/specs/artifacts/decision-brief/spec.md#L99-L106)。本卡不声称发生一次写越界或数据丢失：观测是请求的合法输出未写、非法的 `--out` 未拒；state hash 保持不变，没有利用漏洞写入受限目录。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/pack.ts` 的 `run` 分支在读取 `flags.out` 住前 `if (flags.json)` 就打印 metadata JSON 并 return 0。后面的 `optionalText(flags,'out',null)`、`withExternalCaseOutput` 和其 in-case/symlink 拒绝从未执行，所以输入 `--out` 的值被静默丢弃。这不是 `withExternalCaseOutput` 的 containment 缺陷或正则绕过；普通 `--out` 路径在同一 CLI 正确拒绝。

边界：只 `--json` 的机器输出仍应继续工作；只 `--out` 合法的外部文件路径仍写出、in-case 仍非零拒绝；不带任一标志仍 stdout Markdown。如果产品选择 `--json` 与 `--out` 不合法，应明确非零拒绝并说明互斥，而不是 zero-result 忽略。若两者兼容，则写文件同时给 JSON 元数据并共享原有路径/覆盖/包含验证。不能通过简单把 `--out` 静默默认置空丢失用户请求。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。真实 `bsim init --workspace .../project --slug run --bp tests/fixtures/bp/sample.md --type quick_review` 后，在隔离目录通过公开 CLI 逐条运行：

```sh
node runtime/tmp/round4-hunt/cli3/repro-pack-out-json.mjs
```

`runtime/tmp/round4-hunt/cli3/repro-pack-out-json.log` 与 `runtime/tmp/round4-hunt/cli3/lead-repro-pack-out-json.log` 的主要结果：

```text
controlOutOnly      exit 0, control-out.md exists (107 bytes)
controlJsonOnly     exit 0, JSON {"degraded":true,"errors":[]}
probeOutAndJson     exit 0, JSON, outExists=false, stderr=""
stateUnchanged      true (state.json sha256 before/after same)
```

Lead 还对该 fixture 单独重跑了 `--json --out <run>/lead-leak.md`：exit 0、`file_absent`；对照 `--out <run>/lead-leak-control.md`：exit 2、明确 `pack target is inside the case: ...`。输出保留在 `runtime/tmp/round4-hunt/cli3/lead-incase-json.out`、`runtime/tmp/round4-hunt/cli3/lead-incase-json.err`、`runtime/tmp/round4-hunt/cli3/lead-incase-control.err`。测试只在 owned fixture，不触碰真实用户目录。

## 本该红的检查

**缺失检查面：CLI 参数组合/执行断言**。`BUG-922` 等 `pack` 测试覆盖只 `--out` 的 in-case/symlink 拒绝和 JSON-only 输出，未把两者一起传。回归应对 `--out 外部路径 + --json` 断言要么按约定写出并给 JSON、要么明确拒绝，且 `--out` 位于 case 内或 symlink 指向内部时绝不 exit0；同时 JSON-only、out-only、stdout-only 既有控制保持。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `pack --json with --out honors the output and refuses an in-case target`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/cli/commands.spec.ts` :: `pack --json with --out honors the output and refuses an in-case target` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-966-pack-json-ignores-out` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/pack.ts a/packages/bizsim-pack/scripts/bsim/commands/pack.ts
index 4cee7628..71cf13a4 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/pack.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/pack.ts
@@ -14,21 +14,17 @@ export const pack = {
     validateFlags(flags, pack.flags)
     const runDir = requireDir(positional[1])
     const result = renderDecisionPack(runDir)
+    if (flags.json) {
+      process.stdout.write(`${JSON.stringify({ degraded: result.degraded, errors: result.errors }, null, 2)}\n`)
+      return 0
+    }
     const out = optionalText(flags, 'out', null)
     if (out) {
       const file = withExternalCaseOutput(
         { caseDir: runDir, out, allowOverwrite: true, label: 'pack target' },
         () => result.markdown,
       )
-      if (flags.json) {
-        process.stdout.write(`${JSON.stringify({ degraded: result.degraded, errors: result.errors }, null, 2)}\n`)
-      } else {
-        process.stdout.write(`${file}\n`)
-      }
-      return 0
-    }
-    if (flags.json) {
-      process.stdout.write(`${JSON.stringify({ degraded: result.degraded, errors: result.errors }, null, 2)}\n`)
+      process.stdout.write(`${file}\n`)
       return 0
     }
     process.stdout.write(result.markdown)
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/pack.ts` 的 `run` 中 `flags.json` 早退；`packages/bizsim-pack/src/lib/case-ops.ts` 的 `withExternalCaseOutput` 是应被共享的拒绝/写出路径；对照 `export.ts` 的 JSON 与写输出顺序。fix change: `2026-12-22-round4-contract-truth-remediation`。
