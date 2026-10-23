# Tasks

## 1. Red tests

- [x] 1.1 Add a renderer test with a legacy-shaped brief:
  `dissent:[{lens,dissent}]`, `red_team:[{criterion}]`, `change[0]` with no
  `current`/`source`; assert the rendered text contains the authored dissent
  and criterion and contains no `undefined`.
- [x] 1.2 Add a `writeBrief` guard test: a brief whose rendered region would
  contain `undefined` is refused and writes no file. Use a controlled row shape
  that passes validation but cannot render (e.g. a row whose only content is a
  non-rendered key).
- [x] 1.3 Assert the existing valid fixture and the published-run snapshot
  render without `undefined` under the new aliases (the snapshot is read-only).

## 2. Implementation

- [x] 2.1 `renderAgainst`: render `claim ?? dissent`, `what_would_resolve ??
  resolved_by ?? "(not stated)"`, `failure_mode ?? criterion ??
  "(not named)"`, `kill_criterion ?? criterion ?? "(not stated)"`.
- [x] 2.2 `renderChange`: render `current ?? baseline ?? "(not stated)"` and
  `source ?? refs.join(", ") ?? reason ?? "(not stated)"`.
- [x] 2.3 `writeBrief`: refuse a rendered block containing `undefined` or
  `[object Object]`; return a named error and write nothing.

## 3. Contract and producer

- [x] 3.1 Add the delta requirement and scenarios to
  `specs/decision-brief/spec.md`.
- [x] 3.2 Name the canonical fields in
  `workspace/templates/run/reference/OPERATIONS.md` and
  `presets/lead/skills/synthesize/SKILL.md`.
- [x] 3.3 Add the `docs/spec-trace.md` row for the new requirement.

## 4. Verify and close

- [x] 4.1 Run the new tests, `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [x] 4.2 Re-read the published FINAL snapshot with the new renderer (no write);
  confirm the legacy row text would now render and record the result.
- [ ] 4.3 Fill the Delivery Record, archive the change, update the card, and
  commit.

## Delivery Record

- 外部行为: `bsim brief --write` renders legacy row shapes (`dissent`,
  `criterion`, no `current`) as authored text with explicit `(not stated)`
  gaps instead of `undefined`; it refuses a render whose field value is
  `undefined` or `[object Object]` and writes no file. Canonical row fields are
  named in `decision-brief`, `reference/OPERATIONS.md`, and `synthesize`.
- 影响面: `packages/bizsim-pack/src/lib/brief.mjs` (renderAgainst,
  renderChange, writeBrief guard); the run reference and synthesize skill; the
  decision-brief delta; two new tests. No schema bump, no validator tightening,
  no change to the published FINAL.
- 实际跑了什么: `node --test tests/lib/brief.test.mjs` 17/17; `pnpm test`
  336/336; `pnpm verify` 9/9; dry-render of `runs/case-acme-lead`'s authored
  brief: field-leak guard false, the two remaining `undefined` words are
  legitimate prose ("stop condition is undefined"), and `bsim digest` is still
  `56b7261c…`.
- 未执行的检查: no re-render or edit of the published FINAL (terminal run); no
  cockpit/browser render of the legacy block.

## Deviation Register

- The first guard matched the word `undefined` anywhere in the region and
  falsely refused legitimate prose ("stop condition is undefined"). Narrowed to
  a rendered field leak (`: undefined` / `| undefined |`) before landing; the
  test covers the field-leak case.
