# Proposal: model-visible-evidence

## Why

The pack's model-visible surface — five presets, their patch text, the skill
descriptions the model reads, the client inject list, and the assembled
composition — had no assembled artifact. It was pinned by regexes in 80 test
files: changing one skill description or one preset row produced no reviewable
diff, and no single file answered "what did the model actually receive?".

This change lands the keyless half: a snapshot of the assembled surface, recorded
from a **clean tarball install** (not the developer's home), checked by the
`pack-install` gate, with a part-level diff so the review names the preset or
skill that moved. The recorded model turn is the other half and is blocked on a
credential here; it is carried by `recorded-turn-baseline` (状态 需要人) rather
than replaced with a synthetic fixture.

## 可观察断言

- 入口: a developer edits `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`
  and runs `node checks/evidence/surface.mjs --home runtime/harness-home --check`.
- 看到: without the edit the check prints `surface: unchanged (5 presets, 197
  rows)`; with a changed description it exits 1 with
  `preset lead: skill catalog changed`. The clean install (`profile-smoke`)
  compares the same snapshot and fails on drift in the composition too.
- 反例: append `(drift probe)` to the skill description; the check goes red and
  names the preset and the part; restore it and the check is green.

## What Changes

- `checks/evidence/surface.mjs`: `surfaceOf({packRoot, configText, hostVersion})`
  and a part-level `surfaceDiff`; CLI `--record` / `--check` / `--stdout`, with
  `--home` for a prepared home.
- `snapshots/surface/assembled.json` + `snapshots/surface/README.md`: the
  recorded surface (5 presets, 197 composition rows) and its review rules.
- `tests/contracts/surface.spec.mjs`: the pack half (presets, patches, skill
  descriptions, client inject) is compared on every `pnpm test`; the diff itself
  has a red-capable case.
- `checks/release/profile-smoke.mjs`: after the tarball install and
  `--dump-config`, build the surface from the **installed** pack and compare it
  with the snapshot; `--record-surface` is the only recorder. `pack-install`
  therefore checks the assembled composition.
- `package.json`: `surface:record` delegates to the clean-install recorder.
- Docs: `docs/testing.md` (model-visible row + the review rule), `tests/README`
  (the surface asset), `snapshots/README`.
- 明确不做：the recorded replay turn (owner `recorded-turn-baseline`, blocked on a
  credential); an authored fixture as a substitute; a replay harness without a
  recording; no product behavior.

## Capabilities

### New Capabilities

- none: the change adds an evidence asset; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/evidence/surface.mjs`, `snapshots/surface/`,
  `tests/contracts/surface.spec.mjs`, `checks/release/profile-smoke.mjs`,
  `package.json`, `docs/testing.md`, `tests/README.md`, `snapshots/README.md`.
- Compatibility: `pack-install` now fails on model-visible drift; the snapshot
  records the pinned host (`0.2.1-rc.5`) and pack (`0.5.4`) versions, so a host
  or pack bump is an explicit re-record + review, not a silent drift.
- Acceptance: the unit spec, the clean-install check, and the red control above.

## Decomposition

- source_issue: `2026-11-13-test-evidence-shape`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the third surface is the model-visible evidence asset; the
  lanes run it and the client graph does not touch it.
- not_split_because: the snapshot, its recorder, and the clean-install check are
  one artifact; a snapshot without a recorder is hand-written, a recorder
  without a check is unused.
- landing_order: `test-lane-grammar` → `client-module-graph` → `model-visible-evidence`

## Change Focus

- primary owner: `checks/evidence/surface.mjs`
- seam: skill
- bounded question: can the model-visible surface be captured keylessly from the
  shipped artifact and reviewed as a part-level diff?
- adjacent contracts: `profile-smoke` (the clean install), `snapshots/` ownership,
  `pack-install`; `recorded-turn-baseline` owns the conversation half.
- evidence seam: `tests/contracts/surface.spec.mjs` + the `pack-install` check.
- not in scope: recorded replay; prompt-quality assertions; a second host version.
- triggered policies: none: evidence/tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `snapshots/surface/assembled.json`
- discovery entry: `surface:check` output and the `pack-install` failure line
- earliest capture layer: the unit surface spec
