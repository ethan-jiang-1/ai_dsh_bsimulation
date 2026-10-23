# Tasks

## 1. Red tests

- [ ] 1.1 Add a renderer test with a legacy-shaped brief:
  `dissent:[{lens,dissent}]`, `red_team:[{criterion}]`, `change[0]` with no
  `current`/`source`; assert the rendered text contains the authored dissent
  and criterion and contains no `undefined`.
- [ ] 1.2 Add a `writeBrief` guard test: a brief whose rendered region would
  contain `undefined` is refused and writes no file. Use a controlled row shape
  that passes validation but cannot render (e.g. a row whose only content is a
  non-rendered key).
- [ ] 1.3 Assert the existing valid fixture and the published-run snapshot
  render without `undefined` under the new aliases (the snapshot is read-only).

## 2. Implementation

- [ ] 2.1 `renderAgainst`: render `claim ?? dissent`, `what_would_resolve ??
  resolved_by ?? "(not stated)"`, `failure_mode ?? criterion ??
  "(not named)"`, `kill_criterion ?? criterion ?? "(not stated)"`.
- [ ] 2.2 `renderChange`: render `current ?? baseline ?? "(not stated)"` and
  `source ?? refs.join(", ") ?? reason ?? "(not stated)"`.
- [ ] 2.3 `writeBrief`: refuse a rendered block containing `undefined` or
  `[object Object]`; return a named error and write nothing.

## 3. Contract and producer

- [ ] 3.1 Add the delta requirement and scenarios to
  `specs/decision-brief/spec.md`.
- [ ] 3.2 Name the canonical fields in
  `workspace/templates/run/reference/OPERATIONS.md` and
  `presets/lead/skills/synthesize/SKILL.md`.
- [ ] 3.3 Add the `docs/spec-trace.md` row for the new requirement.

## 4. Verify and close

- [ ] 4.1 Run the new tests, `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [ ] 4.2 Re-read the published FINAL snapshot with the new renderer (no write);
  confirm the legacy row text would now render and record the result.
- [ ] 4.3 Fill the Delivery Record, archive the change, update the card, and
  commit.

## Delivery Record

- 外部行为: filled at landing.
- 影响面: filled at landing.
- 实际跑了什么: filled at landing.
- 未执行的检查: filled at landing.

## Deviation Register

- none yet.
