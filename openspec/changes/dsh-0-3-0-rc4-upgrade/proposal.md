# Proposal: dsh-0-3-0-rc4-upgrade

## Why

`vendor/dsh` and the pack manifest are pinned to `dsh-v0.3.0-rc.2` while upstream has released
`dsh-v0.3.0-rc.4`. The rc.2 → rc.4 delta is small (102 commits; mostly CUA and package version
bumps) but includes one silent behavior change: from rc.3 on, `ui-cua.enabled` defaults to `true` on
macOS and Windows and `offerSkill` defaults to `true`. The BizSim bundle does not override `ui-cua`,
so a direct pin bump would add `cua_run_code` to all five BizSim roles, add CUA instructions, and
register the `computer-use` skill. The upgrade also needs the vendor pin, engine bounds, release
carriers, snapshots, and specs moved to the new host.

## 可观察断言

- 入口: a fresh isolated `DSH_HOME` profile install/start of the pack on `dsh` 0.3.0-rc.4 plus
  `pnpm verify --strict-warnings` and `pnpm test` in the repo.
- 看到: the pack activates on 0.3.0-rc.4, `engines.dsh` accepts rc.4 with a `<0.4.0-0` bound, and
  the composed BizSim web profile keeps `ui-cua.config.enabled: false` so no BizSim role receives
  `cua`/`cua_run_code` or the `computer-use` skill by default.
- 反例: restore the rc.2 `engines.dsh` range, drop the `ui-cua` override, or restore the old
  cordis-only row-id source; `pack`/`vendor` gates, the composition contract tests, and the
  distribution spec test go red.

## What Changes

- Clean-sync `vendor/dsh` to `dsh-v0.3.0-rc.4` (`22a53e17f6b4c38096bfa655da76c46f2f9887b3`), update
  `vendor/MANIFEST.json` tag/commit, and move the vendor/pack host-tag constants.
- Add the `ui-cua` `config.enabled: false` bundle base so BizSim keeps the rc.2 default while a
  user profile patch or Settings choice can still enable Computer Use.
- Make the pack gate read all patch files declared by the vendor base/web-app bundles (including
  `web-app/cua.patch.yml`) and update the hand-written composition helpers and fixtures to match.
- Move the pack/root version to `0.7.3`, `engines.dsh` to `>=0.3.0-rc.4 <0.4.0-0`, and peer floors
  to `>=0.3.0-rc.4`; refresh the lockfile, surface snapshot, session snapshot oracle, release
  carriers (`artifact-manifest`, `_dist/安装手册.md`), README/docs/CHANGELOG, and the two spec
  deltas.
- 明确不做：does not enable Computer Use by default, edit `vendor/dsh`, add runtime dependencies,
  change Node or React ranges, add a second host line, or trigger any deferred `T-NNN`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution`: bounded `engines.dsh` range for the new tested host baseline.
- `platform/host-boundary`: the bundle defaults Computer Use off as an overridable composition base.

## Impact

- Owner files: `vendor/MANIFEST.json`, `vendor/dsh`, `checks/gates/vendor.ts`, `checks/gates/pack.ts`,
  `packages/bizsim-pack/package.json`, `packages/bizsim-pack/cordis.patch.yml`,
  `checks/release/artifact-manifest.json`, `snapshots/surface/assembled.json`,
  `snapshots/session/lead-bsim-init/workspace.expected/**`, `package.json`, `pnpm-lock.yaml`,
  `README.md`, `docs/distribution/{contract,release}.md`, `docs/engineering/code-discipline.md`,
  `packages/bizsim-pack/{README.md,CHANGELOG.md}`, `_dist/安装手册.md`, the affected tests and the
  two spec deltas.
- Compatibility: 0.7.2 remains on DSH `0.3.0-rc.2`; this line requires
  `>=0.3.0-rc.4 <0.4.0-0` and the same Node range `^24.22.3 || >=26.13.1`. rc.4 has no session
  persistence format change, so existing sessions remain readable.
- Acceptance: `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test`, the clean-profile
  pack smoke with `--dump-config` and boot output free of `disabling profile plugin row`, and a
  composed profile whose `ui-cua.config.enabled` is `false` with no CUA tools or skill.

## Decomposition

- source_issue: `2026-12-18-dsh-0-3-0-rc4-upgrade`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: the vendor-pin upgrade shares one atomic landing boundary; the only product-spec changes are `platform/distribution` (engine-range literal) and `platform/host-boundary` (CUA default-off composition base), which fit one change envelope.
- not_split_because: the pin, version, snapshots, and release carriers must land in one window; a partial split would leave a red tree.
- landing_order: dsh-0-3-0-rc4-upgrade

## Change Focus

- primary owner: `vendor/MANIFEST.json` + `packages/bizsim-pack/{package.json,cordis.patch.yml}`
- seam: distribution
- bounded question: What must the pin, pack manifest, composition defaults, snapshots, and release carriers change so the pack activates cleanly on DSH 0.3.0-rc.4 without widening the model-visible tool face?
- adjacent contracts: `platform/host-boundary`, `platform/distribution`
- evidence seam: `pnpm verify --strict-warnings`, `pnpm test`, `checks/release/profile-smoke.ts`, `dsh --profile <p> --dump-config`
- not in scope: enabling Computer Use by default, vendor edits, new runtime dependencies, Node/React range changes, dual-version support, deferred triggers
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/human-decision-boundaries.md`

## Approval

- approver: human: bowhead
- date: 2026-12-18
- decision: approved
- conditions: explicit user instruction to land the DSH 0.3.0-rc.4 upgrade via clean upstream sync only; `vendor/dsh` stays read-only; isolated `DSH_HOME`; keep Computer Use off by default; real gates, build, and profile smoke before archive.
- rejected_impact: R-001, R-003, R-004, R-008, R-011, R-012, R-014, R-019, R-059

## Routing

- class: protected
- single home: `vendor/MANIFEST.json` + `packages/bizsim-pack/{package.json,cordis.patch.yml}`
- discovery entry: `AGENTS.md` → `docs/distribution/contract.md` / `docs/distribution/pack-conformance.md`
- earliest capture layer: `pnpm verify` (`vendor`/`pack`) + `tests/checks/gates/framework.test.ts` + `tests/contracts/dsh-bundle-composition.spec.ts`
