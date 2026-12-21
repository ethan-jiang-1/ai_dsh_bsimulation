---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-866: structure gate returns gate crashed: for corrupt or unreadable Basis sources

## 症状

干净 reviewed case 上破坏 Basis 输入后 `runGate(runDir, 'structure')`（以及 `all` / `full` / 含 structure 的组合）返回 `gate crashed:`：

```text
basis/sources.json empty          -> gate crashed: basis/sources.json is empty
basis/sources.json malformed JSON -> gate crashed: Expected property name or '}' in JSON at position 1 (line 1 column 2)
basis/sources.json null / []      -> gate crashed: basis/sources.json must be a JSON object
basis/sources.json {"sources":"x"}-> gate crashed: basis/sources.json sources must be an array
chmod 000 basis/BASIS.md          -> gate crashed: basis/BASIS.md is not a regular file
```

违反 `openspec/specs/run/gates/spec.md` "Case artifact reads stay contained and fail closed on wrong file kinds"：gate 必须返回数据，不得出现 `gate crashed:` 前缀，也不得漏掉 artifact 名。

## 根因

`checkStructure` 调 `basisDigest(runDir)` 未设防；`digest.ts` 的 `basisDigest` 把读/解析失败包成普通 `Error`（`describeArtifactProblem` / `canonicalLedger` 的 `new Error`），丢掉 ArtifactReadError 的 code/syscall。`evaluateGate`（`check.ts`）只把 `GrammarError` 与 `isArtifactReadError` 分类，其余落进 `gate crashed: ${errorMessageOf(error)}`。hostile-artifact 矩阵只喂 brief/final/pev/all，从未把 basis/sources.json 或 basis 文件喂给 structure。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F1 段，干净 seed）

## 本该红的检查

共享 hostile-artifact 矩阵没有 structure 的 basis 形状；没有「任何 gate 的 errors 都不含 `gate crashed:` / 绝对路径」的断言。新加的 direct-gate sweep 也只覆盖两个目录形状。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round2-gate-totality.spec.ts` :: `structure returns data for corrupt or unreadable Basis sources`
- 必须保持：合法 basis 的 digest 校验与所有 gate 结果。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/structure.ts`（`checkStructure` 调 `basisDigest`）
- `packages/bizsim-pack/src/lib/digest.ts`（`basisDigest` 错误分类）
- `packages/bizsim-pack/src/lib/check.ts`（`evaluateGate`）
- 契约：`openspec/specs/run/gates/spec.md` · `CHARTER §3`
