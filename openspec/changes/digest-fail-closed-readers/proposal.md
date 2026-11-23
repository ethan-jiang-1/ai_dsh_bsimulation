# Proposal: digest-fail-closed-readers

## Why

- `BUG-237`: `packages/bizsim-pack/src/lib/digest.mjs` wraps `readState(runDir)` in a blanket `try { ... } catch { version = 1; }` inside `basisDigest` and wraps `JSON.parse(text)` in `catch { return text; }` inside `canonicalLedger`. When `state.json` is corrupt/escaping or `basis/sources.json` is `null`/invalid JSON, `bsim digest` silently exits `0` with a degraded v1 hash instead of failing closed.

## 可观察断言

- 入口: `bsim digest <runDir>` (`basisDigest` / `canonicalLedger`)
- 看到: `state.json` 损坏/越界/不可读或 `basis/sources.json` 为 `null`/非对象 JSON 时，命令非零退出并报明确的解析或对象契约错误；仅 `state.json` 真实缺失（`ENOENT`）时保留 `version = 1` 默认值。
- 反例: 若回退 `basisDigest` 或 `canonicalLedger` 的 fail-closed 检查，`adversarial-matrix.e2e.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/digest.mjs`: distinguish absent `state.json` (`status === 'absent'`) from corrupt, escaping, or unreadable `state.json` via `readJsonObject` + `readState`; parse `basis/sources.json` in `canonicalLedger` via `parseJsonObject` and reject non-object source items or non-array `sources`.
- `tests/cli/adversarial-matrix.e2e.mjs`: add `bsim digest refuses corrupt state.json and non-object sources.json`.
- 明确不做：不改变合法 v1/v2 `state.json` 与合法 `basis/sources.json` 的摘要计算值，也不改变 `canonicalBasisText` 对无 Sources 表的历史 Basis 文本的兼容处理。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: require `basisDigest` and `canonicalLedger` to fail closed on corrupt/escaping/unreadable `state.json` and malformed/non-object `basis/sources.json`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/digest.mjs`, `tests/cli/adversarial-matrix.e2e.mjs`
- Compatibility: valid v1/v2 cases and missing-`state.json` unit fixtures produce byte-identical digests.
- Acceptance: `node --test tests/cli/adversarial-matrix.e2e.mjs tests/lib/gates/sources.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/run/run.spec.mjs`, `pnpm backlog:prove-red BUG-237-digest-swallows-corrupt-state-and-sources`.

## Decomposition

- source_issue: `BUG-237-digest-swallows-corrupt-state-and-sources`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix covering `digest.mjs` fail-closed state and sources reading.
- not_split_because: one card, one module (`digest.mjs`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/digest.mjs`
- seam: protocol
- bounded question: Does `basisDigest` fail closed on corrupt/escaping `state.json` and non-object `basis/sources.json` while preserving `ENOENT` v1 default?
- adjacent contracts: `readJsonObject`, `parseJsonObject` (`read.mjs`), `readState` (`state.mjs`).
- evidence seam: `tests/cli/adversarial-matrix.e2e.mjs`.
- not in scope: `canonicalBasisText` Sources-table absence fallback; static AST linter rules (`Wave 4`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/digest.mjs`
- discovery entry: `tests/cli/adversarial-matrix.e2e.mjs`
- earliest capture layer: `tests/cli/adversarial-matrix.e2e.mjs` (`e2e`)
