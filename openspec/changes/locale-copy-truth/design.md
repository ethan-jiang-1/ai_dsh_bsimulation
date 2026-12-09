# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-695 | a non-case workspace | "另有工作区不是案件: 2" | `locale-copy-truth.spec.ts` :: the cases footer places the count inside the sentence |
| BUG-696 | a dissent seat | "反对 cfo" reads as a verb | :: the dissent label names the seat and separates it |
| BUG-697 | the PEV summary | fragment sentence | :: the PEV summary is one template with a classifier |
| BUG-698 | the reliability line | "验证 通过" | :: the zh reliability clause keeps the verb and result adjacent |
| BUG-699 | the readiness badge | "Owned gaps" | :: the en readiness badge states readiness with its gap qualifier |
| BUG-700 | the copy action | zh "一页纸" | :: the zh document action names the action |
| BUG-701 | a ja host locale | "As of 3日前" | :: a timestamp uses the locale its copy is rendered in |
| BUG-702 | no case open | "从 案件 打开" | :: the empty-case hint has no stray spaces inside the sentence |
| BUG-703 | the PEV verdict tag | "passed" | :: the en PEV verdict badge is a label, not a lowercase fragment |

## Context

- Checked rejected: `R-042` (no literal copy; tokens only), `R-040` (no locale
  monkey-patching).
- Owners: the two dictionaries (+intake), `style.ts` (templating), `format.ts`
  (time), and the three render sites.
- Constraint: the AST i18n guard proves key parity and no literals; it cannot see
  that a sentence was assembled from fragments.

## Goals / Non-Goals

- Goals: one template per sentence; timestamps follow the copy's language.
- Non-Goals: shipping ja/es/fr/de/ru/pt dictionaries (a product decision).

## Decisions

- **Placeholders over concatenation.** `cases.notRun` and `process.pevSummary`
  carry every variable so translators can move them.
- **The clock follows the dictionary, not the host.** Any non-zh tag resolves to
  `en`, matching the host's documented fallback chain.
- **Capitalize the en verdicts** rather than splitting one key into badge and
  sentence forms; "Validation Passed" reads correctly.

## Alternatives

- Adding an alias key per badge slot: rejected (two sources of truth).
- Localizing time per host tag while copy stays English: rejected (mixed
  language, the bug).
- Promote to openspec/rejected/: no (local copy decisions)

## Risks / Trade-offs

- **The zh wording changes** ("验证通过", "复制一页纸"), so screenshots and the
  recorded copy snapshots must be regenerated if they pin these strings.
