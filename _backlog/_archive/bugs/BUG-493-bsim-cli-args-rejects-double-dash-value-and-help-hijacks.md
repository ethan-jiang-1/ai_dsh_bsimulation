---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-case-import-calc-cli-and-patch
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 7730f22e: importCase validateState/prefix, calc scale/period checks, CLI --flag values/help, and CRLF profile-patch; 116/116 + verify:fast + backlog:prove-red RED->GREEN x4
---

# BUG-493: bsim args parser rejects '--' prefixed flag values and --help in argv hijacks flag values

## 症状

通过 `bsim` CLI 传入以 `--` 开头的合法文本值（如 `bsim feedback <run> --text "--foo"`）直接失败退出（exit 2: `bsim: missing --text <value>`）；传入 `bsim feedback <run> --text "--help"` 则劫持命令直接打印帮助文本并退出 0，根本不写入反馈。

## 根因

1. `scripts/bsim/args.mjs` 判定 `!next.startsWith('--')` 才视为旗标参数值，无法区分未知长参数与恰好以 `--` 开头的合法文本/笔记值；
2. `scripts/bsim/cli.mjs` 使用全局扫描 `raw.includes('--help')`，把旗标值内的 `"--help"` 误判为命令行求帮助选项。

- Boundary：独立的 `bsim --help` / `bsim <cmd> --help` 求助行为和缺少 `--text` 后无值报错保持不变。
- Falsification：若 `bsim feedback <run> --text "--help"` 与 `--text "--foo"` 均能成功将完整文本写入 `FEEDBACK.md` 而不触发 help 或 missing 错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { spawnSync } from "node:child_process";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
const tmp = fs.mkdtempSync("/tmp/cli-args-");
const r = path.join(tmp, "ws/runs/case-c");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const cli = "./packages/bizsim-pack/scripts/bsim/cli.mjs";
console.log("--foo:", spawnSync("node", [cli, "feedback", r, "--text", "--foo"], { encoding: "utf8" }));
console.log("--help:", spawnSync("node", [cli, "feedback", r, "--text", "--help"], { encoding: "utf8" }).stdout.slice(0, 80));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测：`--foo` 退出码 2 (`missing --text <value>`)；`--help` 退出码 0 并打印 `bsim — BizSim run CLI Usage:`。

## 本该红的检查

`tests/cli/` 未测试以 `--` 开头或字面为 `--help` 的自由文本参数值。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-517-import-case-skips-validate-state-and-run-set-child-check
- 同组: BUG-517-import-case-skips-validate-state-and-run-set-child-check, BUG-506-calc-unit-scale-and-monthly-period-check-gaps, BUG-493-bsim-cli-args-rejects-double-dash-value-and-help-hijacks, BUG-502-profile-patch-crlf-retains-cr-breaking-find-and-uninstall

## 修好判据

- 永久回归: tests/cli/commands-errors.e2e.mjs :: feedback accepts --foo and --help as valued flag strings without triggering help hijack
- 边界保持绿色: standalone `bsim feedback --help`, empty `--text`, and `--text --route ...` keep failing or printing usage as expected.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="accepts --foo and --help" tests/cli/commands-errors.e2e.mjs` -> failed (`missing --text <value>`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-493-bsim-cli-args-rejects-double-dash-value-and-help-hijacks`

```diff
--- a/packages/bizsim-pack/scripts/bsim/args.mjs
+++ b/packages/bizsim-pack/scripts/bsim/args.mjs
@@ -43,6 +43,5 @@ export function parseCommand(argv, schema = {}) {
     }
     const next = argv[i + 1];
-    const isKnownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, next.slice(2));
-    if (next === undefined || next.trim() === '' || isKnownFlag) {
+    if (next === undefined || next.startsWith('--') || next.trim() === '') {
       throw missingValueError(key, spec);
     }
--- a/packages/bizsim-pack/scripts/bsim/cli.mjs
+++ b/packages/bizsim-pack/scripts/bsim/cli.mjs
@@ -35,28 +35,4 @@ The CLI is the only writer of state.json; failing checks append to logs/checks.m
 `;
 
-function isHelpRequest(raw) {
-  if (raw.length === 0 || raw[0] === 'help' || raw[0] === '--help') return true;
-  const command = Object.hasOwn(COMMANDS, raw[0]) ? COMMANDS[raw[0]] : undefined;
-  let start = 1;
-  let schema = command?.flags;
-  if (command?.subcommands) {
-    if (raw[1] === '--help' || raw[1] === 'help') return true;
-    const subCommand = raw[1] && Object.hasOwn(command.subcommands, raw[1]) ? command.subcommands[raw[1]] : undefined;
-    if (!subCommand) return false;
-    schema = subCommand.flags;
-    start = 2;
-  }
-  for (let i = start; i < raw.length; i += 1) {
-    const arg = raw[i];
-    if (arg === '--help') return true;
-    if (!arg.startsWith('--') || !schema || !Object.hasOwn(schema, arg.slice(2))) continue;
-    const spec = schema[arg.slice(2)];
-    if (spec.type !== 'boolean' && spec.type !== 'removed' && raw[i + 1] !== undefined) {
-      i += 1;
-    }
-  }
-  return false;
-}
-
 export async function main(raw = process.argv.slice(2)) {
   if (raw[0] === '--which') {
@@ -65,5 +41,5 @@ export async function main(raw = process.argv.slice(2)) {
     return 0;
   }
-  if (isHelpRequest(raw)) {
+  if (raw.length === 0 || raw[0] === 'help' || raw[0] === '--help' || raw.includes('--help')) {
     process.stdout.write(HELP);
     return 0;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-case-import-calc-cli-and-patch/`
- `packages/bizsim-pack/scripts/bsim/args.mjs` (`parseCommand`)
- `packages/bizsim-pack/scripts/bsim/cli.mjs` (`isHelpRequest`, `main`)
- `tests/cli/commands-errors.e2e.mjs`
