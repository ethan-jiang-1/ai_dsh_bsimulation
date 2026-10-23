# Tasks

## 1. Bundle default and copy contract

- [ ] 1.1 Red test: the pack patch carries the `locale` entry with the package
  name and `preference: zh`; the client source has no `setLocale(`.
- [ ] 1.2 Red test: the zh/en dictionaries have identical keys; `brief.final`
  is `FINAL`, and `view.evidence`/`view.recorded` are Chinese.
- [ ] 1.3 Implement: keep the pack bundle `locale` entry; write the copy
  glossary; add the tests.
- [ ] 1.4 Live check: a fresh profile starts `lang=zh-CN` (Chinese shell and
  cockpit); a profile `preference: en` opens English; restore the fresh
  profile. Screenshots.

## 2. Docs and closeout

- [ ] 2.1 Update `docs/design/40-cockpit.md`, `docs/design/45-cockpit-copy.md`,
  `docs/spec-trace.md`, and `docs/decisions.md`.
- [ ] 2.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [ ] 2.3 Archive; update the issue's `## 落地关联`; close it; scan triggers.

## Delivery Record

- 外部行为: pending
- 影响面: pending
- 实际跑了什么: pending
- 未执行的检查: pending

## Deviation Register

- none: pending implementation
