# Tasks

## 1. Bundle default and copy contract

- [x] 1.1 Red test: the pack patch carries the `locale` entry with the package
  name and `preference: zh`; the client source has no `setLocale(`.
- [x] 1.2 Red test: the zh/en dictionaries have identical keys; `brief.final`
  is `FINAL`, and `view.evidence`/`view.recorded` are Chinese.
- [x] 1.3 Implement: keep the pack bundle `locale` entry; write the copy
  glossary; add the tests.
- [x] 1.4 Live check: a fresh profile starts `lang=zh-CN` (Chinese shell and
  cockpit); a profile `preference: en` opens English; restore the fresh
  profile. Screenshots.

## 2. Docs and closeout

- [x] 2.1 Update `docs/design/40-cockpit.md`, `docs/design/45-cockpit-copy.md`,
  `docs/spec-trace.md`, and `docs/decisions.md`.
- [x] 2.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [x] 2.3 Archive; update the issue's `## 落地关联`; close it; scan triggers.

## Delivery Record

- 外部行为: a fresh BizSim profile opens in Chinese (`lang=zh-CN`; Chinese shell and cockpit); a profile/user `locale.preference: en` wins and opens English; the client never calls `setLocale`; Chinese copy keeps English identifiers.
- 影响面: `packages/bizsim-pack/cordis.patch.yml` (bundle `locale` default), `tests/contracts/locale-default.test.mjs` (new), `tests/contracts/cockpit-client.test.mjs` (dictionary parity/key terms), `docs/design/45-cockpit-copy.md`, `docs/design/40-cockpit.md`, the live evidence note, and the specs. No vendor edit, no shell/title change.
- 实际跑了什么: live pack-default zh check (`lang=zh-CN`, Chinese shell/cockpit, screenshot `zh-default-1280.png`, 0 console errors); a profile `preference: en` override (`lang=en`, English shell/cockpit, screenshot `en-override-1280.png`); profile restored; locale tests 5/5; `pnpm verify` 9/9; `pnpm openspec:check` PASS; `pnpm test` passes.
- 未执行的检查: the Settings → General row was not clicked in this probe; it writes the same `locale.preference` through the profile patch, which the override test exercised. No live 390/zh matrix for this change.

## Deviation Register

- none: one locale axis; the bundle default is overridable; identifiers stay English.
