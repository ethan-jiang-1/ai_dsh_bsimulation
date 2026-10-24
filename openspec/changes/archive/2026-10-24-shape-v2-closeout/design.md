# Design

## Context

`01fc7e8` replaced `Routing.level` with `Routing.class`, moved the change shape
to `openspec/schemas/bizsim/`, set the envelope to 2 capabilities / 4
added-or-modified requirements, and made `openspec/changes/archive/INDEX.md`
generated. The review found that several rules are only declared:

- `checkChangeShape` reads `skip_specs` but not `schema`; a `spec-driven` change
  passes, and the method's 0-change row still writes `spec-driven`.
- `checkProcess` requires six hardcoded specs and uses `method.includes(name)`,
  so the three capabilities added to the method table are not required files.
- `protected` checks field presence; `operator`/`agent`, a placeholder
  `approved | rejected`, and a missing D-line all pass.
- Design sections are heading-plus-whitespace; HTML comments pass. The proposal
  Capabilities are not parsed, so a declared scope can disagree with the delta.
- `run-protocol-split` says "five legacy requirements" while ten requirements
  mention v7/v8/legacy.

The repository has 40 archived changes under shape v1. Re-grading them is not
the goal: the archive is history, and the D-line for this change records that
v2 applies to active changes only.

## Goals / Non-Goals

- Goal: every rule this change keeps has a detector that can go red on a
  minimal violation, plus a negative test.
- Goal: the method, config, schema, tests, and docs name the same schema and
  closeout order.
- Goal: `pnpm openspec:check` checks the schema it depends on.
- Non-goal: migrating archived proposals from `level` to `class`.
- Non-goal: changing product `bsim` gates or run state.
- Non-goal: inventing a human-identity service. The gate can prove a marker and
  a resolvable decision, not that the person exists; the limit is stated.

## Decisions

1. **Schema is metadata, so the gate reads it.** `checkChangeShape` requires
   `.openspec.yaml` to contain `schema: bizsim` for an active change. The
   method's 0-change row switches to `bizsim` (or the scaffolder); the test
   fixture follows. This is the only way the project schema is the owner rather
   than a suggestion.

2. **Contract and protected are different admission paths.** A `contract`
   change writes `- none: not a protected surface` under Approval and cannot
   carry a named approval. A `protected` change writes `approver: human: <name>`,
   `date`, `decision: approved`, `conditions`, and `decision_id: D<n>`; the gate
   resolves the D-ID in `docs/decisions.md`. `operator`/`agent`/`system` and
   placeholder values are rejected. The gate cannot prove a human typed the
   name; that limit is documented in the method and the config.

3. **Sections need content, not headings.** The gate strips HTML comments and
   lines that are only a `<placeholder>` before testing a section. A section
   whose remaining content is empty fails. The same rule applies to design
   Alternatives and to the proposal's What Changes, Impact, Change Focus, and
   tasks Delivery Record fields. This is stricter than "non-empty raw text" and
   catches the exact scaffold that motivated the review.

4. **Capabilities are a two-way contract.** The gate parses the backticked
   paths under New/Modified Capabilities and compares them with the delta
   directories. A declaration without a delta, or a delta without a declaration,
   fails. A `skip_specs` change must declare no capabilities.

5. **The process table is the owner of the capability map.** `checkProcess`
   reads the Step 2 table, extracts the capability tokens, and cross-checks them
   with `openspec/specs/<cap>/spec.md` in both directions. This replaces the
   six-name hardcode and the substring check.

6. **The index has both envelope dimensions.** `renderArchiveIndex` counts
   added/modified requirements with the same logic as the gate and emits a
   Requirements column. The D column only matches an exact change path or name,
   not a bare capability token. The index is still derived; it does not re-grade
   history.

7. **The scaffolder and the gate share one schema.** The wrapper already calls
   `openspec new change --schema bizsim`; `--no-issue` writes `source_issue:
   none` (a token the gate ignores) instead of `none: no card (record why)`.
   A temp-directory test runs the wrapper, not just the gate.

8. **Schema validation is a gate input.** `checkOpenSpec` runs
   `openspec schema validate bizsim` after the CLI version check. A malformed
   schema is a red gate, not a manual step.

## Alternatives

- **Split into four changes (schema, process, protected, content).** Rejected:
  each would edit the same `openspec-flow` fixture and the same `config.yaml`
  paragraphs, and no intermediate would satisfy the "active shape v2" contract.
  The single change is larger than the 2/4 envelope, but it carries no delta; the
  envelope governs spec scope, not a tooling closeout.

- **Keep `level` as an alias and support both shapes.** Rejected: the point of
  D47 is that the old label was universal and meaningless. Supporting both would
  repeat the failure; the archive is the compatibility path.

- **Make the envelope a soft warning.** Rejected for now: a warning preserves
  the 4/40 history but does not force a reviewer to see it. The change instead
  documents active-only v2 and keeps the hard fail; if the first split proves
  the 2/4 ceiling wrong, that is a new decision with its own evidence.

- **Add a human-identity check.** Rejected: it would invent a second authority.
  The gate checks a `human:` marker and a resolvable D-line; the limit is stated
  rather than hidden.

## Risks / Trade-offs

- **Stricter active shape can block in-flight work.** Only this change is active
  today; the archive is not re-graded. The method and the scaffolder are updated
  in the same change.
- **The `human:` marker can be typed by an agent.** The gate cannot prove
  authorship. This is the same honest limit as `CHARTER.md` §2; the D-line and
  the review are the remaining controls.
- **Capabilities cross-check may reject a legitimate `skip_specs` change that
  names adjacent capabilities.** The rule is explicit: skip_specs changes
  declare none; a change that needs adjacent capabilities is not skip_specs.
- **The process table parser can be fooled by a malformed table.** The parser
  requires the exact Step 2 section and a two-column row; a malformed row fails
  the row/spec cross-check rather than silently passing.

## Migration Plan

1. Land the gate and tests with the change active; `pnpm openspec:check` is red
   until the proposal/design/tasks satisfy the new rules.
2. Update the method, config, schema template, docs, and README in the same
   change.
3. Archive `shape-v2-closeout` with `openspec archive ... --yes`, regenerate
   `INDEX.md`, close the card, and add D51 to `docs/decisions.md`.
4. Leave the 40 archived changes at v1; the archive README and D51 state that v2
   starts at this change and is not retroactive.
