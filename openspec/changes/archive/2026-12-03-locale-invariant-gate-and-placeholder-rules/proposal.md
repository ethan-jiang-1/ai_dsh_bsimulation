# Proposal: locale-invariant-gate-and-placeholder-rules

## Why

Seven bilingual and placeholder-detection gate defects (`BUG-341`, `BUG-342`, `BUG-417`, `BUG-418`, `BUG-419`, `BUG-420`, `BUG-424`, Family F4) share one structural root cause: gate predicates duplicated ad-hoc ASCII/English-only regexes, causing identical cases to flip verdict when switching between `zh` (the default case language) and `en`, or when normal punctuation/prose/code-fences appear:

- `BUG-341`: `gates/panel.mjs::checkChairConsistency` requires an English verdict token (`/\bconditional\b/`, etc.) when all seats agree, failing valid Chinese unanimous consensus sentences.
- `BUG-342`: `gates/frame.mjs`, `posture.mjs`, `gates/panel.mjs`, `gates/final.mjs`, and `brief-core.mjs` maintain separate English-only placeholder regexes that miss `待定`, `待定。`, `待补充`, and punctuated `TBD.`.
- `BUG-417`: Unanchored placeholder regexes in `brief-core.mjs` (`/^pending\b/i`) and `gates/plan.mjs` (`/(^|\b)(...|as needed|pending|...)(\b|$)/i`) falsely reject concrete English business prose (`Pending Q3 external audit...`, `...as needed during Q4...`), while `gates/plan.mjs` ignores bare Chinese `未知` and rejects full-width `owner：`/`route：`.
- `BUG-418`: `gates/sources.mjs::tokens` splits only on ASCII `/[,;\s]+/` and keeps backticks, failing `SRC-1、SRC-2`, `SRC-1，SRC-2`, `SRC-1；SRC-2`, and `` `SRC-1` `` that `gates/basis.mjs` accepts.
- `BUG-419`: `gates/panel.mjs` allows English false unanimity (`"Unanimous approval — no split"`), rejects Chinese `support+conditional` splits (`两席支持，一席有条件支持。`), truncates multi-line `## Consensus` at line 0, and `document.mjs::LABELED_LINE` rejects full-width colons (`- Run：...`) in `panel/brief.md`.
- `BUG-420`: `gates/pev.mjs::checkDispositions` requires English `repair|escalate|block|human_review` in non-pass `DISPOSITION.md ## Next`, rejecting equivalent Chinese action text (`修复...`, `升级给人工复核...`, `阻塞...`).
- `BUG-424`: `gates/final.mjs` restricts `EVIDENCE_FILE` to ASCII characters (skipping nonexistent CJK paths like `work/不存在.md`) and runs `TBD|TODO` regex on raw text instead of `unfencedText(parseDocument(text))`, failing on `TBD` inside fenced code blocks.

## 可观察断言

- 入口: `bsim check <runDir> --gate <frame|sources|panel|plan|pev|final|brief>` / `bsim brief <runDir> --write`
- 看到:
  - Unanimous `panel` verdicts pass symmetrically in `zh` and `en` while contradictory consensus still fails.
  - Bare English/Chinese placeholders (`TBD`, `TBD.`, `待定`, `待定。`, `待补充`) fail across `frame`, `posture`, `panel`, `plan`, `brief`, and `final` via one single-owner `document.mjs::isPlaceholderText` helper.
  - Concrete English prose containing `pending` / `as needed` passes `brief` and `plan`; bilingual `unknown`/`未知` requires `owner`/`负责人` and `route`/`路径` with ASCII `:` or full-width `：`.
  - `sources` resolves `SRC-*` across `、`, `，`, `；`, and backticks identically to `basis`.
  - `panel` rejects English false unanimity (`no split`), accepts Chinese `support+conditional` splits, reads full multi-line `## Consensus`, and accepts full-width colons in `panel/brief.md`.
  - Non-pass PEV `DISPOSITION.md ## Next` accepts equivalent Chinese repair/escalate/block/human-review phrasing while still failing vague non-action text.
  - `final` validates CJK evidence filenames in `## Evidence map` and scans `TBD`/`TODO` only outside fenced code blocks.
- 反例: `bsim check <runDir> --gate <frame|sources|panel|plan|pev|final|brief>` still fails on contradictory unanimous consensus, bare placeholders (`TBD`/`待定`/`pending.`), English false unanimity (`no split`), bare `unknown`/`未知`, vague non-pass PEV `Next`, nonexistent CJK evidence files (`work/不存在.md`), and unfenced `TBD`.

