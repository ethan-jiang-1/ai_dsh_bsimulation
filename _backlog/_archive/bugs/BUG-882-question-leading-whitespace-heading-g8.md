---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-882-question-leading-whitespace-heading-g8 RED then GREEN
---

# BUG-882: a leading-whitespace heading question passes bsim init but check structure fails G8 after H0 confirm

## 症状

真实 CLI：

```sh
bsim init --workspace ws --bp sample.md --type quick_review --slug q --question '  ## Next'
bsim decide ws/runs/case-q --type frame_run --option confirm
bsim check ws/runs/case-q --gate structure
# exit 1: FAIL structure | - G8: heading "Next" appears more than once at the same level
```

`init` 与 `decide` 都 exit 0；同形 `\t## Next`、`  ## Where this is`、`  ## Question` 也一样。对比 `  - phase: closed` 通过 structure。H0 的输入把 run 变成自己的 structure gate 读不了的状态（`checkStructure` 直接抛 GrammarError，`runGate` 返回 G8）。违反 gates spec「CURRENT.md SHALL … match the case's derived question」与 `writeRunMd` 自己的注释「a question the grammar cannot hold … refuse it here」。

## 根因

`startsAsBlockStructure` / HEADING 正则要求第 0 列 `#`；`writeRunMd` 的 read-back 比较用 `.trim()`（吞掉前导空白）；`readQuestion` 又把连续空白折叠，于是 `  ## Next` 变成 `## Decision question` 下的行 `## Next`，与 compass 自带的 `## Next` 同名 → G8。`validateRunMdQuestion` 的 parseDocument/assertStructuralClean 没有查重名 heading（G8 是 structure gate 的语义检查）。

## 复现

`pnpm exec tsx runtime/round2-hunt/owner-pair-roundtrip/poc-question-collapse-cli.ts`（真实 CLI）
另：`poc-question-collapse.ts`（initRun/appendDecision 路径）

## 本该红的检查

BUG-842 的回归只测 `- phase:` 形状的问题；没有 `writeRunMd → readQuestion → writeCurrent → checkStructure` 的同一 question roundtrip witness。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-question-roundtrip.spec.ts :: `a leading-whitespace heading question is refused before the case is published`
- 必须保持：`- phase:` 问题被忽略、普通问题通过。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a leading-whitespace heading question is refused before the case is published" tests/lib/run/round2-question-roundtrip.spec.ts` -> Missing expected exception: question "  ## Next" must be refused at init
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-882-question-leading-whitespace-heading-g8` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/init.ts a/packages/bizsim-pack/src/lib/init.ts
index 46826454..61f5fe24 100644
--- b/packages/bizsim-pack/src/lib/init.ts
+++ a/packages/bizsim-pack/src/lib/init.ts
@@ -182,7 +182,7 @@ function renderValidatedRunMd(
   }
   // A question that begins as structure is parsed as something else even when the
   // document stays legal; refuse the shape before the round-trip check.
-  if (startsAsBlockStructure(question) || startsAsBlockStructure(question.trim())) {
+  if (startsAsBlockStructure(question)) {
     throw new Error(`question would be read as structure: ${JSON.stringify(question.slice(0, 40))}`)
   }
   // A legal document can still have swallowed the question: a heading-looking or
```

## 修复关联

- `packages/bizsim-pack/src/lib/init.ts`（`renderValidatedRunMd` / `startsAsBlockStructure`）
- `packages/bizsim-pack/src/lib/run-question.ts`（`readQuestion`）
- `packages/bizsim-pack/src/lib/gates/structure.ts`（G8）
- 契约：`openspec/specs/run/gates/spec.md`
