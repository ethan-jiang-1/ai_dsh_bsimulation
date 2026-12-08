---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-run-protocol-and-gate-enforcement
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:580c1447-ce9e-4cde-a1c7-5d504f7cf053
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit beb244a4)
---

# BUG-530: ledger cell escaping turns \| into \\| causing G11 table corruption after exit 0

## 症状

`bsim decide --note "ratio a\\|b ok"`、`bsim feedback --text ...` 或失败门禁写入的文本中包含 `\|` 时，`bsim decide` 正常退出（`exit 0`）并写表，但生成包含 `\\|` 的 Markdown 表格行。依据 `G10`/`G11` 语法，`\\|` 中偶数个反斜杠后的 `|` 被解析为真实列分隔符，导致该行多出 1 列并触发 `G11`，彻底卡死该案件后续所有 `bsim decide`、`bsim advance` 与 `bsim check`。

## 根因

`ledger.mjs` 中的 `cell(value)` 仅执行 `String(value).replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ')`，未先将反斜杠 `\` 转义为 `\\`（对比 `brief-render.mjs::cell` 先替换 `\\` 再替换 `\|`）。输入中的 `\|` 被二次转义为 `\\|`，破坏 `document.mjs::splitRow` 的奇偶反斜杠判定。

- Boundary：普通含 `|` 或普通文字的 `note`/`text` 写入与解析继续保持 8 列（`DECISIONS.md`）或对应列宽，不引入多余转义字符。
- Falsification：若 `--note "ratio a\\|b ok"` 写入后 `bsim advance` 与二次 `bsim decide` 不报 `G11` 错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { execFileSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug530-"));
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => execFileSync("node", [cli, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
run(["init", "--workspace", root, "--slug", "demo", "--bp", bp, "--type", "quick_review", "--language", "en", "--question", "Q?"]);
const runDir = path.join(root, "runs/case-demo");
run(["decide", runDir, "--type", "frame_run", "--option", "confirm", "--note", "ratio a\\|b ok"]);
try {
  run(["advance", runDir, "--to", "framed"]);
} catch (e) {
  console.log("advance err:", e.stderr.trim());
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
'
```

实测输出：`advance err: bsim: G11: table under document header row 1 has 9 cells, header has 8`。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.mjs` 未测试 `--note` 或 feedback 中含 `\|` 经 `ledger.mjs::cell` 写入后被 `document.mjs` `G10`/`G11` 读回时的环路一致性。

## 修复编组

- 编组: cluster (fix-run-protocol-and-gate-enforcement)
- 共同契约: `bsim` 运行协议与门禁执行层（`lifecycle.mjs`, `agent-pack.mjs`, `check.mjs`, `gates/pev.mjs`, `gates/final.mjs`, `ledger.mjs`, `decisions.mjs`）必须按声明契约严格失败闭合，消除门禁绕过与状态死锁。
- 同组: BUG-528-advance-schema-downgrade-bypass, BUG-522-pev-tamper-shell-bypass-ln-and-node-flags, BUG-530-ledger-cell-backslash-pipe-corrupts-g11, BUG-532-final-gate-skips-missing-or-malformed-brief-digest, BUG-542-candidate-pevc-retry-deadlock-and-preselect-plan-order

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/gates/artifact-gates.spec.mjs :: appendDecision and appendFeedback preserve backslash-pipe sequences without corrupting G11 tables
- Boundary: plain text and literal pipe characters remain properly escaped at exact table width

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="appendDecision and appendFeedback preserve backslash-pipe sequences without corrupting G11 tables" tests/lib/gates/artifact-gates.spec.mjs` -> GrammarError: G11: table under document header row 1 has 9 cells, header has 8
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-530-ledger-cell-backslash-pipe-corrupts-g11`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ledger.mjs
+++ b/packages/bizsim-pack/src/lib/ledger.mjs
@@ -23,7 +23,7 @@ import { caseFiles, describeReadFailure, readJsonObject } from './read.mjs';
 export { DECISION_OPTIONS, DECISION_PHASES, decisionNoteValue, decisionRejection, decisionRows, hasDecisionTypeAt, latestDecision };
 
 function cell(value) {
-  return String(value).replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ');
+  return String(value).replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ');
 }
 
 export function appendCheckLog(runDir, gate, ok, detail = '') {
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-run-protocol-and-gate-enforcement/proposal.md`
- `packages/bizsim-pack/src/lib/ledger.mjs` (`cell`)
- `tests/lib/gates/artifact-gates.spec.mjs`
