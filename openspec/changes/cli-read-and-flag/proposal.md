# Proposal: cli-read-and-flag

## Why

- `BUG-271`: `bsim index` read the existing `INDEX.md` without classifying the read; a directory or an unreadable file escaped as a raw `EISDIR`/`EACCES` stack instead of a named refusal.
- `BUG-272`: `bsim trace --tail abc` accepted the value; the renderer silently fell back to its default, so a typo produced a plausible trace with no diagnostic.
- Shared contract: a CLI command validates its flags and classifies its reads — a bad input or an unreadable artifact is a named exit, never a silent default or a stack.

## 可观察断言

- 入口: `bsim index --workspace <dir>` 与 `bsim trace <run> --tail <n>`
- 看到: `INDEX.md` 是目录或不可读时 `bsim index` 以非零退出并报 `INDEX.md is a directory, not a file`；`--tail abc` 以退出码 2 报 `--tail must be a non-negative integer`；合法索引与合法 tail 行为不变。
- 反例: 回退读归类或 flag 校验，两个回归立即变红。

## What Changes

- `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`: `index` 用 `caseFiles.kind` 区分 missing/file/dir/unreadable 并具名拒绝。
- `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`: `trace` 在 `requireDir` 前校验 `--tail` 为十进制非负整数。
- `tests/cli/runs.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`: 每卡一个永久回归。
- 明确不做：不改索引生成器的内容、不改 trace 的正文/节流语义、不改其它 boolean flag。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: a CLI read/flag failure is a named exit.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`, `tests/cli/runs.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`
- Compatibility: legal invocations unchanged.
- Acceptance: the CLI suites, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-271-index-raw-eisdir-on-directory`
- change_count: 1
- this_change: none
- carried_issues: `BUG-272-trace-tail-ignores-bad-value`
- why_this_many: one family: a CLI command refuses malformed input/artifacts by name; 2 cards.
- not_split_because: both are "the command lets an out-of-contract input reach the renderer/fs", in two commands.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `ledger.mjs`
- seam: protocol
- bounded question: Does every CLI command turn a bad flag or unreadable artifact into a named exit?
- adjacent contracts: `caseFiles.kind`, `validateFlags`, `traceFacts`.
- evidence seam: `tests/cli/runs.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`
- not in scope: the index body, the trace body.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`
- discovery entry: `tests/cli/runs.e2e.mjs`
- earliest capture layer: `tests/cli/runs.e2e.mjs` (`e2e`)
