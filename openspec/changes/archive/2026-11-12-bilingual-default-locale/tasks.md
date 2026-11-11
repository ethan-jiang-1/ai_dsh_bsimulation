# Tasks

## 1. Locale base and contract

- [x] 1.1 Change `tests/contracts/locale-default.test.mjs` to require the bundle
  `- id: locale` / `config.preference: zh` row and the no-forced-locale rule;
  run `node --test tests/contracts/locale-default.test.mjs` and see it red.
- [x] 1.2 Add the top-level `locale` row to
  `packages/bizsim-pack/cordis.patch.yml` and rewrite the file comment; run the
  same test green.
- [x] 1.3 Extend `checks/release/profile-smoke.mjs`: a shared profile with no
  preference resolves `zh` after install; a shared profile with an explicit
  `en` stays `en`; install/setup still leave the profile patch byte-identical;
  run the smoke or its narrow unit check.

## 2. Docs and handoff

- [x] 2.1 Update `docs/design/40-cockpit.md`, `docs/guides/67-dsh-pack-conformance.md`,
  `packages/bizsim-pack/README.md`, and the manual template in
  `checks/release/export-dist.mjs`; verify `pnpm docs-links`/the doc-contract
  test is green.
- [x] 2.2 Add D117 to `docs/decisions.md`; verify `pnpm openspec:check` sees the
  protected approval resolve.
- [x] 2.3 Regenerate `_dist/安装手册.md` with `pnpm export-dist` (do not hand
  edit it); verify the manual-facts test and `git diff --check`.
- [x] 2.4 Run `pnpm verify`, `pnpm test`, and `pnpm openspec:check`; record the
  real output below.

## 3. Live default check

- [x] 3.1 Run `DSH_BIN="$(type -P dsh)" node probes/e2e/dsh-page.mjs` on a fresh
  isolated home with a non-Chinese browser; observe `lang=zh-CN` and Chinese
  cockpit copy; record the screenshot/report path.
- [x] 3.2 Exercise the user Settings layer with `en`, reload, observe `lang=en`;
  record the observation. This is a controlled observation, not a CI gate.

## Delivery Record

- 外部行为: A fresh Web profile with no locale preference opens `lang=zh-CN` with
  Chinese shell/cockpit; an explicit profile or user `en` wins; install/setup
  write no profile row and the client never calls `setLocale`.
- 影响面: `cordis.patch.yml`; `locale-default` contract test; `profile-smoke`;
  `40-cockpit`/`67`/pack README/manual template + generated manual; D117.
- 验收面: L0, L1
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: `node --test tests/contracts/locale-default.test.mjs` (2 pass;
  red before the row, green after); `node --test tests/contracts/locale-default.test.mjs
  tests/checks/manual-facts.test.mjs tests/checks/manual-shape.test.mjs` (9 pass);
  `pnpm verify` (PASS, 17 gates incl. `pack-install` and the new standalone
  `preference: zh` assertion); `pnpm openspec:check` (PASS); probes:
  `runtime/e2e/report.json` (`lang=zh-CN`, screenshot
  `runtime/e2e/bilingual-default.png`) and the user-layer run
  `runtime/lang-en-home/settings.yaml.imported` (`lang=en`, screenshot
  `runtime/e2e/bilingual-en.png`). `pnpm test` had one expected pre-archive
  failure: `spec-trace` still names the old requirement/test; the row is updated
  after archive and the suite is rerun.
- 未执行的检查: full `pnpm test` rerun after archive + `docs/spec-trace.md` row
  (recorded in the closeout); a click-through of Settings → Language (the same
  user layer was exercised through DSH's one-time `settings.yaml` import).

## Deviation Register

- deviation: the English user-layer observation used DSH's one-time
  `settings.yaml` import instead of clicking the Settings row; basis: the import
  writes the same user settings document and the page opened `lang=en`; landing:
  recorded here; the host Settings row itself is unchanged.
