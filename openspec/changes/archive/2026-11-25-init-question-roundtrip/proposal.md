# Proposal: init-question-roundtrip

## Why

- `BUG-276`: `bsim init --question '# Foo bar'` passed the old checks (non-empty, one line) and rendered a *structurally legal* RUN.md whose `## Decision question` section was empty — the heading line was parsed as a heading, so `readQuestion` returned `''` and the case showed `(H0 pending)`.
- Shared contract: a question is accepted only if it reads back verbatim from the case after H0; a shape that the grammar would reinterpret is refused at init.

## 可观察断言

- 入口: `bsim init --question …` 与 H0 confirm 后的 `readQuestion`
- 看到: 行首 `#`/`<!--`/围栏/四空格缩进的问题在 init 阶段被具名拒绝、不留下案例目录；含 CJK/emoji/`>`/行内代码/`#hashtag` 的普通问题照常接受，并在 H0 后原样读出。
- 反例: 回退形状检查或读回校验，`a structural single-line question is refused or read back verbatim after H0 confirm` 立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/init.mjs`: `writeRunMd` 在结构自检后加"形状"检查（行首结构形态即拒）与"读回一致"检查（`sectionBody('Decision question').trim()` 必须等于问题）。
- `packages/bizsim-pack/src/lib/read.mjs`: 损坏 JSON 的具名消息回到 `must be a JSON object`（既有契约）。
- `tests/cli/lifecycle.e2e.mjs`: 一个永久回归。
- 明确不做：不改问题在 RUN.md 的模板位置、不改 `(H0 pending)` 的三种来源、不改合法问题的字节。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: an accepted question reads back verbatim.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/read.mjs`, `tests/cli/lifecycle.e2e.mjs`
- Compatibility: legal questions are unchanged; only structural shapes are refused.
- Acceptance: the CLI/run suites, `backlog:prove-red BUG-276`, `verify:fast`.

## Decomposition

- source_issue: `BUG-276-question-structure-lost-after-confirm`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one invariant: accepted means readable.
- not_split_because: one writer, two checks.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/init.mjs`
- seam: gate
- bounded question: Does every accepted question survive H0 verbatim?
- adjacent contracts: `sectionBody`, `readQuestion`, `assertStructuralClean`.
- evidence seam: `tests/cli/lifecycle.e2e.mjs`
- not in scope: the RUN.md template.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/init.mjs`
- discovery entry: `tests/cli/lifecycle.e2e.mjs`
- earliest capture layer: `tests/cli/lifecycle.e2e.mjs` (`e2e`)
