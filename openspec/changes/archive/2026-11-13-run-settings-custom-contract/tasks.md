# Tasks

## 1. One settings→posture contract

- [x] 1.1 Red tests first: empty custom refused for pace/evidence/output on the
      route and in the library; the file is not created; `named_human` is a
      value; every settings enum has a mapping target or a declared derivation;
      a custom value carries its text into the note; a legacy empty custom reads
      as `auto`.
- [x] 1.2 Add `validateRunSettingsInput`/`RunSettingsError`, read normalization,
      `EVIDENCE_VALUES` `named_human`, `POSTURE_MAP`, and
      `postureFromSettings` to `lib/run-settings.mjs`; map the error to a 400
      with `code`/`field` in `routes.mjs`.
- [x] 1.3 Client: inline error for an empty custom, no save on selecting
      `custom`, save-on-blur only with text, `named_human` option, and
      `settingsForSave`/`saveSettingsDraft` that substitute the last persisted
      value for an empty custom.
- [x] 1.4 zh + en copy for `named_human` and the empty-custom error; no CJK
      outside the zh dictionary.
- [x] 1.5 `start` skill: the mapping table, `custom` → closest enum + `note`,
      `named_human`, and the H0 error surface; `docs/design/40-cockpit.md` and a
      `docs/decisions.md` line.

## 2. Verification

- [x] 2.1 Targeted: `tests/lib/cockpit/run-settings.test.mjs`,
      `tests/lib/cockpit/cockpit-cases.test.mjs`,
      `tests/contracts/cockpit-client.test.mjs`,
      `tests/contracts/cockpit-settings-client.test.mjs`,
      `tests/contracts/spec-trace.test.mjs`.
- [x] 2.2 `pnpm test` (1053 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast`
- [x] 2.4 `pnpm openspec:check`
- [x] 2.5 Component mount: selecting `custom` with no text shows the inline
      error and writes nothing; a custom with text saves; an empty custom does
      not ride a save of another group. A live model H0 is named as not run.

## Delivery Record

- 外部行为: an empty custom is refused (400 `custom-requires-text` with the
  field) and never reaches the file; the page shows an inline error and does not
  save it; evidence offers `named_human`; every settings value has one mapping
  to a legal run type/posture value or a declared H0 derivation, and custom text
  lands in the posture `note`.
- 影响面: `lib/run-settings.mjs`, `cockpit/routes.mjs`,
  `client/parts/31-settings-store.js`, `client/parts/54-surfaces-settings.js`,
  the zh/en dictionaries, `presets/lead/skills/start/SKILL.md`,
  `docs/design/40-cockpit.md`, `docs/decisions.md`, `docs/spec-trace.md`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1053 pass, 0 fail); targeted `node --test` on
  `tests/lib/cockpit/run-settings.test.mjs`,
  `tests/lib/cockpit/cockpit-cases.test.mjs`,
  `tests/contracts/cockpit-client.test.mjs`,
  `tests/contracts/cockpit-settings-client.test.mjs` (component mount: custom
  selection writes nothing, empty custom is not sent, a written custom saves);
  `openspec validate --all --strict` (14 pass); `pnpm openspec:check` (PASS);
  `pnpm verify:fast` (PASS).
- 未执行的检查: a live model H0 with a custom evidence value (no
  provider-backed page run in this session); the keyless mapping test and the
   component/route tests carry the claim instead. Not claimed as passed.

## Deviation Register

- none: an empty custom is refused rather than coerced to `auto`; the card
  allowed either and the refusal keeps the human's selection visible.
