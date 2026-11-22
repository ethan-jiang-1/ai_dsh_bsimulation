# Proposal: read-failure-attribution

## Why

Two host readers fold a read failure into absence, so the page and the brief
claim the wrong thing:

- `readRunSettings` answers `try { JSON.parse(...) } catch { defaultRunSettings() }`,
  so a truncated `_run-settings.json` reads as "no settings": `GET
  /bizsim/run-settings` answers 200 with `pace: auto`, the composer entry claims
  `设置 · 自动`, and the page's locale handoff writes the defaults back over the
  user's file ([BUG-194](../../../_backlog/bugs/BUG-194-corrupt-settings-overwrite.md)).
- `readBrief` returns `{ brief: null }` for a JSON value of `null`, so
  `briefStatus` takes the absent branch and says `assessment/DECISION.json is not
  written` for a file that exists
  ([BUG-195](../../../_backlog/bugs/BUG-195-null-brief-reported-missing.md)).

`openspec/specs/cockpit/spec.md` already says the entry SHALL NOT claim a pace
after a read failure, and that an unreadable brief is named as unreadable. The
readers never produce the state those requirements describe.

## 可观察断言

- 入口: a workspace whose `runs/_run-settings.json` is truncated; `GET
  /bizsim/run-settings?workspace=<ws>` and the composer entry; a case whose
  `assessment/DECISION.json` is `null`.
- 看到: the settings route answers a read failure with a code, the file bytes are
  unchanged, and the entry renders `设置 · 未读取`; the brief reads
  `unreadable:brief` with a why naming the required object, and the Brief shows
  the read failure instead of "还缺 brief".
- 反例: restore the catch-all in `readRunSettings`; the settings case goes red and
  the route answers 200 with the defaults.

## What Changes

- `readRunSettingsResult(workspace)` returns one discriminated result (`ok` +
  `settings` + `absent`, or `ok:false` + `error` + code); the raw
  `readRunSettings` throws on an unreadable file; callers that must degrade use
  the result.
- `GET /bizsim/run-settings` answers the read failure with `settings-unreadable`
  instead of a default object; an explicit `POST` may still replace a corrupt
  file (it is a user write), and the writer preserves the recorded locale only
  when it can read one.
- `readBrief` treats a parsed non-object (null, array, scalar) as an invalid
  brief, not an absent one; readiness reports `unreadable:brief`.
- The composer entry shows the unread fallback when the first read failed (no
  prior snapshot); `pnpm build:client` is regenerated.
- 明确不做：no new dictionary key, no automatic write-back on a failed read, no
  change to the write path's atomic rename, no legacy-schema change.

## Capabilities

### New Capabilities

- none: `cockpit` owns both readers and the entry.

### Modified Capabilities

- `cockpit`: an unreadable settings file is a read failure and the entry falls
  back; a brief that parses to a non-object is unreadable, not absent.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/run-settings.mjs`,
  `packages/bizsim-pack/src/cockpit/routes.mjs`,
  `packages/bizsim-pack/src/lib/brief-core.mjs`,
  `packages/bizsim-pack/src/client/surfaces/settings.mjs`,
  `packages/bizsim-pack/src/client/client.js`,
  `tests/lib/run/run-settings.spec.mjs`,
  `tests/lib/cockpit/brief-readiness.spec.mjs`,
  `tests/lib/cockpit/cockpit-cases.e2e.mjs`,
  `tests/contracts/cockpit-settings-client.spec.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md`.
- Compatibility: a missing settings file still reads as the default; a valid
  file is unchanged; an explicit save still replaces a corrupt one; legacy runs
  keep the legacy readiness; the brief's field-invalid path is unchanged.
- Acceptance: the two cards' named regressions red before and green after; the
  corrupt-read GET is a failure with the code; the file is never auto-rewritten;
  each card's `prove-red` RED then GREEN.

## Decomposition

- source_issue: `BUG-194-corrupt-settings-overwrite`
- change_count: 1
- this_change: none
- carried_issues: `BUG-195-null-brief-reported-missing`
- why_this_many: one contract family: a present file that cannot be used is a
  read failure, never absence or a default, and no automatic write replaces it.
- not_split_because: both cards are the same collapse in two host readers; the
  client consequence (the entry/readiness lie) is one behavior.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/run-settings.mjs` + `lib/brief-core.mjs`
- seam: protocol
- bounded question: when a file exists but cannot be used, what does the reader
  return, and who may write over it?
- adjacent contracts: the composer entry's read-failure fallback; the brief
  readiness vocabulary; the settings route payload rules.
- evidence seam: the real settings route and the client composer entry.
- not in scope: case-path containment (BUG-192/198), the case-row card (BUG-197),
  a new dictionary key or copy.
- triggered policies: `CHARTER.md` (one state writer; the page does not rewrite a
  failed read)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the discriminated read result in `run-settings`/`brief-core`
- discovery entry: `GET /bizsim/run-settings` and the composer entry
- earliest capture layer: the host reader
