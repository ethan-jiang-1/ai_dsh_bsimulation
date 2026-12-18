# Design

## Context

- Checked rejected: R-001, R-003, R-004, R-008, R-011, R-012, R-014, R-019, R-059
- `vendor/dsh` is the read-only host authority (`R-001`); the pin moves by clean upstream
  fetch/checkout only, never by editing the submodule. `vendor/MANIFEST.json` owns the tag/commit
  and the reviewed upgrade-guide directory list; the pack manifest owns `engines.dsh`.
- rc.2 → rc.4 is 102 commits / 725 files. Relative to rc.2, three upgrade guides are new
  (`chat-tools`, `computer-use-skill`, `cua-default-enabled`) and all live inside the already
  listed `docs/upgrade-guide/v0.3.0-rc.2/` directory; no `v0.3.0-rc.3/` directory exists and the
  24 version directories are unchanged.
- rc.3 makes `ui-cua.enabled` default `true` (macOS/Windows) and `offerSkill` default `true`.
  `web-app/cua.patch.yml` inserts `ui-cua` + `cua-runtime` (both existed in rc.2; the file is the
  same blob). The provider rows inject `cuaEnabled`; `cua/src/runtime-group.ts` filters them when
  the switch is false. With CUA on, every non-`ptc` BizSim role receives `cua_run_code` plus CUA
  system-prompt text and the `computer-use` skill.
- The pack gate (`checks/gates/pack.ts` `vendorWebRowIds`) currently reads only
  `base/cordis.patch.yml` and `web-app/cordis.patch.yml`, while `ui-cua` is declared only in
  `web-app/cua.patch.yml` (listed by `web-app/package.json` `dsh.bundle.patch`). Four composition
  test helpers also compose only the two `cordis.patch.yml` layers.
- rc.4 changes no Node/React/workspace range and no host API that BizSim calls. The session
  persistence format did not change. `user-questions` timeout additions and the new optional
  `working-directory-context` / `tool-registry-native` config fields preserve their defaults.

## Goals / Non-Goals

- Goals: the repo installs, builds, verifies, and tests against `dsh-v0.3.0-rc.4`; the pack
  activates on rc.4 without unmatched-row warnings; `ui-cua.config.enabled` is `false` in the
  composed BizSim web profile by default and remains user-overridable; the engine range, release
  carriers, snapshots, and specs follow the new pin.
- Non-goals: no Computer Use enablement, no vendor edits, no runtime dependencies, no Node/React
  range changes, no dual-version support, no session-format migration, no trigger expansion.

## Decisions

- **Pin and manifest**: checkout tag `dsh-v0.3.0-rc.4`
  (`22a53e17f6b4c38096bfa655da76c46f2f9887b3`) in the submodule; set `vendor/MANIFEST.json`
  tag/commit; keep `reviewedUpgradeGuides` at the same 24 directory names. Read the three new
  guides inside the existing `v0.3.0-rc.2` directory and record that review in the Delivery Record;
  the gate only compares directory names.
- **Engine range**: `engines.dsh: ">=0.3.0-rc.4 <0.4.0-0"`, 19 peer floors `>=0.3.0-rc.4`, Node
  unchanged. The floor names the host actually tested; the upper bound stays `<0.4.0-0` (`R-012`).
- **Computer Use default**: add `- id: ui-cua` + `config.enabled: false` to
  `packages/bizsim-pack/cordis.patch.yml`, exactly the upstream guide's migration shape. Do not
  add `name`, do not use `disabled: true`, do not touch provider `offerSkill` config. The
  `cuaEnabled` predicate removes the runtime rows; a user profile patch can still set
  `enabled: true`. This is the only product-visible behavior decision.
- **Gate row source**: make `vendorWebRowIds` read every patch file declared by the
  base/web-app `package.json#dsh.bundle.patch` lists (falling back to `cordis.patch.yml` for a
  partial fixture), instead of assuming only the two `cordis.patch.yml` files. Update the
  framework fixture to copy the manifests + declared patch files and add a positive test for a
  row declared only in `web-app/cua.patch.yml`.
- **Composition tests**: include `web-app/cua.patch.yml` in the four hand-written helpers
  (`dsh-bundle-composition.spec.ts`, `code-view-default.spec.ts`, `agent-preset-default.spec.ts`,
  `whole-client-harness.ts`) so the new `ui-cua` override matches and warnings stay empty. Add
  composed-config assertions for the default-off value and a user override.
- **Release line (`R-012`)**: 0.7.2 is tagged, so bump the mirrored version to `0.7.3`, add its
  changelog/release text, re-record the surface snapshot and the session oracle that embeds
  `0.7.2`, and run `pnpm export-dist` to regenerate `checks/release/artifact-manifest.json` and
  `_dist/安装手册.md` with the rc.4 baseline.
- **Docs and evidence**: update the release-facing engine/version text, host pin references, and
  the distribution/host-boundary spec deltas; record real `verify`/`test`/profile-smoke output in
  the Delivery Record.

## Alternatives

- Keep the pack patch unchanged and accept CUA default-on: rejected because it silently widens
  every BizSim role's tool surface and adds a skill/prompt section.
- Use `disabled: true` on `ui-cua`: rejected because it also removes the user's explicit Settings
  path and changes the disabled-row contract; `config.enabled: false` is the upstream guide's
  overridable switch.
- Set only `offerSkill: false` on providers: rejected because `cua`/`cua_run_code` tools would
  still be exposed; and it replaces the provider's whole config.
- Keep `engines.dsh` floor at rc.2: rejected because only rc.4 is tested and the peer floor must
  match the pin.
- Re-cut 0.7.2: rejected by `R-012`; use 0.7.3.
- Patch or fork `vendor/dsh`: rejected by `R-001`; only clean upstream sync is allowed.
- Promote to openspec/rejected/: no (no new durable rejected route; existing guardrails remain active and are cited above)

## Risks / Trade-offs

- The vendor build may again hit the optional Computer Use animator's Swift toolchain limitation;
  the provider is off by default but the client bundles still build. Record any such deviation
  without editing vendor.
- Adding `ui-cua` requires the gate row-source fix and four composition helper updates first;
  otherwise `checkPack` and warning-empty contract tests go red.
- Re-recording snapshots can move more than the version: surface composition gains the chat preset
  rows and the ui-cua override; session oracle versions move from 0.7.2 to 0.7.3. Review the diff.
- `ui-cua` client settings UI still mounts when `enabled: false` (as in rc.2); only the provider
  and its tools/skill are filtered. This preserves the rc.2 behavior.
- `approvalTimeoutMs` (30 s default) and the first-use notice are new CUA-only behavior; they
  cannot run while the provider is off.

## Migration Plan

- 0.7.2 users stay on DSH `0.3.0-rc.2`; this line requires `>=0.3.0-rc.4 <0.4.0-0` and the same
  Node range. Upgrade the host, install the 0.7.3 tarball in an isolated profile, and leave
  Computer Use off by default; a user can still enable it in the profile/Settings. rc.4 has no
  session persistence format change, so existing sessions remain readable. Rollback restores the
  previous tag/tarball and host pin.
