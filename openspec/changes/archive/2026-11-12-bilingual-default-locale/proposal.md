# Proposal: bilingual-default-locale

## Why

A fresh BizSim Web profile opens in English whenever the browser is not Chinese:
the bundle has no locale default, DSH falls back to `en`, and the only Chinese
default in the tree is a host-boundary requirement saying a dedicated
`bsim setup` adds `locale.preference: zh` — but setup has been record-only since
D94, and a contract test asserts the bundle does not set a locale. The spec, the
code, and the product intent disagree. The user's 2026-11-12 instruction is
explicit: the product starts in Chinese by default, with English selectable.

## What Changes

- Add a top-level `- id: locale` entry to `cordis.patch.yml` with
  `config.preference: zh`. This is the composition base: a profile patch, a
  Settings preference, or a CLI patch wins; the pack writes no user file and
  never calls `setLocale`.
- Update `locale-default.test.mjs` to pin the base and the no-forced rule; add a
  profile-smoke scenario for a shared profile with no preference and one with an
  explicit `en`.
- Reconcile the host-boundary requirement, `40-cockpit`, `67`, the pack README,
  and the generated install manual with the base-layer mechanism.
- 明确不做：不写 profile/settings，不调用 `setLocale`，不新增第二个界面语言轴，
  不改 shell/document title，不翻译标识符，不移除 English。

## Capabilities

### New Capabilities

- none: `host-boundary` already owns the bundle's locale default.

### Modified Capabilities

- `host-boundary`: the bundle sets the Chinese locale base; a profile/user
  preference wins; setup writes no row; the shared-profile effect is explicit.

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`,
  `tests/contracts/locale-default.test.mjs`, `checks/release/profile-smoke.mjs`,
  `openspec/specs/host-boundary/spec.md`, `docs/design/40-cockpit.md`,
  `docs/guides/67-dsh-pack-conformance.md`, `packages/bizsim-pack/README.md`,
  `checks/release/export-dist.mjs` + `_dist/安装手册.md`, `docs/decisions.md`.
- Compatibility: a profile with no locale preference opens Chinese; an explicit
  profile or user `en` stays English; a legacy setup `locale` row still wins and
  `uninstall --legacy-rows` still cleans it. No data/format change.
- Acceptance: fresh profile `lang=zh-CN`; Settings English persists; a shared
  explicit `en` is preserved; install/setup leave the profile patch
  byte-identical; `pnpm verify`, `pnpm test`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-11-12-bilingual-product-language`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: the locale default is a host-boundary/D-line reversal that can
  land and roll back alone; the run delivery language and the cockpit entry are
  separate capability contracts.
- not_split_because: the default, the run language, and the UI entry are one
  user-visible language promise; the default's D-line reversal must be reviewed
  separately from the run-protocol and cockpit deltas.
- landing_order: bilingual-default-locale, bilingual-run-language,
  cockpit-language-contract

## Change Focus

- primary owner: `packages/bizsim-pack/cordis.patch.yml`
- seam: config
- bounded question: can the bundle set a Chinese base while a profile/user
  preference wins and no user file is written?
- adjacent contracts: `cockpit` (copy/default wording), `distribution`
  (install/manual), `deployment` (setup and the legacy locale row).
- evidence seam: `dsh --dump-config` on fresh and shared profiles; the live
  page `lang` plus Chinese copy; `tests/contracts/locale-default.test.mjs`.
- not in scope: the run's delivery language, the new-case selector, the copy
  discipline.
- triggered policies: openspec/policies/simple-reliable-control.md;
  openspec/policies/evidence-and-claims.md

## Approval

- approver: human:bowhead
- date: 2026-11-12
- decision: approved
- conditions: bundle base only; no profile/settings write; a user/profile
  preference wins; a live page check on a fresh isolated profile; D117.
- decision_id: D117

## Routing

- class: protected
- single home: `openspec/specs/host-boundary/spec.md`
- discovery entry: `docs/design/40-cockpit.md` +
  `docs/guides/67-dsh-pack-conformance.md`
- earliest capture layer: the bundle patch
