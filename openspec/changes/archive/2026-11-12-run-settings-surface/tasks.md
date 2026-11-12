# Tasks

## 1. Surface

- [x] 1.1 Host route test first: GET defaults to `auto`; POST writes
      `<workspace>/runs/_run-settings.json` and returns the normalized shape.
- [x] 1.2 Add `src/lib/run-settings.mjs` (defaults, validate, atomic write) and
      `GET/POST /bizsim/run-settings` with `assertWorkspace`.
- [x] 1.3 Add zh + en `settings.*` keys (pace/evidence/delivery labels, options,
      hints); no CJK outside the zh dictionary (contract test passes).
- [x] 1.4 Add the `推演设置` right-sidebar page and the composer entry
      (`sidebarRight.openTab`); no popup; no language control.
- [x] 1.5 `start` skill reads the file: explicit pace → `run_type`; `auto` →
      derived; custom → mapped and echoed at H0.
- [x] 1.6 Deferred: the legacy `新建推演` form tab stays; retiring it is a
      follow-up card (kept so the H0 creation path is not the only entry yet).

## 2. Verification

- [x] 2.1 `pnpm test` (0 fail).
- [x] 2.2 `pnpm verify:fast` (15 gates PASS).
- [x] 2.3 `pnpm openspec:check` (PASS).
- [x] 2.4 Live page: the composer entry opens the right-sidebar page and the
      three groups render in zh and en (`runtime/reports/ux/settings-live-zh.png`,
      `runtime/reports/ux/settings-live-en.png`). Changing a value and the H0 use
      were not exercised in this run (no start-flow live run).

## Delivery Record

- 外部行为: partial — `GET/POST /bizsim/run-settings` reads/writes the
  workspace default (`runs/_run-settings.json`); defaults are `auto`.
- 影响面: `routes.mjs` (one route), `lib/run-settings.mjs` (new), route map docs.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (0 fail); `pnpm verify:fast` (15 gates PASS);
  `pnpm openspec:check` (PASS); target `cockpit-cases` (10 pass) and the client
  contract suites.
- 未执行的检查: the start-flow live run (case created at H0 and bound); the
  value-persist + H0-use step of 2.4; the legacy form tab remains.

## Deviation Register

- none: no deviation; this is an in-progress apply.
