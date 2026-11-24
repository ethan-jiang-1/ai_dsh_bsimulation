# Proposal: init-question-structural-safety

## Why

- `BUG-257`: `bsim init --question <text>` only rejected an empty or multi-line value, then interpolated the raw text into `RUN.md`. A question that is itself Markdown structure — a bare fence, an unclosed `<!--`, or a row of pipes — produced a RUN.md whose artifact grammar was already broken, and `bsim init` still exited `0`. The case then read as `INVALID` in `bsim list` and `checkFrame` could never pass, so the run died at intake with no way forward.
- Shared contract: `bsim init` validates every input before the first write and never publishes a case whose own artifacts violate the grammar.

## 可观察断言

- 入口: `bsim init --workspace <dir> --bp <path> --type <t> --question <text>`
- 看到: ` ``` `、`a <!-- b`、`| a | b |` 这类会改变 RUN.md 结构的问题在 init 阶段以非零退出并点名 `question`，且 `runs/` 下不留下 `case-*` 目录；普通问题仍 `exit 0`，H0 确认后 `readQuestion` 原样读回。
- 反例: 若移除 `writeRunMd` 的结构自检，`tests/cli/lifecycle.e2e.mjs` 的对应回归立即变红（init 退出 0）。

## What Changes

- `packages/bizsim-pack/src/lib/init.mjs`: `writeRunMd` validates the rendered RUN.md with `assertStructuralClean(parseDocument(text))` before writing, and raises `question cannot be written into RUN.md: …`.
- `tests/cli/lifecycle.e2e.mjs`: one permanent regression covering the three structural questions, the absent case directory, and the happy path read-back.
- 明确不做：不改空/多行问题的既有拒绝消息、不改 `readQuestion`、不改 RUN.md 模板。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: `bsim init` refuses a question that would make RUN.md structurally invalid.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/init.mjs`, `tests/cli/lifecycle.e2e.mjs`
- Compatibility: every question that renders a legal RUN.md is accepted exactly as before; only structural input is refused earlier and with a named cause.
- Acceptance: `node --test tests/cli/lifecycle.e2e.mjs tests/cli/case-creation.e2e.mjs tests/cli/commands-errors.e2e.mjs`, `backlog:prove-red BUG-257…`, `verify:fast`.

## Decomposition

- source_issue: `BUG-257-init-question-raw-markdown-corrupts-run-md`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one contract: init writes only grammar-legal artifacts.
- not_split_because: the interpolation and its self-check are one write path.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/init.mjs`
- seam: protocol
- bounded question: Does `bsim init` refuse a question that would make RUN.md structurally invalid, name it, and leave no case directory, while a legal question still reads back after H0?
- adjacent contracts: `readQuestion`/`readQuestionSafe`, `(H0 pending)`, `RUN.md` template placeholders.
- evidence seam: `tests/cli/lifecycle.e2e.mjs`
- not in scope: the question's semantics, the template, the CLI flag parsing.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/init.mjs`
- discovery entry: `tests/cli/lifecycle.e2e.mjs`
- earliest capture layer: `tests/cli/lifecycle.e2e.mjs` (`e2e`)
