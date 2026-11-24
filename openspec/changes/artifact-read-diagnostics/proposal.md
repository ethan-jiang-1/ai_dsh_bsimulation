# Proposal: artifact-read-diagnostics

## Why

- `BUG-277`: `bsim digest` read `basis/BASIS.md`/`basis/basis.json` through the raw reader and `bsim calc` rendered `ENOENT` with an absolute path, so a user checking a run before those artifacts exist saw a kernel error instead of "not reached yet".
- `BUG-278`: `bsim status` let an `EISDIR` from a compass-read artifact (`decisions/DECISIONS.md`, `human/FEEDBACK.md`) escape to the CLI top, so an unreadable artifact looked like a crash.
- Shared contract: a command names a missing or unreadable artifact, relative to the case, and exits non-zero; a kernel errno never reaches the user.

## 可观察断言

- 入口: `bsim digest`、`bsim calc`、`bsim status`
- 看到: 缺 `basis/BASIS.md`/`basis/basis.json`/`scenarios/model.json` 时命令以非零退出并报 `… is missing; this run has not reached the … phase`；`decisions/DECISIONS.md` 或 `human/FEEDBACK.md` 是目录时 `bsim status` 报 `<rel> is a directory, not a regular file` 并以 `2` 退出；不再出现 `ENOENT`/`EISDIR`。
- 反例: 回退分类读取，两个回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/digest.mjs`: `basisDigest` 用 `readTextResult` 并具名报缺。
- `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`: 缺失工件具名，`describeReadFailure` 只用于非缺失。
- `packages/bizsim-pack/src/lib/ledger.mjs`: `pendingBlockRequest` 用 `caseFiles.kind` 判类型，向调用方报告而不再抛 errno。
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`: `status` 收集 compass 读取的具名问题并以 `2` 退出。
- `tests/cli/commands.spec.mjs`, `tests/cli/commands-errors.e2e.mjs`: 每卡一个永久回归。
- 明确不做：不改 digest 值、不改 calc 公式语义、不改 status 的 JSON 输出。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: a command names a missing/unreadable artifact and exits non-zero.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/digest.mjs`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `tests/cli/commands.spec.mjs`, `tests/cli/commands-errors.e2e.mjs`
- Compatibility: a ready Basis and a healthy case print the same bytes.
- Acceptance: the CLI/run suites, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-277-digest-calc-raw-enoent`
- change_count: 1
- this_change: none
- carried_issues: `BUG-278-status-raw-eisdir`
- why_this_many: one family: a command read must classify, not leak errno; 2 cards.
- not_split_because: both are the same read-classification contract at three command entry points.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/digest.mjs`, `packages/bizsim-pack/scripts/bsim/commands/{calc,lifecycle}.mjs`
- seam: protocol
- bounded question: Does every command name a missing/unreadable artifact and exit non-zero?
- adjacent contracts: `readTextResult`, `caseFiles.kind`, `pendingBlockRequest`.
- evidence seam: `tests/cli/commands.spec.mjs`, `tests/cli/commands-errors.e2e.mjs`
- not in scope: digest values, calc semantics, status JSON.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/digest.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- discovery entry: `tests/cli/commands.spec.mjs`
- earliest capture layer: `tests/cli/commands.spec.mjs` (`spec`)
