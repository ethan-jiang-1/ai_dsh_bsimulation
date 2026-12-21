---
status: 调查中
opened: 2026-12-21
severity: P2
source: contract
fix: none
family: none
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

- 编组: solo
- 不并组: BUG-866..869: gate 读取 totality 家族；此卡是复数入口的默认参数抛错

## 修好判据

- 永久回归: tests/lib/gates/hostile-artifact-matrix.spec.ts :: `runGates returns data for a legacy run with a directory RUN_RECORD.md`
- 必须保持：正常 runGates 聚合结果。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/check.ts`（`runGates` 默认参数）
- 契约：`openspec/specs/run/gates/spec.md`
