# Proposal: settings-file-integrity

## Why

The settings route accepts a POST with no `settings` object and writes defaults,
silently wiping an existing pace/evidence/output; and a failed atomic rename
leaves its `.tmp` file in `runs/`. Two observed defects:
[`BUG-029-settings-post-missing-settings-resets`](../../../../_backlog/_archive/bugs/BUG-029-settings-post-missing-settings-resets.md)
(P2) and
[`BUG-032-settings-write-failure-leaves-temp`](../../../../_backlog/_archive/bugs/BUG-032-settings-write-failure-leaves-temp.md)
(P2). Both break the "one workspace file, validated write" contract: a malformed
request can erase user settings, and a failed write leaves partial residue.

## What Changes

- `POST /bizsim/run-settings` requires `settings` to be a plain object; missing,
  `null`, array, or scalar is a 400 with a readable code, and the file is not
  touched.
- `writeRunSettings` removes its own temp file on every failure path; the
  original file and the run set stay unchanged.
- Tests for the four malformed payload shapes, the failed-rename residue, and
  the normal write/read path.
- 明确不做：partial merge semantics for a provided settings object; a new route;
  changing the PACE/EVIDENCE/OUTPUT enums; changing the locale preservation
  rule.

## Capabilities

### New Capabilities

- none: `cockpit` owns the run-settings route and file.

### Modified Capabilities

- `cockpit`: `Run settings persist as one workspace file` requires a settings
  object on POST and a failure-atomic write with no residue.

## Impact

- Owner files: `src/cockpit/routes.mjs`, `src/lib/run-settings.mjs`,
  `tests/lib/cockpit/cockpit-cases.test.mjs`,
  `tests/lib/cockpit/run-settings.test.mjs`.
- Compatibility: valid clients always send a settings object; the route's
  success shape is unchanged. A locale-only object remains a valid settings
  object (it still replaces the three groups), and an omitted locale stays
  preserved as before.
- Acceptance: targeted tests plus `pnpm test` / `pnpm verify:fast`; the failed
  write leaves no `.tmp` and the file reads the previous value.

## Decomposition

- source_issue: `BUG-029-settings-post-missing-settings-resets`
- change_count: 1
- this_change: 1/1
- carried_issues: none
  apply time; same file/route behavior)
- why_this_many: both defects are the same writer's request/commit boundary.
- not_split_because: the route validation and the temp cleanup are two sides of
  "a settings POST either commits the whole file or changes nothing".
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `cockpit` (settings route/file)
- seam: protocol
- bounded question: When may a settings POST change the workspace file, and
  what must a refused/failed write leave behind?
- adjacent contracts: the settings page/store (it always sends a full object);
  the locale preservation rule.
- evidence seam: route tests on a real temp workspace + a writer test with the
  target path occupied.
- not in scope: merging partial settings; a schema version; a second write
  route.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `<workspace>/runs/_run-settings.json` + `POST /bizsim/run-settings`
- discovery entry: the run-settings page / composer entry
- earliest capture layer: the settings route
