# Design

## Context

DSH resolves settings as schema defaults → composition base → user layer. The
bundle patch is a composition layer; a profile patch follows it, and a Settings
write lands in the user layer. `--dump-config` reports the resolved composition;
`profile-smoke` already proves a shared profile's explicit `locale: en` survives
install, and that install/setup never write the profile patch. The pack's client
already registers both dictionaries and never calls `setLocale`.

D42 originally used this exact bundle base and was live-verified (2026-10-23:
`lang=zh-CN`, Chinese shell/cockpit; a profile `en` won). D65 removed it for
shared-profile politeness; D94 then made setup record-only, leaving no default.
The host-boundary spec still described the removed setup row.

## Goals / Non-Goals

- Goal: a fresh Web profile with no preference opens Chinese; an explicit
  profile/user English preference still wins.
- Goal: no user file is written; setup stays record-only; uninstall's legacy-row
  cleanup is unchanged.
- Non-goal: the run's delivery language, the new-case selector, and the copy
  discipline (the other two changes in this card).

## Decisions

- Use the public `locale` config entry at the top level of `cordis.patch.yml`
  (`- id: locale`, `config.preference: zh`). It is a base default, not a
  `setLocale` call and not a profile write.
- Keep DSH's `en` fallback and browser detection intact: the base overrides the
  fallback only when the profile/user layers are silent.
- Document the shared-profile effect: a profile with no preference opens
  Chinese; a user who wants English selects it once in Settings. The alternative
  (dedicated-only) would need a second launch path and is rejected.
- Add a `profile-smoke` scenario for a shared profile with no preference (the
  effective base is `zh`) and keep the explicit-`en` scenario.
- The generated manual must say “bundle default zh, user setting wins”, not
  “the pack writes no Chinese default”; edit `checks/release/export-dist.mjs`
  and regenerate `_dist/安装手册.md`, never hand-edit the generated file.

## Alternatives

- `bsim setup` writes `locale.preference: zh` into the profile patch: D94
  already proved this duplicates the Settings field and leaves a row the product
  cannot repair; also no default without running setup.
- Client-side fallback on BizSim surfaces only: mixes an English shell with a
  Chinese cockpit and cannot distinguish an explicit `en` from DSH's fallback.
- `bsim start --patch` only: `dsh --profile bizsim` bypasses it, so the native
  launch order would no longer be the default path.
- Ask the user on first run: not a default, and it delays the first screen.

## Risks / Trade-offs

- [Shared profile with no preference flips Chinese] → documented in the manual
  and Settings; a user preference wins; D117 records the effect.
- [`--dump-config` row block may include a layered duplicate] → assert the
  effective `preference` in `profile-smoke`; if the dump is layered, compare the
  resolved value rather than the first row.
- [Docs drift] → update `40`, `67`, pack README, and the generated manual in the
  same change; `docs/spec-trace` after archive.

## Migration Plan

No data migration. Existing profiles without a preference gain the `zh` base on
upgrade; explicit profile/user preferences are untouched. The legacy setup
`locale` row, if present, still wins and `uninstall --legacy-rows` removes it by
exact text match. A user who wants English: Settings → General → Language →
English.
