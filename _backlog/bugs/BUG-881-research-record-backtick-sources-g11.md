---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-881: research record writes a Sources row its own gate rejects (G11) via an unescaped backtick

## 症状

`bsim research record --url 'https://example.com/a`b' --license 'MIT`x' --freshness current --quality high` 返回成功（recordErr 为空）并把一行写进 basis/BASIS.md 的 `## Sources` 表；随后 `checkSources(runDir)` 返回：

```text
sourcesOk=false  G11: table under "Sources" row 2 has 3 cells, header has 8
checkBasis -> 同一 G11
```

单个 backtick 出现在 URL 与 license（两个不同列）时，`splitRow` 的行内代码配对吞掉 `|` 分隔符，8 列塌成 3 列。违反 G10/G11 与 basis spec「research record SHALL add each captured URL to sources.json」的 round-trip 契约。同一函数对 URL 反斜杠也未往返：`https://example.com/a\b` 被接受后 `checkSources` 报 `SRC-2 locator disagrees … a\\b vs a\b`。

## 根因

`packages/bizsim-pack/src/lib/research.ts` 的 `escapeMdCell` 只转义 `\\`、`|`、换行，不处理反引号。Round 1 修了 `ledger.ts:cell()`（BUG-837）与 brief writer（BUG-838）的同类问题，但 research record 的 writer 仍是独立实现：一列的单反引号与另一列的单反引号跨列配对。`checkSources` 也只会反转义 `\|`，不处理 `\\`/backtick。

## 复现

`pnpm exec tsx runtime/round2-hunt/owner-pair-roundtrip/poc-research-backtick.ts`

（plan url 含一个 backtick → research approve → research record 带 license 'MIT`x' → checkSources / checkBasis）

## 本该红的检查

没有 research record / `escapeMdCell` 的 writer→gate roundtrip witness；`checkSources` 从未被喂过含 backtick 或反斜杠的 URL 列。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-writer-roundtrip.spec.ts :: `research record round-trips a backtick and backslash URL through checkSources`
- 必须保持：普通 URL 的 Sources 行与 research record 行为。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/research.ts`（`escapeMdCell` / `research record`）
- `packages/bizsim-pack/src/lib/gates/sources.ts`（`checkSources`）
- 契约：artifact grammar G10/G11 · `openspec/specs/artifacts/basis/spec.md`
