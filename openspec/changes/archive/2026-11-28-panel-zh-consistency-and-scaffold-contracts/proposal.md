# Proposal: panel-zh-consistency-and-scaffold-contracts

## Why

In real Chinese-language runs (`BUG-320`), missing contract hints in `scaffold/` / Lead skills and an English-only regex inside `checkChairConsistency` (`packages/bizsim-pack/src/lib/gates/panel.mjs`) caused recurring gate failures and extra reverse-engineering reads:
1. When panelist verdicts differed on `language: zh` runs, `checkChairConsistency` required literal English words (`mixed` or `split`) in `PANEL.md` `## Consensus`, rejecting natural Chinese split summaries even when disagreement and dissent were clearly documented.
2. `scaffold/templates/run/` lacked `assessment/ASSESSMENT.template.md` with the required `<!-- bizsim:brief:start/end -->` markers, and `simulate/SKILL.md` omitted the exact 5-value verdict enum (`strong_support|support|conditional|oppose|strong_oppose`).

## 可观察断言

- 入口: 在裁决存在分歧的中文案例中执行 `bsim check <run> --gate panel`；以及从 `scaffold/templates/run/assessment/ASSESSMENT.template.md` 初始化并查看 `simulate`/`synthesize` 技能。
- 看到: `PANEL.md` 用中文明确表达分歧与 dissent 时 `check:panel` 通过，但裁决不同却写“全票一致/无异议”或 dissent 为“无”时仍拒批；`ASSESSMENT.template.md` 携带完整 brief 标记，`simulate/SKILL.md` 写明 5 值 `verdict` 枚举。
- 反例: 若回退 `checkChairConsistency` 为仅认 `/\b(mixed|split)\b/`，`tests/lib/gates/gates.spec.mjs` (`checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity`) 必红。

## What Changes

- Broaden `checkChairConsistency` in `packages/bizsim-pack/src/lib/gates/panel.mjs` (`isSplitConsensus`, `isNoDissent`, `matchesUnanimousVerdict`) so Chinese split/dissent summaries satisfy disagreement consistency when verdicts differ while false unanimity and empty Chinese dissent (`无`/`无分歧`/`无异议`) still fail closed.
- Add `packages/bizsim-pack/scaffold/templates/run/assessment/ASSESSMENT.template.md` with the `<!-- bizsim:brief:start/end -->` markers and required headers/sections.
- Add concise 5-value `verdict` enum in `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` and `ASSESSMENT.template.md` pointer in `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md` (+ `snapshots/surface/assembled.json`).
- Add permanent regression test in `tests/lib/gates/gates.spec.mjs`.
- 明确不做：不放宽裁决不同却宣称一致或缺失 dissent 的检查，不膨胀预设常驻字节预算，不改变 `verdict.template.json` 的 JSON 合法性。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `expert-panel`: Update `The chair preserves dissent` to recognize localized Chinese split consensus and Chinese empty-dissent checks alongside existing English rules.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/scaffold/templates/run/assessment/ASSESSMENT.template.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `snapshots/surface/assembled.json`, `tests/lib/gates/gates.spec.mjs`
- Compatibility: preserves existing English `mixed|split` behavior, unanimous-verdict validation, and `presets.spec.mjs` resident prompt ceilings.
- Acceptance: `gates.spec.mjs`, `artifact-gates.spec.mjs`, `presets.spec.mjs`, `surface.spec.mjs`, `shipped-surface.e2e.mjs`, `document-only.test.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS.

## Decomposition

- source_issue: `BUG-320-scaffold-missing-schemas-and-panel-zh-gate-friction`
- change_count: 1
- this_change: panel-zh-consistency-and-scaffold-contracts
- carried_issues: none
- why_this_many: Single coherent bilingual panel gate + shipped scaffold/skill contract alignment.
- not_split_because: Localized panel gate rules and shipped scaffold/skill contract hints address the same Chinese-run friction without touching independent systems.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- seam: gate
- bounded question: How should `checkPanel` validate Chinese split/unanimous panel summaries while templates/skills surface exact assessment markers and panel enums?
- adjacent contracts: `expert-panel`, `decision-brief`, `shippedFiles`, `presets` byte budget
- evidence seam: `tests/lib/gates/gates.spec.mjs`
- not in scope: adding comments inside `.json` templates or expanding resident patch sizes
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- discovery entry: `bsim check <run> --gate panel` / `scaffold/templates/run/assessment/ASSESSMENT.template.md`
- earliest capture layer: `tests/lib/gates/gates.spec.mjs`
