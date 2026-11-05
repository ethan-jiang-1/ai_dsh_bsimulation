# Tasks

## 1. Pin and install

- [x] 1.1 Check out `dsh-v0.2.1-rc.5`; update `vendor/MANIFEST.json` and
      `vendor/README.md`; make the vendor gate expect rc.5.
- [x] 1.2 `pnpm install` at the root and `pnpm --dir vendor/dsh install`;
      commit the resulting workspace-link lockfile.

## 2. Compatibility contract

- [x] 2.1 Set `packages/bizsim-pack/package.json#engines.dsh` to
      `>=0.2.1-rc.5 <0.3.0`; update the distribution spec delta and
      `67-dsh-pack-conformance.md`.
- [x] 2.2 Update `.github/workflows/release-canary.yml`, `65-release.md`,
      `68-distribution.md`, and the probe baseline note.

## 3. Build and prove

- [x] 3.1 Run `bash dev/vendor-build.sh --clean`; boot the dev GUI on rc.5 and
      run the page probe.
- [x] 3.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test`.

## 4. Handoff

- [x] 4.1 `pnpm export-dist`; check the manual baseline is rc.5.
- [x] 4.2 Archive the change with the card closeout; regenerate the archive index.

## Delivery Record

- 外部行为: dev GUI and the pack install run on DSH `0.2.1-rc.5`; `engines.dsh`
  refuses hosts below rc.5.
- 影响面: vendor pin, compatibility range, CI canary, generated manual, lockfile;
  no run data or product behavior change.
- 验收面: L0, L1
- 证据等级: controlled observation
- 实际跑了什么: `pnpm install` (root + vendor), `bash dev/vendor-build.sh --clean`,
  dev-GUI boot on rc.5 (`pnpm dev:gui --no-reuse --verify`), `probes/cdp/page-probe.mjs`,
  `pnpm export-dist`, `pnpm openspec:check`, `pnpm verify` (17 gates, PASS).
  `pnpm test`: after the spec merge, 981/981 pass (`0` fail).
- 未执行的检查: L4 human run; model turn on rc.5; CI run.

## Deviation Register

- none: no deviation planned.