## What Changes

- `packages/bizsim-pack/src/lib/document.mjs`: allow full-width colon `：` in `LABELED_LINE` and export single-owner `isPlaceholderText(value)`.
- `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/posture.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`: delegate bare placeholder detection to `isPlaceholderText`, anchor English prose-word placeholders (`pending`, `as needed`), add bilingual `unknown`/`未知` + full-width colon support in `plan`, add bilingual unanimous/split/false-unanimity & multi-line consensus in `panel`, and add Unicode/CJK `extractEvidenceFiles` + unfenced `TBD`/`TODO` scanning in `final`.
- `packages/bizsim-pack/src/lib/gates/sources.mjs`: strip backticks and split `source_ref` on ASCII + CJK delimiters (`/[,;、，；\s]+/`).
- `packages/bizsim-pack/src/lib/gates/pev.mjs`: accept bilingual Chinese action tokens in non-pass `DISPOSITION.md ## Next`.
- `tests/lib/gates/bilingual-gates.spec.mjs` + `checks/test/suite-census.json`: add the F4 bilingual metamorphic gate oracle suite.
- 明确不做：No edits to `vendor/dsh`, no changes to pinned module surfaces, no changes to numeric/calc parsing (`BUG-343`/`421`/`422`), brief/pack/structure rendering (`BUG-415`/`416`/`423`), or undecided currency/sign policy (`2026-12-03-calc-unit-consistency-and-sign-domain-contract`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/posture.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`
- Tests: `tests/lib/gates/bilingual-gates.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Existing English gate contracts, `none` disclosures in `Open gaps`/`Dissent`, grammar error rules (G1–G21), and pinned module export surfaces remain intact.
- Acceptance: 7/7 F4 regressions RED before fix and GREEN after; 7/7 cards pass `pnpm backlog:prove-red`; 173/173 gate tests GREEN; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-341-panel-consensus-gate-requires-english-token`
- change_count: 1
- this_change: none
- carried_issues: `BUG-342-placeholder-detection-english-only`, `BUG-417-brief-and-plan-placeholder-regex-rejects-valid-english-prose`, `BUG-418-sources-gate-rejects-cjk-delimiters-and-backticks`, `BUG-419-panel-gate-split-asymmetry-multiline-truncation-and-fullwidth-colon`, `BUG-420-pev-disposition-next-requires-english-tokens`, `BUG-424-final-evidence-map-misses-cjk-filenames-and-tbd-scans-fences`
- why_this_many: All 7 cards belong to Defect Family F4 (language-, punctuation-, fence-, and placeholder-invariance of BizSim artifact gates) and converge on one shared `document.mjs::isPlaceholderText` helper and one F4 bilingual metamorphic oracle suite.
- not_split_because: `BUG-341`/`419` edit the exact same `panel.mjs` consistency logic, `BUG-342`/`417` are opposite sides of the same placeholder predicate across `document.mjs`/`frame`/`posture`/`brief-core`/`plan`/`panel`/`final`, and `BUG-418`/`420`/`424` are minimal bilingual/CJK/fence alignments validated by the same F4 suite.
- landing_order: 1/3

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/posture.mjs`
- seam: gate
- bounded question: Make artifact gates bilingual-invariant (`zh` <-> `en`), punctuation-tolerant (`：` / `、` / `，` / `；` / backticks), fence-respecting, and anchored on bare placeholders without relaxing real contract failures.
- adjacent contracts: `artifacts/basis::Basis rows resolve source ids`, `artifacts/decision-brief::The brief gate rejects placeholders and structural escapes`, `artifacts/candidate-plan::Candidate plans declare a level and its minimum rows`, `run/gates::Artifact grammar parses document structure fail-closed`
- evidence seam: `tests/lib/gates/bilingual-gates.spec.mjs`
- not in scope: Numeric locale/calc strictness (`BUG-343`/`421`/`422`), brief/pack rendering & multi-candidate structure (`BUG-415`/`416`/`423`), undecided currency/sign/precision policy (`2026-12-03-calc-unit-consistency-and-sign-domain-contract`).
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.mjs`
- discovery entry: `bsim check --gate <frame|sources|panel|plan|pev|final|brief>`
- earliest capture layer: `tests/lib/gates/bilingual-gates.spec.mjs`
