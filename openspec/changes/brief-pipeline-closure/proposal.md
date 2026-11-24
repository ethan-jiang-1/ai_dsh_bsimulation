# Proposal: brief-pipeline-closure

## Why

- `BUG-250`: `validateBrief` accepted `against.dissent: [null]` and `against.red_team: ["x"]` because `validateAgainst` only checked array lengths. Every downstream consumer (`renderBriefText`, `writeBrief`, `bsim brief`, `briefDocument`, `decisionDocument`) dereferences `item.claim` / `item.lens`, so an accepted brief crashed the CLI, the renderer, and the cockpit surface.
- `BUG-251`: `readRegion` searched the raw line for `<!-- bizsim:brief:start -->`, so an inline-code mention of the marker won the match and `writeBrief` overwrote the prose around it; `renderChange` interpolated `change[].variable` and the other cells without escaping `|`, so `writeBrief` could write a table its own `checkBrief` rejected with `G11`; and `gates/brief.mjs` / `gates/final.mjs` let that `GrammarError` escape instead of returning `{ ok: false, errors }`.
- Shared contract: the brief pipeline is closed under its own artifacts — what `validateBrief` accepts, the renderer can render; what the renderer writes, the grammar and the gates can read; and a gate returns data, never a raw grammar exception.

## 可观察断言

- 入口: `bsim brief <run> --write`、`runGate(run, 'brief'|'final')`、`briefDocument`/`decisionDocument` (cockpit client)
- 看到: `assessment/DECISION.json` 的 `against.dissent[]`/`against.red_team[]` 出现非对象元素时，`validateBrief` 报 `against.dissent[<i>]: must be an object`、readiness 为 `not_ready`、brief 门禁返回 `ok:false` 且渲染器拒绝写入；`writeBrief` 产出的 change 表格把单元格里的 `|` 转义为 `\|` 并可被 `checkBrief` 原样读回；正文里的行内代码 marker 不再被当作区域起点；畸形文档让门禁返回错误行而非抛出 `GrammarError`。
- 反例: 若回退 `validateAgainst` 的对象校验、`readRegion` 的结构判定、`renderChange` 的转义或门禁的 `try/catch`，`tests/lib/gates/brief.e2e.mjs` 与 `tests/contracts/cockpit-documents.spec.mjs` 的对应回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/brief-core.mjs`: `validateAgainst` rejects a non-object row in `against.dissent[]` / `against.red_team[]` naming the index.
- `packages/bizsim-pack/src/lib/brief-render.mjs`: `readRegion` accepts a marker only as a standalone structural line (not fenced, not inside an HTML comment); `renderChange` escapes `|` as `\|` and folds newlines inside every table cell.
- `packages/bizsim-pack/src/lib/document.mjs`: export `scanStructure` so a caller reads the parser's fence/comment classification instead of re-implementing it.
- `packages/bizsim-pack/src/lib/gates/brief.mjs` and `packages/bizsim-pack/src/lib/gates/final.mjs`: convert a `GrammarError` from region reading into an error row.
- `packages/bizsim-pack/src/client/surfaces/brief.mjs`: the two `against` maps skip non-object rows instead of dereferencing them.
- 明确不做：不改变合法 brief 的渲染字节（除 `|`/换行转义）、不改 `brief_digest` 计算、不引入 Markdown 渲染依赖。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `decision-brief`: validation covers every authored row; rendered table cells escape the grammar's separator; the region marker is structure, not a mention; a gate returns data for a malformed document.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/client.js` (built)
- Compatibility: valid briefs render identically except that a `|` in a table cell is now escaped; a marker must be on its own line (the writer always emits it that way).
- Acceptance: `node --test tests/lib/gates/brief.e2e.mjs tests/contracts/cockpit-documents.spec.mjs tests/lib/gates/artifact-gates.spec.mjs`, `node tools/build/client.mjs`, `node checks/test/census.mjs`, `backlog:prove-red` for `BUG-250` and `BUG-251`, `verify:fast`.

## Decomposition

- source_issue: `BUG-250-brief-validate-against-allows-null-elements`
- change_count: 1
- this_change: none
- carried_issues: `BUG-251-brief-render-inline-code-region-and-pipe-break`
- why_this_many: one contract family: the brief pipeline is closed across validate → render → grammar → gate; 2 cards, one landing.
- not_split_because: the validator gap and the renderer/grammar gap fail through the same two artifacts (`assessment/DECISION.json` and the marked region) and the same two gates; splitting them would land a fix whose own round-trip test still crashes.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`
- seam: gate
- bounded question: Is the brief pipeline closed — validate accepts only renderable rows, the renderer writes grammar-legal cells, the marker is structure, and the gates return data on a malformed document?
- adjacent contracts: `document.mjs` (`scanStructure`, G4/G10/G21), `gates/brief.mjs`, `gates/final.mjs`, cockpit `briefDocument`/`decisionDocument`.
- evidence seam: `tests/lib/gates/brief.e2e.mjs`, `tests/contracts/cockpit-documents.spec.mjs`
- not in scope: a full CommonMark renderer, `brief_digest` redefinition, prose grading.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`
- discovery entry: `tests/lib/gates/brief.e2e.mjs`
- earliest capture layer: `tests/lib/gates/brief.e2e.mjs` (`spec`/`e2e` suite)
