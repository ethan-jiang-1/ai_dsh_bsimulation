# Proposal: round8-pack-gate-truth

## Why

Round 8 hunting (`BUG-1173..1176`, `BUG-1196..1198`) found seven verified defects in the new pack YAML/config-clobber gate: a list-valued config field clears a row's key set (preset-standard clobber passes), flow-style rows/configs and quoted `config` keys are invisible, preset-internal row ids are unioned into the top-level key set (valid tool-subagent override rejected), a block scalar body is read as config (valid system-prompt override rejected), duplicate rows union instead of last-wins, and the zero-approval pattern misses a quoted `approval: never` key.

## 可观察断言

- 入口: `pnpm verify:fast` (`pack` gate via `checkPack`) and `checkZeroApproval`.
- 看到: a top-level `- id:` config clobber is rejected in block, list-valued, flow, quoted-key and duplicate-row spellings; valid preset-standard/tool-subagent/system-prompt overrides pass; quoted `approval: never` is refused like the plain form.
- 反例: reverting any single fix turns its named test in `tests/checks/gates/round8-pack-gate-truth.test.ts` red.

## What Changes

- `checks/gates/pack.ts`: structural row-level/flow/block-scalar/quoted-key handling in `collectRowConfigKeys`, last-row-wins key sets, row-level detection via nearest lower-indent parent, preset-internal rows excluded from the top-level config-key union.
- `checks/gates/zero-approval.ts`: allow quoted `approval` keys in the approval-reliant scan pattern.
- `tests/checks/gates/round8-pack-gate-truth.test.ts` + `tests/checks/README.md` map row.
- 明确不做：不改 `vendor/dsh/`，不改 pack 的 `cordis.patch.yml` 内容。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/gates/pack.ts`, `checks/gates/zero-approval.ts`, `tests/checks/gates/round8-pack-gate-truth.test.ts`, `tests/checks/README.md`
- Compatibility: the pack gate now rejects more real config clobbers and accepts valid overrides it previously rejected; shipped pack YAML is unchanged.
- Acceptance: `tests/checks/gates/round8-pack-gate-truth.test.ts`, `tests/checks/gates/framework.test.ts`, `tests/checks/gates/zero-approval.test.ts`, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1173-pack-config-keys-cleared-by-list-field`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1174-pack-config-clobber-flow-style-invisible`, `BUG-1175-pack-vendor-config-keys-union-preset-rows`, `BUG-1176-zero-approval-quoted-key-gap`, `BUG-1196-pack-config-block-scalar-false-fail`, `BUG-1197-pack-config-duplicate-rows-union`, `BUG-1198-pack-config-quoted-key-invisible`
- why_this_many: All seven cards are one contract family — the YAML-shape readers in the pack static gates (`checks/gates/pack.ts` + `zero-approval.ts`) must read the same config/approval shapes the host loader accepts.
- not_split_because: One pair of static gate readers and one fixture shape; splitting would duplicate the same YAML parse surface.
- landing_order: 3 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `checks/gates/pack.ts`
- seam: gate
- bounded question: Do the pack config-clobber and zero-approval gates read block, flow, quoted, list-valued and block-scalar YAML shapes the way the host loader does, with the same last-row-wins order?
- adjacent contracts: `openspec/specs/platform/distribution/spec.md` (pack manifest/patch), CHARTER §17 zero-approval
- evidence seam: `tests/checks/gates/round8-pack-gate-truth.test.ts`
- not in scope: `vendor/dsh/`, pack `cordis.patch.yml` content
- triggered policies: `openspec/policies/zero-approval-runtime.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-pack-gate-truth/`
- discovery entry: `_backlog/bugs/BUG-1173..1176, BUG-1196..1198`
- earliest capture layer: in-process gate suite (`tests/checks/gates/`)
