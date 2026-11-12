# Design

## Context

`_run-settings.json` offers `pace`, `evidence`, and `output`, each with an
`auto` value, a small enum, and a `custom` free-text branch. The page saved
whatever radio the human clicked, so `custom` with no text could land in the
file. `named_human` is a legal posture value that has no settings option.
`frame/GOAL.md` accepts only the closed posture enums, so a model that copied
`custom` produced a red frame gate at `bsim advance` — the latest possible
error surface, after the case exists.

## Goals / Non-Goals

- Goal: every settings option has one stated resolution to a legal posture
  value or an explicit H0 derivation.
- Goal: an empty custom cannot reach the file, and the human sees why before
  leaving the page.
- Goal: `named_human` is selectable and reaches the posture unchanged.
- Non-goal: new posture enums; a settings CLI; a language control; a per-case
  override; removing the legacy `custom` branch.

## Decisions

1. **An empty custom is refused, not coerced.** The card allows 400 or
   normalize-to-auto. Refusing keeps the human's selection visible: the page
   shows an inline "write your requirement" error and does not POST. Coercing
   to auto would silently discard the click and change a field the human was
   still editing. The route refuses with `code: custom-requires-text` and the
   offending `field`, so the client is not the only guard.
2. **The client never sends an empty custom.** Selecting `custom` updates the
   draft but saves nothing; the text field saves on blur only when non-empty.
   When another field is saved while a custom draft is still empty, the payload
   substitutes that field's last persisted value, so one incomplete group does
   not block the other two. A legacy file with an empty custom reads as `auto`,
   which is the only value it ever meant.
3. **`named_human` is a first-class evidence option**, so the page offers every
   value the posture accepts. The mapping copies it through unchanged.
4. **One table owns the resolution.** `POSTURE_MAP` in `run-settings.mjs` maps
   every settings value to a run type, a posture value, or `null` (derive in
   H0). Tests assert complete coverage of all three enums and legal targets, so
   adding a settings value without a mapping fails keyless. The `start` skill
   states the same rule in prose; it is the prompt's copy of the table, not a
   second implementation.
5. **Custom text lands in `note`, never in the value column.** The Lead picks
   the closest legal enum, sets `source: declared`, and copies the requirement
   into `note`. The H0 card states the resolved posture and that note; an
   unresolvable value is a question for the human at H0, not a silent guess or
   a later gate failure. The `frame` gate keeps its negative case.

## Alternatives

- **Normalize an empty custom to `auto` on write.** Simpler and explicitly
  allowed, but the UI would show `custom` until the next reload and then change
  under the human; refusing keeps cause and effect next to the field.
- **Remove `custom` from evidence and delivery.** Removes the mapping problem
  but contradicts the page contract ("each group accepts a free-text value")
  and loses the ability to record a requirement in the posture note.
- **Derive the mapping in the model only.** Not reproducible and not testable;
  the table makes the rule visible and the test makes it total.
- **A `bsim settings` command.** Would give the Lead a machine oracle, but adds
  a command with one consumer and a second serialization of the same values for
  no new failure it prevents. The table plus the skill is enough for now.

## Risks / Trade-offs

- **A legacy file with an empty custom** now reads as `auto`; the human's empty
  click is gone, which is the intended repair. The file is not rewritten until
  the next save.
- **Skill drift**: the prose could diverge from the table. The change adds a
  keyless check that the skill names `named_human` and the custom→`note` rule;
  the prose remains the model's instruction, not a gate.
- **A draft custom disappears when another field saves.** The save substitutes
  the last persisted value and the response replaces the draft. This is stated
  in the UI copy ("not saved without a requirement") and is the only way to
  keep the three-group POST atomic without a second draft store.

## Migration Plan

- No schema or state change: `_run-settings.json` keeps `v: 1`; the new
  `named_human` value is additive.
- `readRunSettings` normalizes a legacy empty custom to `auto` without writing.
- The route returns a 400 only for a request that would have persisted an empty
  custom; existing valid clients are unaffected.
