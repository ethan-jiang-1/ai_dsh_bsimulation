# Tasks

## 1. One source for the H0 language

- [x] 1.1 Red tests first: the resolver precedence (`explicit` > `settings` >
      `default`), the `logs/checks.md` provenance, the CLI default-branch
      warning, `createCase` honoring the recorded locale, the route preserving a
      locale it was not sent, and the client `locale` patch.
- [x] 1.2 Add `locale` to `lib/run-settings.mjs` (optional, `zh` | `en`),
      preserve it on a write that omits it, and add `resolveDeliveryLanguage`.
- [x] 1.3 Wire `bsim init` (flag optional, default-branch stderr warning) and
      `createCase`; `initRun` accepts the resolved source and writes
      `language=<x> language_source=<source>` to the check log.
- [x] 1.4 The cockpit records the active locale through the existing settings
      route when it differs; the settings page keeps no language control and its
      saves preserve the stored locale.
- [x] 1.5 Update the `start` skill (resolution order + delivery language in the
      H0 card), `docs/design/40-cockpit.md`, and a `docs/decisions.md` line.

## 2. Verification

- [x] 2.1 Targeted: `node --test tests/cli/case-creation.test.mjs
      tests/lib/cockpit/cockpit-cases.test.mjs
      tests/lib/cockpit/new-case.test.mjs tests/contracts/cockpit-client.test.mjs
      tests/contracts/cockpit-settings-client.test.mjs tests/contracts/locale-default.test.mjs`
- [x] 2.2 `pnpm test` (1040 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast`
- [x] 2.4 `pnpm openspec:check`
- [x] 2.5 A component-level mount of the real client entry wrote `locale: en`
      through the real settings store/route stub, and `bsim init` read it; the
      live model H0 is named in the Delivery Record as not run.

## Delivery Record

- 外部行为: an H0-created case carries the active interface language (`en`
  interface → `language: en`, `CURRENT.md` `language: en`); an explicit
  `--language` wins; a missing source warns on stderr and records
  `language_source=default`; a v10 case still reads `zh`.
- 影响面: `lib/run-settings.mjs` (locale field, preserve-on-write,
  `resolveDeliveryLanguage`), `lib/init.mjs` (source + check-log provenance),
  `scripts/bsim/commands/lifecycle.mjs` (init resolution + warning),
  `cockpit/new-case.mjs` (same resolver), `client/parts/31-settings-store.js`
  (shared cache + locale patch), `client/parts/54-surfaces-settings.js` and
  `60-registration.js` (mount-time handoff, live locale subscription),
  `presets/lead/skills/start/SKILL.md`, `docs/design/40-cockpit.md`,
  `docs/decisions.md` (D120), `docs/spec-trace.md`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1040 pass, 0 fail); targeted `node --test` on
  `tests/cli/case-creation.test.mjs`, `tests/lib/cockpit/cockpit-cases.test.mjs`,
  `tests/lib/cockpit/new-case.test.mjs`, `tests/contracts/cockpit-client.test.mjs`,
  `tests/contracts/cockpit-settings-client.test.mjs`,
  `tests/contracts/locale-default.test.mjs`, `tests/contracts/client-parts.test.mjs`
  (pass); `openspec validate --all --strict` (14 pass); `pnpm openspec:check`
  (PASS); `pnpm verify:fast` (PASS).
- 未执行的检查: a live model H0 in a real DSH page (no provider-backed page run
  in this session; the handoff is proven at the component + route + CLI level);
  an en/zh composer screenshot. Neither is claimed as passed.

## Deviation Register

- none: the locale lives in the existing settings file and route; no new state
  field, file, or route.
