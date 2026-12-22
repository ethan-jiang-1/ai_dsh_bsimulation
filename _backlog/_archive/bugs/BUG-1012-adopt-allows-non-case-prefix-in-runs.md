---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-case-archive-tar
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1012-adopt-allows-non-case-prefix-in-runs: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1012: bsim adopt without --slug writes non-case-* directories into runs/

## 症状

将名为 `foreign-bundle`（无 `case-` 前缀）的外部案件目录执行 `bsim adopt foreign-bundle --workspace <ws>`（不传 `--slug`）时，命令直接把案件拷贝到 `<ws>/runs/foreign-bundle`，违反 `<workspace>/runs/case-*` 的运行集命名契约（对照 `importCase` 在 `packages/bizsim-pack/src/lib/case-export.ts` 明确拒绝 `runs/` 下不以 `case-` 开头的目标目录，以及 `initRun` 强制 `case-<slug>`）。

另外记录相邻缺陷：`adopt.ts` 的 `isRun()` 仅检查 `exists('state.json')`，未在 `--move` 调用 `removePathForce(resolvedSource)` 前校验 `state.json` 合法性。

## 根因

Trigger → mechanism → symptom：
- `adopt.run`（`packages/bizsim-pack/scripts/bsim/commands/adopt.ts`）在 `slug === null` 时直接使用 `path.basename(resolvedSource)` 作为目标目录名，未要求或规范化 `case-` 前缀（仅拒绝 `.`/`_` 开头）。
- 随后 `withCaseMove` 和 `assertRunSetChild` 只校验父目录名为 `runs`，未校验叶子目录名匹配 `case-*`。

Owner：`packages/bizsim-pack/scripts/bsim/commands/adopt.ts`（`adopt`）。

Boundary：
- 源目录名本身已为 `case-*`（或显式传入合法 `--slug`）的 adopt 必须继续成功。
- 源目录含 symlink 或目标已存在时仍必须拒绝。

## 复现

在隔离临时目录用 `initRun` 创建名为 `foreign-bundle` 的案件目录，执行 `adopt.run({ positional: ['adopt', src], flags: { workspace: ws } })`（`laneC-repro.ts` C-16）。

观察输出：

```text
C-16 OBSERVED: {
  out: '{\n' +
    '  "source": ".../foreign-bundle",\n' +
    '  "target": ".../ws-c16/runs/foreign-bundle",\n' +
    '  "moved": false\n' +
    '}'
}
```

预期输出：拒绝无 `case-` 前缀的源目录名并提示传 `--slug <s>`（与 `importCase` 契约一致）。

## 本该红的检查

**缺失检查面：空间/命名边界**。`tests/lib/case/adopt.spec.ts` 中测试夹具均使用 `case-*` 目录名或显式 `--slug`，未测试无 `case-` 前缀且省略 `--slug` 的情形。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/adopt.spec.ts` :: `adopt refuses a non-case-* directory name when --slug is omitted`
- boundary：`case-*` 源目录与显式 `--slug` 均保持正常导入。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/case/adopt.spec.ts -t "adopt refuses a non-case-* directory name when --slug is omitted"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/case/adopt.spec.ts -t "adopt refuses a non-case-* directory name when --slug is omitted"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1012-adopt-allows-non-case-prefix-in-runs` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
index 88d62b4b..84d38546 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.ts
@@ -60,9 +60,6 @@ export const adopt = {
         lockSource: flags.move === true,
       },
       () => {
-        if (!/^case-/.test(name)) {
-          throw new Error(`adopted directory inside runs/ must start with "case-" (got "${name}"); pass --slug <slug>`)
-        }
         const target = path.join(runs, name)
         if (!isRun(resolvedSource)) throw new Error(`${resolvedSource} is not a run bundle (no state.json)`)
         const runsExisted = pathExists(runs)
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`
- `packages/bizsim-pack/src/lib/case-export.ts`（`importCase`）
- `tests/lib/case/adopt.spec.ts`
