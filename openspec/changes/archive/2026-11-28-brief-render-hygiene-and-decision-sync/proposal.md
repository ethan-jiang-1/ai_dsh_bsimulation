# Proposal: brief-render-hygiene-and-decision-sync

## Why

Real run deliverables (`FINAL.md`) rendered via `bsim brief --write` (`BUG-313`) showed four presentation and integrity defects:
1. `renderGaps` unconditionally prepended `${route_kind}:`, producing `route evidence:evidence:...` or `route decision:decision:...`.
2. `renderInstrument` emitted `- decisions recorded: none` (unvalidated field `instrument.decisions`), contradicting `### Provenance`'s `- decisions recorded:` 15 lines later.
3. `renderCrux` appended `; no owner/no route` to `verified` crux entries even though `verified` crux claims require refs rather than owner/route.
4. `writeBrief` did not sync confirmed `DEC-*` rows from `decisions/DECISIONS.md` into `provenance.decisions_recorded`, and `checkBrief` passed even when `provenance.decisions_recorded` missed later confirmed H1/H2 decisions.

## 可观察断言

- 入口: `./bin/bsim brief <run> --write` 与 `./bin/bsim check <run> --gate brief`
- 看到: `ASSESSMENT.md` / `FINAL.md` 的简报区无双重 `route_kind:` 前缀、`verified` 关键论断在无 owner/route 时不再输出 `no owner/no route`、`decisions recorded` 仅出现在 Provenance 且与 `decisions/DECISIONS.md` Confirmed 行同步，缺漏确认决策时 `check:brief` 失败。
- 反例: 删除 `renderGaps` 去重或 `checkConfirmedDecisions` 校验；`tests/lib/gates/brief.e2e.mjs` (`brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise`) 必红。

## What Changes

- Deduplicate leading `${route_kind}:` prefixes inside `renderGaps` and omit empty `; no owner/no route` tails for `verified` crux items in `renderCrux`.
- Remove the duplicate unvalidated `- decisions recorded:` line from `renderInstrument` and clarify gap/provenance rules in `synthesize/SKILL.md`.
- Synchronize confirmed `DEC-*` IDs from `decisions/DECISIONS.md` into `provenance.decisions_recorded` in `writeBrief` prior to `briefDigest` calculation, and enforce completeness in `checkBrief`.
- 明确不做：不修改 `decision-brief/1` JSON schema 版本，不重写历史已归档案例文件。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `decision-brief`: Brief rendering normalizes redundant `route_kind:` prefixes, omits empty `verified` crux owner/route noise, removes the duplicate `instrument.decisions` line, and synchronizes `provenance.decisions_recorded` with confirmed `DECISIONS.md` rows under `brief` gate enforcement.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `snapshots/surface/assembled.json`, `tests/lib/gates/brief.e2e.mjs`, `tests/helpers/bundle/final.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `docs/reference/spec-trace.md`
- Compatibility: backward-compatible with existing `decision-brief/1` JSON files and seeded test cases; re-syncs `DEC-*` automatically on `--write`.
- Acceptance: `brief.e2e.mjs`, `pack.e2e.mjs`, `did-settlement.e2e.mjs`, `lifecycle.e2e.mjs`, `artifact-gates.spec.mjs`, `presets.spec.mjs`, `surface.spec.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS.

## Decomposition

- source_issue: BUG-313-brief-render-double-route-prefix-and-stale-decisions
- change_count: 1
- this_change: brief-render-hygiene-and-decision-sync
- carried_issues: none
- why_this_many: One `decision-brief/1` rendering, provenance sync, and brief gate contract family across `brief-render.mjs`, `gates/brief.mjs`, and `synthesize/SKILL.md`.
- not_split_because: Syncing `provenance.decisions_recorded` in `writeBrief`, enforcing it in `checkBrief`, and removing contradictory rendering lines are verified by one end-to-end brief test.
- landing_order: 1. RED test in `brief.e2e.mjs` -> 2. fix `brief-render.mjs`, `gates/brief.mjs`, `synthesize/SKILL.md`, test fixtures -> 3. `prove-red` + subagent review -> 4. archive.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-render.mjs`
- seam: gate
- bounded question: How should `writeBrief` and `checkBrief` keep rendered routes, crux status tails, and recorded `DEC-*` provenance accurate and aligned with `decisions/DECISIONS.md`?
- adjacent contracts: `decision-brief`, `run-gates`, Lead `synthesize` skill
- evidence seam: `tests/lib/gates/brief.e2e.mjs` and `bsim check <run> --gate brief`
- not in scope: JSON schema version bump or retroactive mutation of existing cases without `--write`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/brief-render.mjs`
- discovery entry: `bsim brief <run> --write` / `bsim check <run> --gate brief`
- earliest capture layer: `tests/lib/gates/brief.e2e.mjs`
