# Proposal: setup-create-after-preflight

## Why

`openspec/specs/platform/deployment/spec.md` (`Setup validates the profile and records an installed deployment`) specifies that `bsim setup --create` SHALL NOT leave a created workspace on failure (including when the profile lacks `dsh-bizsim-pack`). However, `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` currently invokes `assertWorkspace(..., { create: true })` before `ensureWebProfile` and the pack/CLI/skill preflight checks, and `tests/cli/setup-boundaries.e2e.mjs` asserts that pre-check directory creation.

## 可观察断言

- 入口: `bsim setup --home <dir> --profile bizsim --workspace <new-ws> --create`
- 看到: 当目标 profile 缺失 `dsh-bizsim-pack`（或其他 preflight 失败）时，命令非零退出且 `<new-ws>` 未被创建；仅当全部 preflight 通过后才创建 `<new-ws>` 并写出 `setup.json`。
- 反例: 若把 `assertWorkspace(..., { create: true })` 留在 profile 检查前，则 `tests/cli/setup-boundaries.e2e.mjs` 中“missing pack leaves no created workspace”用例立即变红。

## What Changes

- 将 `setup.mjs` 中 `--workspace --create` 的目录创建推迟到 profile、`dsh-bizsim-pack` 依赖、`cli.mjs` 与 preset `SKILL.md` preflight 全部通过之后；保留 `ensureDirectory(home)` 之前的 `assertWorkspaceBoundary` 只读边界校验（受保护根目录拒写不碰 `home`）。
- 同步更新 `tests/cli/setup-boundaries.e2e.mjs`，将旧反向断言替换为“profile/pack 检查失败时不创建也不遗留 workspace 目录”。
- 明确不做：不修改 `platform/deployment/spec.md`（本变更使其实现与测试符合既有 spec）；不更改 `ensureDirectory(home)` 或 `vendor/dsh` 行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `tests/cli/setup-boundaries.e2e.mjs`
- Compatibility: fixes spec non-conformance on failed `--create` runs; successful `--create` behavior unchanged
- Acceptance: `tests/cli/setup-boundaries.e2e.mjs` + `tests/cli/setup.e2e.mjs`

## Decomposition

- source_issue: `2026-12-03-setup-create-spec-vs-test-contradiction`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 单一能力 `platform/deployment` 内的契约对齐（既有 spec 已规定行为，只需代码与测试符合 spec）。
- not_split_because: `setup.mjs` 调整创建时机与 `setup-boundaries.e2e.mjs` 同步更新属于同一原子契约修复。
- landing_order: setup-create-after-preflight

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`
- seam: distribution
- bounded question: `bsim setup --create` 应先做只读边界校验并在 profile/pack preflight 全部通过后再创建目录，还是在 profile 检查前提前建目录？
- adjacent contracts: `packages/bizsim-pack/src/lib/workspace.mjs#assertWorkspaceBoundary`
- evidence seam: `tests/cli/setup-boundaries.e2e.mjs` (CLI e2e)
- not in scope: `openspec/specs/platform/deployment/spec.md` 条款改写、`vendor/dsh`
- triggered policies: `openspec/methods/issues-to-openspec.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`
- discovery entry: `bsim setup --help`
- earliest capture layer: `tests/cli/setup-boundaries.e2e.mjs`
