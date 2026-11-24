# Proposal: decision-note-digest

## Why

- `BUG-274`: `appendDecision` concatenated the user note before the machine facts, and `decisionNoteValue` returns the first `key=value` match. A `--note` containing `basis_digest=…` therefore shadowed the recorded `--digest`, so the authorize gate read the note.
- Shared contract: a machine fact recorded in the ledger note is authoritative over user text; a note cannot rewrite the fact a gate reads.

## 可观察断言

- 入口: `bsim decide --type basis_authorize --option approve --digest <d> --note "basis_digest=<other>"` 与 `bsim check --gate authorize`
- 看到: `--digest` 与 note 冲突时门禁按 `--digest` 判定（错误 digest 失败、正确 digest 通过），note 文本不再影响事实读取；普通 note（含 `;`/`|`/CJK）落盘与解析不变。
- 反例: 回退 note 顺序，`a note cannot shadow the recorded basis_digest` 立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/ledger.mjs`: `noteText` 改为 `[...facts, note]`，机器事实在前。
- `tests/lib/run/human-control.e2e.mjs`: 一个永久回归（两半：错误 digest + 影子 note 失败；正确 digest + 影子 note 通过）。
- 明确不做：不改 `decisionNoteValue` 的解析规则、不改 note 的存储格式、不改历史行。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: a machine fact precedes the user note in a decision row.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ledger.mjs`, `tests/lib/run/human-control.e2e.mjs`
- Compatibility: a note without `key=value` facts keeps its bytes; the fact text is unchanged, only its position.
- Acceptance: the run/gates suites, `backlog:prove-red BUG-274`, `verify:fast`.

## Decomposition

- source_issue: `BUG-274-decision-note-shadows-digest`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one contract: facts precede notes.
- not_split_because: one line in one owner.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ledger.mjs`
- seam: protocol
- bounded question: Does the recorded machine fact win over a note that repeats its key?
- adjacent contracts: `decisionNoteValue`, `authorize` gate.
- evidence seam: `tests/lib/run/human-control.e2e.mjs`
- not in scope: the note format, history.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/ledger.mjs`
- discovery entry: `tests/lib/run/human-control.e2e.mjs`
- earliest capture layer: `tests/lib/run/human-control.e2e.mjs` (`e2e`)
