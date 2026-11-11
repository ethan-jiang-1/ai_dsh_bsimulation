# Design

## Context

D79 made every case's user-facing prose Chinese because a real case mixed
English verdict/FINAL prose into a Chinese UI. The five preset personas carry
the fixed rule; `COMMUNICATION.md` carries the Chinese five-line brief and the
three checkpoint cards. `state.json` has no language field, so the Lead cannot
know a case is for an English reader. `bsim pack` hardcodes Chinese labels; the
`FINAL`/brief headings are English structural protocol (`final` gate checks
`## Decision brief`), and the cockpit's own labels follow the host locale.

## Goals / Non-Goals

- Goal: one persisted case language drives model-authored user prose and the
  one-page `bsim pack`, with `zh` as the default and old cases unchanged.
- Goal: the preset/reference pair makes the choice explicit and reproducible.
- Non-goal: translating `FINAL`/brief structural headings, internal skills/case
  manual, CLI messages, or existing cases.

## Decisions

- `language` is an optional `state.json` field (`zh` | `en`), default `zh`; a
  case without it reads as `zh`. No `run_schema_version` bump: an optional field
  with a default is backward-compatible, and a bump would turn a writing-mode
  change into a compatibility event for every in-flight case.
- `bsim init --language` writes it before any run directory is created; an
  invalid value fails before the first write, like `--type`/`--slug`.
- `CURRENT.md` carries `- language: zh|en`; it is the compass the Lead already
  reads, so the model does not have to scan `state.json`.
- All five presets carry one dynamic rule: use the case language (read
  `CURRENT.md#language` or the task book/input brief), default `zh`; identifiers
  stay English. Subagent task books must name the case language.
- `COMMUNICATION.md` keeps one rule set and carries paired Chinese/English
  templates for the five-line brief, H0/H1/H2 cards, exception, and close. The
  model selects one set; it does not mix.
- `bsim pack` gets a local `zh`/`en` copy table and reads the case language from
  state. The legacy/not-ready markers are part of the same table.
- `FINAL`/brief structure stays English: the `final` gate, the decision-brief
  schema, and the audit format are protocol, not user prose. A Chinese case
  still has English section headings with Chinese prose; an English case has
  English headings and prose.
- No new gate for prose language: it is a writing contract, reviewed by the
  read-through, not machine-detectable without a fake classifier.

## Alternatives

- Derive the language from the active UI locale at render time: the same case
  would change language in a different browser and historical deliverables
  would stop matching; rejected.
- Infer from the BP/human message: mixed-language BPs have no deterministic
  answer and the result is not reproducible; rejected.
- Translate `FINAL`/brief headings per case: the `final` gate and the brief
  schema check English section names, so this would be a gate/format change,
  not a writing-mode change; rejected for this change.
- Keep Chinese-only prose and translate after delivery: a translation is a new
  act, not the produced deliverable; rejected.
- Add a language gate: language is not a shape; a gate would grade prose and
  produce false negatives; rejected.

## Risks / Trade-offs

- [Model does not follow the case language] → the preset rule and
  `COMMUNICATION.md` both state it; the read-through corrects it; no fake gate.
- [Old cases become ambiguous] → absent field reads `zh`, matching every
  existing case; no rewrite.
- [`bsim pack` copy table drifts from the reference] → the table is local to the
  renderer and covered by zh/en fixture tests; labels are short.
- [`human/ANSWERS.json` labels change for an English case] → update the run
  playbook to say "use the label the card shows"; the English H0 label is
  `Confirm (Recommended)`.
- [Chinese case's `FINAL` has English headings] → this is the existing
  protocol boundary; documented in the copy policy and not changed here.

## Migration Plan

No data migration. Existing cases have no `language` and read as `zh`; their
files are not rewritten. New runs record `language` (default `zh`). A user who
wants an English deliverable creates a new case with `--language en` (or, after
the cockpit change, selects English in the new-case form). `bsim pack` on an old
case keeps its current Chinese output. `bsim brief --write` is unchanged: the
brief values were authored in the case language; the structural block stays
English.
