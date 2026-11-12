# Tasks

## 1. The entry shows the pace

- [x] 1.1 Red tests first: the pure formatter over auto/fast/medium/slow/custom
      in zh and en, the no-claim states (loading, read error, save error, no
      workspace), and a two-component mount where a page save changes the entry
      text without a remount.
- [x] 1.2 Add `settingsEntryLabel` to `54-surfaces-settings.js`, render it in
      the composer entry from the shared settings cache, and export it for the
      contract test.
- [x] 1.3 zh + en `settings.entryWith` and `settings.entryUnread` keys; no CJK
      outside the zh dictionary.
- [x] 1.4 Update `docs/design/40-cockpit.md`'s entry sentence and the spec
      trace after archive.

## 2. Verification

- [x] 2.1 Targeted: `tests/contracts/cockpit-client.test.mjs`,
      `tests/contracts/cockpit-settings-client.test.mjs`,
      `tests/contracts/client-parts.test.mjs`,
      `tests/contracts/spec-trace.test.mjs` (pass).
- [x] 2.2 `pnpm test` (1055 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)
- [x] 2.5 A two-component mount of the real bundle shows `设置 · 自动` before a
      save and `设置 · 快` after it, with no remount; a real-browser screenshot
      is not taken and is named in the Delivery Record.

## Delivery Record

- 外部行为: the composer entry renders `设置 · <pace>` / `Settings · <pace>`
  from the shared workspace settings cache, `设置 · 自动` by default, and follows
  a save without a refresh; loading, a read failure, a failed save, or no
  workspace shows a deterministic fallback and never a stale pace; the H0 file
  and the `start` read are untouched.
- 影响面: `client/parts/54-surfaces-settings.js` (pure formatter + entry),
  `client/parts/60-registration.js` (export), the zh/en dictionaries,
  `docs/design/40-cockpit.md`, `docs/spec-trace.md`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1055 pass, 0 fail); targeted `node --test` on
  `tests/contracts/cockpit-client.test.mjs`,
  `tests/contracts/cockpit-settings-client.test.mjs`,
  `tests/contracts/client-parts.test.mjs`, `tests/contracts/locale-default.test.mjs`,
  `tests/contracts/spec-trace.test.mjs` (44 pass); a two-component mount on the
  real bundle (page + entry) asserted `设置 · 自动` → save → `设置 · 快` and one
  POST carrying `pace: fast` with the locale preserved; `openspec validate --all
  --strict` (14 pass); `pnpm openspec:check` (PASS); `pnpm verify:fast` (PASS).
- 未执行的检查: a real-browser screenshot of the composer entry after a value
  change (no browser/dev-home page probe was run in this session; the
  component mount is the evidence). Not claimed as passed.

## Deviation Register

- none: the entry renders a formatter over the existing shared cache; the slot
  registration's own label stays the feature name.
