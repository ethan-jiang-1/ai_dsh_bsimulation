# Proposal: restore-sidecar-containment

## Why

- `BUG-245`: `readOptionalJson` in `packages/bizsim-pack/src/lib/case-ops.mjs` read `.archive/<name>.json` via raw `fs.readFileSync` and `JSON.parse`, following symlinks pointing outside `.archive` and accepting `null`, arrays, or scalars as valid/absent sidecars during `bsim restore`.

## 可观察断言

- 入口: `bsim restore <archived>` / `restoreCase`
- 看到: 当归档 sidecar `.json` 为符号链接、非普通文件、或 `null`/`[]`/标量 JSON 时，`restoreCase` 拒绝恢复并报错 `invalid archive sidecar`，案例与 sidecar 保持原位。
- 反例: 若回退 `readOptionalJson` 为裸 `fs.readFileSync` + `JSON.parse`，`case-archive.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/case-ops.mjs`: update `readOptionalJson` to `lstatOrNull` first (returning `null` only when absent, refusing symlinks and non-regular files) and validate JSON via `parseJsonObject` (rejecting `null`, arrays, and scalars).
- `tests/lib/case/case-archive.spec.mjs`: add `restore refuses a symlinked or non-object archive sidecar`.
- 明确不做：不改变 sidecar 真实缺失（`ENOENT`）时回退 `--to`/默认命名的恢复逻辑与 `_audit.jsonl` 写入。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `deployment`: require `restoreCase` / `readOptionalJson` to refuse symlinked, non-regular, and non-object JSON archive sidecars while keeping absent-sidecar fallback intact.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-ops.mjs`, `tests/lib/case/case-archive.spec.mjs`
- Compatibility: valid object sidecars and genuinely absent sidecars unchanged.
- Acceptance: `node --test tests/lib/case/case-archive.spec.mjs`, `pnpm backlog:prove-red BUG-245-restore-follows-symlink-or-non-object-sidecar`.

## Decomposition

- source_issue: `BUG-245-restore-follows-symlink-or-non-object-sidecar`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `readOptionalJson` sidecar symlink and object-JSON containment.
- not_split_because: single owner (`case-ops.mjs#readOptionalJson`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-ops.mjs`
- seam: protocol
- bounded question: Does `readOptionalJson` refuse symlinked or non-object JSON archive sidecars before `restoreCase` moves directories?
- adjacent contracts: `restoreCase` (`case-archive.mjs`), `parseJsonObject` (`read.mjs`).
- evidence seam: `tests/lib/case/case-archive.spec.mjs`.
- not in scope: `_run-settings.json` (`BUG-234`), `calc`/`research`/`import` (`BUG-236`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/case-ops.mjs`
- discovery entry: `tests/lib/case/case-archive.spec.mjs`
- earliest capture layer: `tests/lib/case/case-archive.spec.mjs` (`spec`)
