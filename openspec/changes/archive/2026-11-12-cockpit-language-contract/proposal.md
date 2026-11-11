# Proposal: cockpit-language-contract

## Why

The cockpit dictionaries already carry 250 keys in each locale, but the product
has no rule that a future UI string must land in both. `cockpit-client` checks
that the two key sets are equal; it does not check that a `tr(t, key)` reference
resolves, and a Chinese literal outside the zh dictionary is not scanned. A new
tab, button, empty state, or error can therefore ship in one language and render
the raw key (or Chinese) in the other. Separately, the new-simulation form has no
language control, so an English deliverable cannot be requested from the UI even
though `bilingual-run-language` records the field.

## What Changes

- The new-simulation form gains a `语言 / Language` selector (`中文` / `English`)
  defaulting to the active UI locale with `zh` as the fallback; the host route
  passes it to `createCase`/`initRun`.
- Codify the day-one copy rule: every user-facing client string is a `bizsim`
  dictionary key present in both `zh` and `en`; no literal copy. The rule's owner
  is `45-cockpit-copy`, its day-one entry is a CHARTER invariant + one AGENTS
  line, its code how-to is the client README, and its detector is the client
  contract test (parity + static `tr` keys + no CJK literal outside the zh
  dictionary).
- 明确不做：不新建第五份 copy 文档；不翻译 `FINAL` 结构/CLI/agent 内部文本；
  不改 host 的 preset description（host 缺口）；不新增语言 gate。

## Capabilities

### New Capabilities

- none: `cockpit` owns the client copy and the new-simulation entry.

### Modified Capabilities

- `cockpit`: the new-simulation form carries the case language; every
  user-facing client string is bilingual and key-complete from the first commit.

## Impact

- Owner files: `packages/bizsim-pack/src/client/parts/10-dictionaries-zh.js`,
  `11-dictionaries-en.js`, `51-surfaces-cases.js`, generated
  `src/client/client.js`, `src/cockpit/new-case.mjs`, `src/cockpit/routes.mjs`,
  `tests/contracts/cockpit-client.test.mjs`, `tests/lib/cockpit/cockpit-cases.test.mjs`,
  `CHARTER.md`, `AGENTS.md`, `docs/design/45-cockpit-copy.md`,
  `packages/bizsim-pack/src/client/README.md`, `openspec/specs/cockpit/spec.md`.
- Compatibility: a new form field and a route field; no existing case or run
  format changes. The copy rule adds tests, not a runtime gate.
- Acceptance: a new key only in `zh` fails; a static `tr` key missing on either
  side fails; a CJK literal outside the zh dictionary fails; the selector
  defaults to the active locale/zh and an English selection creates an English
  case; CHARTER/AGENTS/45/client README/spec all carry the rule; no new doc.

## Decomposition

- source_issue: `2026-11-12-bilingual-product-language`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the default locale, the run language, and the cockpit copy/entry
  are three independent capability/landing boundaries.
- not_split_because: the selector and the copy rule are the same cockpit
  language contract; the selector uses the run-language field from change 2 and
  the copy rule is enforced by the client test.
- landing_order: bilingual-default-locale, bilingual-run-language,
  cockpit-language-contract

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/parts/*` + the new-case route
- seam: ui
- bounded question: can a new UI string be impossible to ship in one language,
  and can a new case choose English from the form?
- adjacent contracts: `cockpit` copy requirement, `run-protocol` language field,
  `new-case` route.
- evidence seam: the client contract tests (dictionary parity, key resolution,
  CJK scan, selector payload) and the route/create tests.
- not in scope: host preset description localization, CLI i18n, FINAL
  structure, existing cases.
- triggered policies: openspec/policies/simple-reliable-control.md;
  openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: `docs/design/45-cockpit-copy.md` +
  `packages/bizsim-pack/src/client/README.md`
- earliest capture layer: the client dictionary + the new-case form
