# Tasks

## 1. Red test

- [x] 1.1 `tests/lib/case/pack-id.spec.mjs` :: `the identity digest covers only the files the artifact ships`

## 2. Implementation

- [x] 2.1 `packages/bizsim-pack/src/lib/pack-id.mjs`: `shippedFiles` from `package.json#files` in order; `digestOf` keeps only shipped files
- [x] 2.2 the distribution delta: identity covers the artifact's files; the excluded-build-input scenario

## 3. Sighting

- [x] 3.1 Real entry: `DSH_BIN="$(type -P dsh)" pnpm verify` — `pack-install`'s identity guard passes on the re-cut tarball
- [x] 3.2 Falsifier: restore the directory-wide collection; the named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the added case
- [x] 4.2 `pnpm backlog:prove-red BUG-118-pack-identity-checkout-surface`; record RED then GREEN
- [x] 4.3 `pnpm export-dist` re-cut; `pnpm test:spec`, `pnpm verify:fast`, full `pnpm verify`

## Delivery Record

- 外部行为: the pack identity's digests describe the artifact's files — an excluded client build input moves no digest, so the source tree and the installed tarball of one release share one identity and `pack-install`'s guard passes.
- 影响面: `packages/bizsim-pack/src/lib/pack-id.mjs`, `tests/lib/case/pack-id.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test run by name before the fix (red: removing the client sources and CHANGELOG changed the digest); after the fix `node --test tests/lib/case/pack-id.spec.mjs` (5 pass); `pnpm test:census` (174 suites; pack-id +1); `pnpm export-dist` re-cut; `pnpm test:spec`, `pnpm verify:fast`; full `pnpm verify` (`pack-install` identity guard); `pnpm backlog:prove-red BUG-118-pack-identity-checkout-surface`.
- 证据坐标: `tests/lib/case/pack-id.spec.mjs` :: `the identity digest covers only the files the artifact ships`.
- 先红检查: before the fix, deleting `src/client/*.mjs` (except the bundle) from a copied pack changed `digest` and `behaviorDigest`, which is exactly the mismatch `pack-install` reported between the source tree and the installed copy.
- 未执行的检查: no L1-L4 face (identity input set); the full gate's `pack-install` is the acceptance and runs at the branch close.

## Deviation Register

- none: no deviation; the surface roots and the behavior/assets split are unchanged, and only the input set follows the artifact.
