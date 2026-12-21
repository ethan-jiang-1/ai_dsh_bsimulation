---
status: 调查中
opened: 2026-12-21
severity: P2
source: contract
fix: none
family: none
---

# BUG-900: Loader Config accepts non-string defaultWorkspace.env values; bootstrap then throws on .trim() and skips the fresh-home workspace

## 症状

openspec/specs/platform/host-boundary/spec.md — "The host entry satisfies Cordis Loader contract and config validation": unknown keys or invalid types SHALL fail in Loader before `apply`, while valid config reaches runtime consumers.

`Config['~standard'].validate({ defaultWorkspace: { env: { BSIM_AUTO_DEFAULT_WORKSPACE: 5, BSIM_WORKSPACE: 42 } } })` returns a value (no issue). At runtime `bootstrapDefaultWorkspace` throws `TypeError: ...trim is not a function`; `installDefaultWorkspaceBootstrap` catches it and only logs "default workspace bootstrap skipped", so a fresh home silently never gets its default workspace. Observed validation result and the downstream TypeError.

## 根因

`validateLeafGroup(value, 'defaultWorkspace', { ..., env: 'object' })` (`src/index.ts` L214/271) only checks the block is a plain object, never the map values, although `DefaultWorkspaceConfig.env` is typed `Record<string, string | undefined>`. The consumer does `(env.BSIM_AUTO_DEFAULT_WORKSPACE ?? '').trim()`.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-config-env-types.ts`

## 本该红的检查

`tests/lib/host/host-apply.spec.ts` / `tests/contracts/dsh-loader-composition.spec.ts` cover unknown keys and top-level wrong types, not nested `defaultWorkspace.env` map values (the one map-typed config field).

## 修复编组

- 编组: solo
- 不并组: none

## 修好判据

- 永久回归: tests/lib/host/host-apply.spec.ts :: Loader config rejects a non-string defaultWorkspace.env value
- 必须保持：Valid env maps (string values) still validate; unknown keys still fail.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/index.ts` (`validateHostConfig`)
- `packages/bizsim-pack/src/host/default-workspace.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

