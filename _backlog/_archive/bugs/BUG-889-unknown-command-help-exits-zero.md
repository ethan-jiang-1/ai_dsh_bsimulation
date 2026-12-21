---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-889-unknown-command-help-exits-zero RED then GREEN
---

# BUG-889: bsim <unknown> --help prints global help and exits 0 instead of refusing the command

## 症状

```text
bsim bogus --help  -> exit 0, prints HELP（全局帮助）
bsim bogus         -> exit 2: unknown command: bogus
```

未知命令本应被拒绝；带 `--help` 反而成功。违反 deployment spec 的 unknown flags/commands exit 2 期望，也与既有 unknown-command 测试的语义不一致（它们从不传 `--help`）。

## 根因

scripts/bsim/cli-main.ts 的 `isHelpRequest` 在 `ownCommand` 拒绝未知命令名之前，扫描所有原始 argv 中的 `--help` 并返回 true；于是打印全局帮助并返回 0。

## 复现

```sh
node packages/bizsim-pack/scripts/bsim/cli.mjs bogus --help   # exit 0
node packages/bizsim-pack/scripts/bsim/cli.mjs bogus          # exit 2
```

## 本该红的检查

help 优先级只测了已知命令与未知 flag，没有「未知命令 + --help」组合。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/commands-errors.spec.ts :: `an unknown command with --help still exits 2`
- 必须保持：已知命令的 --help 行为。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "an unknown command with --help still exits 2" tests/cli/commands-errors.spec.ts` -> unknown command + --help exited 0 (expected 2)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-889-unknown-command-help-exits-zero` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/cli-main.ts a/packages/bizsim-pack/scripts/bsim/cli-main.ts
index 718e67b7..2e3a68e5 100644
--- b/packages/bizsim-pack/scripts/bsim/cli-main.ts
+++ a/packages/bizsim-pack/scripts/bsim/cli-main.ts
@@ -80,10 +80,9 @@ function ownCommand(table: Readonly<Record<string, CliCommand>>, key: string | u
 function isHelpRequest(raw: readonly string[]): boolean {
   if (raw.length === 0 || raw[0] === 'help' || raw[0] === '--help') return true
   const command = ownCommand(COMMANDS, raw[0])
-  if (!command) return false
   let startIndex = 1
-  let schema = command.flags
-  if (command.subcommands) {
+  let schema = command?.flags
+  if (command?.subcommands) {
     if (raw[1] === '--help' || raw[1] === 'help') return true
     const subCommand = ownCommand(command.subcommands, raw[1])
     if (!subCommand) return false
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/cli-main.ts`（`isHelpRequest` 先于命令解析）
- 契约：`openspec/specs/platform/deployment/spec.md`
