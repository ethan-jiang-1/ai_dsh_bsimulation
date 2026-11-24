# Proposal: pack-identity-and-export

## Why

- `BUG-267`: `compareAgentPack` compared only the selected digest plus the version, so a case whose `agent_pack` name or `assetsDigest` differed — a renamed pack or swapped assets with the same behaviour — still reported `match`.
- `BUG-268`: the export skip set was name/suffix based and never recognised a DSH session log (`session.v<N>.jsonl[.zstd]`); a log copied into the case tree was exported, while `manifest.excluded` claimed `session-log` was excluded.
- Shared contract: a case's agent identity is the whole tuple, and a case archive never carries execution trace.

## 可观察断言

- 入口: `bsim check <run> --gate agent-pack` 与 `bsim export <run> --out <tar>`
- 看到: `agent_pack` 的 `name`/`version`/`digest`/`assetsDigest` 任一不符即 `mismatch`；案例树里出现 `session.v19.jsonl` 时导出的 tar 不含该文件，`manifest.excluded` 与实际一致；正常案例的导出与身份判决不变。
- 反例: 回退身份四元组或会话日志排除，两个回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/pack-id.mjs`: `match` 要求 name、version、behavior digest、assets digest 全部相等。
- `packages/bizsim-pack/src/lib/session-log.mjs`: 导出 `isSessionLogName`（复用既有 `LOG_NAME`）。
- `packages/bizsim-pack/src/lib/case-export.mjs` / `case-ops.mjs`: `collectCaseFiles` 支持名字谓词，导出用它排除会话日志。
- `tests/lib/gates/agent-pack.e2e.mjs`, `tests/cli/export.e2e.mjs`: 每卡一个永久回归。
- 明确不做：不改 `accept-pack` 的接受语义、不改 manifest 的其余排除项、不改 tar 格式。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `distribution`: a case's agent identity is the whole tuple.
- `run-protocol`: a case archive excludes DSH session logs.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `tests/lib/gates/agent-pack.e2e.mjs`, `tests/cli/export.e2e.mjs`
- Compatibility: a genuine match and a clean export are unchanged.
- Acceptance: the pack/export suites, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-267-pack-gate-ignores-name-and-digests`
- change_count: 1
- this_change: none
- carried_issues: `BUG-268-export-includes-session-log`
- why_this_many: one family: the case's identity and its archive are the same provenance boundary; 2 cards.
- not_split_because: both are "what belongs to a case" at the pack/archive boundary.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`
- seam: protocol
- bounded question: Does a case carry exactly its own identity and never foreign trace?
- adjacent contracts: `accept-pack`, `manifest.excluded`, `collectCaseFiles`.
- evidence seam: `tests/lib/gates/agent-pack.e2e.mjs`, `tests/cli/export.e2e.mjs`
- not in scope: the accept semantics, the tar format.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/pack-id.mjs`
- discovery entry: `tests/lib/gates/agent-pack.e2e.mjs`
- earliest capture layer: `tests/lib/gates/agent-pack.e2e.mjs` (`spec`)
