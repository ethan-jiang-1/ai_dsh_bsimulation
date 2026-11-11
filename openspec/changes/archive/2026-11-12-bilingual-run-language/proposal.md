# Proposal: bilingual-run-language

## Why

The product's user-facing run output is fixed to Simplified Chinese by the five
preset rules and by `COMMUNICATION.md`; there is no field a case can use to say
"this deliverable is English". A case created for an English reader therefore
gets Chinese decision cards, phase briefs, verdict prose, and a Chinese
one-page pack, no matter what the UI language is. D79 chose Chinese because a
real case mixed English verdict/FINAL prose into a Chinese UI; the answer then
was one language for every case. The user now wants both languages available,
with Chinese as the default, and the UI already supports an English reader.

## What Changes

- `state.json` gains an optional `language` (`zh` | `en`), default `zh`; a case
  without it reads as `zh`. `bsim init --language` records it; `CURRENT.md`
  shows it; the five presets and `COMMUNICATION.md` select the matching prose
  and templates.
- `bsim pack` renders the one-page decision pack in the case language, including
  the legacy/not-ready markers. `FINAL.md` / `bsim brief` structural headings
  stay English: they are the gate/audit protocol, not user prose.
- Existing cases are not migrated or translated; their effective language is
  `zh`.
- 明确不做：不 bump `run_schema_version`；不翻译内部 skill/case manual；不改
  `FINAL`/brief 标题；不做 CLI 全量 i18n；不自动检测 BP 语言；不新增语言 gate。

## Capabilities

### New Capabilities

- none: `run-protocol` owns the state/output contract and `decision-brief` owns
  `bsim pack`.

### Modified Capabilities

- `run-protocol`: a case records its delivery language; user-facing prose
  follows it (default `zh`), with identifiers English.
- `decision-brief`: the one-page pack renders in the case language, including
  its explicit degradation markers.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.mjs`,
  `src/lib/init.mjs`, `src/lib/navigation.mjs`, `src/lib/pack.mjs`,
  `scripts/bsim/commands/lifecycle.mjs`, `scripts/bsim/args.mjs`,
  the five `presets/*/preset.patch.yml`,
  `scaffold/templates/run/reference/COMMUNICATION.md`,
  tests for state/init/pack/executive language, and the design/guide pages
  (`50-run-state`, `80-case-data`, `61-run-playbook`).
- Compatibility: a v10 case without `language` reads as `zh`; no state rewrite
  or schema bump. An English case's `FINAL` keeps the English structural
  headings; only the prose and the one-page pack change.
- Acceptance: `bsim init` default/en/invalid; `CURRENT` shows the language; a
  zh fixture renders Chinese, an en fixture English; old cases stay zh; preset
  and `COMMUNICATION` carry both template sets; `pnpm verify`, `pnpm test`,
  `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-11-12-bilingual-product-language`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: the state/output contract and the one-page pack are two
  capabilities; the default-locale and cockpit-entry changes are separate
  landing/review boundaries.
- not_split_because: the state field, the prompt rule, the templates, and the
  pack renderer are one delivery-language contract; a field without a renderer
  or a renderer without the field would not be observable.
- landing_order: bilingual-default-locale, bilingual-run-language,
  cockpit-language-contract

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.mjs` + `src/lib/pack.mjs`
- seam: state
- bounded question: can one persisted case language drive the model prose and
  the one-page pack while legacy cases remain Chinese?
- adjacent contracts: `run-protocol` (init/CURRENT), `decision-brief` (pack),
  the five presets and `COMMUNICATION.md`.
- evidence seam: `state.json#language`, `CURRENT.md`, `bsim init --json`,
  `bsim pack` fixtures, the preset/reference tests.
- not in scope: the UI locale default, the new-case selector, CLI i18n, FINAL
  structure headings, automatic translation.
- triggered policies: openspec/policies/simple-reliable-control.md;
  openspec/policies/evidence-and-claims.md

## Approval

- approver: human:bowhead
- date: 2026-11-12
- decision: approved
- conditions: optional state field default zh; existing cases read zh; no schema
  bump; FINAL/brief structure stays English; D118.
- decision_id: D118

## Routing

- class: protected
- single home: `openspec/specs/run-protocol/spec.md` +
  `openspec/specs/decision-brief/spec.md`
- discovery entry: `docs/design/50-run-state.md` +
  `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`
- earliest capture layer: `state.json` + the preset/reference rule
