# Proposal: run-language-at-h0

## Why

`run-start-at-h0` moved case creation from the client form to the Lead's H0, but
the interface locale did not travel with it. The `start` skill calls `bsim init`
without `--language`, so `initRun` takes its `zh` default even in an English
interface; `state.language`, `CURRENT.md`, and therefore `bsim pack`/FINAL prose
are Chinese. D118 persists the delivery language, and the retired form route
(`createCase`) still passes a language, so the capability exists and only the new
entry lost the wiring. The observed defect is
[`BUG-015-h0-run-language-not-following-ui`](../../../../_backlog/_archive/bugs/BUG-015-h0-run-language-not-following-ui.md) (P1).

## What Changes

- The workspace settings file `runs/_run-settings.json` gains an optional
  `locale` field (`zh` | `en`) written by the cockpit when the active interface
  locale differs from the recorded one. The settings page keeps no language
  control.
- `bsim init` resolves the delivery language in one place: explicit
  `--language` wins, then the recorded `locale`, then `zh`; the provenance
  (`explicit` | `settings` | `default`) is written to `logs/checks.md`, and a
  missing source warns on stderr instead of silently claiming `zh`.
- `createCase` (the legacy route) uses the same resolver, so both creation
  entries agree.
- The `start` skill states the resolution order and carries the delivery
  language in the H0 card.
- 明确不做：a language control in the settings page; a new startup/session
  state file; a `state.json` field beyond `language`; changing an existing run's
  language after creation.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the delivery-language contract and `cockpit` owns the
  settings file and its client.

### Modified Capabilities

- `run-protocol`: `A case records its delivery language` now names the interface
  locale as the default source, the precedence, and the recorded provenance.
- `cockpit`: `Run settings persist as one workspace file` now carries the
  `locale` field and requires the client to record it without a page control.

## Impact

- Owner files: `src/lib/run-settings.mjs`, `src/lib/init.mjs`,
  `scripts/bsim/commands/lifecycle.mjs`, `src/cockpit/new-case.mjs`,
  `src/client/parts/54-surfaces-settings.js`, `60-registration.js`,
  `presets/lead/skills/start/SKILL.md`, `docs/design/40-cockpit.md`,
  `docs/decisions.md`.
- Compatibility: `locale` is optional; an old settings file and a v10 run read
  as before (`zh`), and no run schema version changes. `--language` keeps
  winning, so CLI users are unaffected. The settings route gains one optional
  field, not a new route.
- Acceptance: keyless tests for the resolver precedence, the recorded
  provenance, the route's locale preservation, and the client locale patch; the
  `start` skill names the source; `pnpm test` and `pnpm verify:fast` green.

## Decomposition

- source_issue: `BUG-015-h0-run-language-not-following-ui`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one defect, one contract: where the H0 language comes from.
- not_split_because: the settings field, the resolver, the CLI log, and the
  client write are one behavior; splitting them would land a recorded locale
  nobody consumes or a consumer with no source.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `run-protocol` (case language) with `cockpit` (settings file)
- seam: protocol
- bounded question: Which single source makes an H0-created case carry the
  active interface language without a model guess?
- adjacent contracts: `run-start-at-h0` creation order; D118 delivery language;
  the run-settings surface.
- evidence seam: CLI tests on a real temp workspace; a route test on the real
  settings handler; a pure client formatter test; the `start` skill text.
- not in scope: a second language beyond `zh`/`en`; per-case language override; a
  language selector; translating H0 copy at runtime.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `<workspace>/runs/_run-settings.json` `locale` + `bsim init`
- discovery entry: the `start` skill's creation step and the composer settings
  entry
- earliest capture layer: the cockpit client at session mount
