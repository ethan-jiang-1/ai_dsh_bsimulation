# Proposal: 2026-10-23-bilingual-locale

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The bundle no longer sets `locale.preference: zh`; D65 gives that
> default to a dedicated `bsim setup` and leaves shared profiles untouched. The
> Chinese-copy rule survives. See [STATUS.md](../STATUS.md).

## Why

A fresh BizSim profile opens in English: DSH's locale service falls back to the
browser language and then English, and the pack never sets a product default.
The pack already registers complete `bizsim` `zh`/`en` dictionaries and the
cockpit surfaces bind every label through `ctx.locale`; the missing piece is the
bundle-level default. BizSim is Chinese-first, with English selectable and key
identifiers kept in English.

Live experiment (2026-10-23): a pack bundle patch `- id: locale` with
`config.preference: zh` opened the GUI with `lang=zh-CN`, Chinese shell copy
(`新会话`, `插件`, `对话/轨迹/决策`) and a Chinese cockpit. A profile patch with
`preference: en` overrode it.

## What Changes

- Add the public `locale` config entry to the pack bundle patch:
  `- id: locale`, name `@deepseek-ai/dsh-client-locale`, config
  `preference: zh`. A profile/user preference is applied after the bundle and
  wins; English remains selectable in Settings → General.
- Do not call `ctx.locale.setLocale` from plugin code; the locale service owns
  the preference.
- Codify the mixed copy policy in a glossary and tests: Chinese prose; English
  `BizSim`, `DSH`, `FINAL`, `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`,
  `PEV`, `run`, `schema`, and role names. Assert zh/en key parity and the key
  terms.
- Record live zh-default and en-override screenshots.

明确不做：no forced `setLocale`, no plugin-local dictionary, no second locale
axis, no vendor edit, no shell/title change, no translation of identifiers or
product names.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `host-boundary`: the bundle defaults the GUI locale to Chinese through the
  public `locale` config entry.
- `cockpit`: Chinese copy keeps identifiers and the product name in English.

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`,
  `tests/contracts/locale-default.test.mjs`,
  `tests/contracts/cockpit-client.test.mjs`, `docs/design/45-cockpit-copy.md`,
  `docs/design/40-cockpit.md`, `docs/spec-trace.md`, `docs/decisions.md`, and
  the live evidence note.
- Compatibility: the bundle layer sets a default; a profile/user write
  overrides. No projection, view, tab, run bundle, or host title changes.
- Acceptance: the live checks and the keyless tests below; `pnpm verify`,
  `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-23-bilingual-locale`
- change_count: 1
- why_this_many: the bundle default, the copy glossary, and their tests are one
  bilingual contract; splitting them would let the default land without the copy
  rules.
- not_split_because: the locale default and the mixed copy are one user-facing
  language experience; the cockpit already reads both dictionaries.
- landing_order: 5 (post-brand follow-up)

## Change Focus

- primary owner: `host-boundary`
- seam: config
- bounded question: can the pack default the GUI to Chinese without forcing a
  user's locale, while keeping English selectable and identifiers English? yes.
- adjacent contracts: `cockpit` (copy policy), `locale` (read only; no vendor
  change)
- evidence seam: the live zh-default and en-override checks; the zh/en
  dictionaries and their key-term tests
- not in scope: a forced `setLocale`, a plugin-local locale, a second language
  selector, the shell, the document title, translation of codes/artifacts
- triggered policies: none: no policy triggered; no vendor edit and no second
  state writer

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: bundle-level default only; profile/user override wins; no
  `setLocale`; Chinese prose with English identifiers; no vendor/shell edit.

## Routing

- level: L3
- owner files: as `## Impact`
- single home: `openspec/specs/host-boundary/spec.md` (default) and
  `openspec/specs/cockpit/spec.md` (copy); the pack bundle patch is the carrier
- discovery entry: `_backlog/issues/2026-10-23-bilingual-locale.md` → this
  change → the specs
- earliest capture layer: the bundle patch and the client dictionaries
