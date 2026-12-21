---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-886: runGates (plural) throws on a hostile artifact where runGate returns data

## 症状

legacy state（无 run_schema_version）+ `RUN_RECORD.md` 是目录时：

```text
runGate(runDir, 'brief')  -> {ok:false, errors:["RUN_RECORD.md: is a directory, not a regular file"]}
runGates(runDir, ['brief']) -> THREW Error EISDIR
```

`advance` 也经默认参数路径调用 `runGates(runDir, gates, undefined, …)`。违反 gates spec「A gate that reads a case artifact … SHALL NOT throw to the caller」。

## 根因

`check.ts` 的 `runGates` 签名默认参数 `version = runSchemaVersion(runDir)` 在函数体执行前求值；`runSchemaVersion` 在 legacy state 下会读 `RUN_RECORD.md`（目录 → ArtifactReadError 抛出）。Round 1 只给 `runGate` 包了 try/catch，`runGates` 没有；`advance` 显式传 undefined 又回到这个默认参数。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F4 段）

## 本该红的检查

没有 `runGates` 层的 totality 测试；direct-gate sweep 只测单个 gate 函数与 runGate。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/round2-gate-totality.spec.ts :: `runGates returns data for a legacy run with a directory RUN_RECORD.md`
- 必须保持：正常 runGates 聚合结果。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/check.ts`（`runGates` 默认参数）
- 契约：`openspec/specs/run/gates/spec.md`
