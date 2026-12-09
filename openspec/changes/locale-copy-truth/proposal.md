# Proposal: locale-copy-truth

## Why

Nine rendered strings assembled badly: the cases footer glues a count onto a
label, the dissent label reads as the verb "oppose" before the seat, the PEV
counter is five fragments, the zh reliability clause carries a stray space, the
en readiness badge is not a state, the zh copy button names the artifact, the six
host locales get English copy with Japanese timestamps, the empty-case hint has
internal spaces, and the en PEV verdict badge is a lowercase fragment. One
family: **a sentence is one template, in the language it is read in.**

## 可观察断言

- 入口: the cockpit Cases / Brief / Process / document-action surfaces in `zh`,
  `en`, and a host locale the dictionaries do not ship.
- 看到: counts sit inside their sentence, labels are nouns with a delimiter,
  zh has no stray CJK spaces, the en badges are labels, and timestamps speak the
  copy's language.
- 反例: revert the dictionary/assembly patch and `locale-copy-truth.spec.ts`
  fails on every card.

## What Changes

- Move seven sentences into single placeholder templates (`cases.notRun`,
  `process.pevSummary`) or correct the value (`process.reliabilityValidation`,
  `readiness.ready_with_gaps`, `docActions.copyFinal`, `brief.againstDissent`,
  `brief.noCaseHint`, `process.verdict.*`).
- Resolve the relative-time locale the way the dictionaries resolve copy.
- Add a `locale-copy-truth` client suite (9 tests).
- 明确不做：不新增 ja/es/fr/de/ru/pt 字典（产品决策），不改 host 的 locale 回退链，不改协议/状态。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: the bilingual-string requirement now demands one template per
  sentence and a clock that matches the copy's language.

## Impact

- Owner files: `packages/bizsim-pack/src/client/{cases/cases.tsx,decision/brief.tsx,process/process.tsx}`,
  `packages/bizsim-pack/src/client/contract/{dictionaries-zh.ts,dictionaries-en.ts,dictionaries-zh-intake.ts,style.ts,format.ts}`,
  `tests/contracts/locale-copy-truth.spec.ts`, `checks/test/suite-census.json`.
- Compatibility: display strings only; no protocol/state change.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm test:spec`, `pnpm test`, `pnpm verify:fast`,
  `pnpm backlog:prove-red` per card.

## Decomposition

- source_issue: `BUG-695-cases-not-run-count-concatenation`
- change_count: 1
- this_change: none
- carried_issues: `BUG-696-dissent-label-reads-as-oppose-the-seat`,
  `BUG-697-pev-findings-counter-ungrammatical`,
  `BUG-698-reliability-validation-stray-space`,
  `BUG-699-en-readiness-badge-not-a-state`,
  `BUG-700-zh-copy-final-label-is-a-noun`,
  `BUG-701-locals-timestamp-mixed-language`,
  `BUG-702-no-case-hint-stray-spaces`,
  `BUG-703-en-pev-verdict-badge-lowercase`
- why_this_many: one contract family — one template per sentence — in the
  cockpit dictionaries and their three render sites.
- not_split_because: one client suite covers all nine and a split would re-open
  the same dictionaries.
- landing_order: `locale-copy-truth`

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/contract/`
- seam: ui
- bounded question: Which rendered sentence is glued together or speaks the wrong
  language, and can one suite pin both?
- adjacent contracts: `docs/architecture/cockpit-copy.md`, CHARTER §10.
- evidence seam: `tests/contracts/locale-copy-truth.spec.ts` (9 tests).
- not in scope: adding the six host dictionaries (a product decision).
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: `ui` seam; closeout review recorded.

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/contract/`
- discovery entry: the cockpit UI in `zh` / `en` / a fallback locale
- earliest capture layer: the client locale suite
