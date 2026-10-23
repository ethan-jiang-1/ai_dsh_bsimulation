# Design

## Context

- DSH's `@deepseek-ai/dsh-client-locale` owns the `locale` config form with a
  `preference` field. A profile/user selection is persisted through the profile
  Cordis patch; the browser language is the fallback when no preference exists.
- The bundle patch layer is applied before the profile patch. A pack bundle
  entry `- id: locale` with `config.preference: zh` is therefore a product
  default; a profile/user write after it wins.
- The pack client registers `bizsim` `zh`/`en` dictionaries and binds all labels
  through `ctx.locale`; the locale service is the only locale axis.
- Live experiment: with the pack bundle entry, the GUI opened `lang=zh-CN`,
  Chinese shell and cockpit; a profile entry `preference: en` opened English.
- The brand row uses `BizSim` in both languages; the product name is stable.

## Goals / Non-Goals

Goals:

- A fresh BizSim profile opens Chinese (shell + cockpit).
- A profile/user preference overrides the default; English stays selectable.
- Mixed copy: Chinese prose, English identifiers/artifact names.
- Tests pin the bundle entry, the no-forced-locale rule, dictionary parity, and
  key terms.

Non-Goals:

- No `setLocale` in plugin code; no plugin-local dictionary or second selector.
- No vendor edit, no shell/title change, no translation of `FINAL`/`D-*`/`DEC-*`.

## Decisions

1. **Default at the bundle layer.** `- id: locale` with
   `name: @deepseek-ai/dsh-client-locale` and `config.preference: zh` is the
   product default; the profile patch is applied after and overrides it.
2. **No forced locale.** The plugin never calls `setLocale`; a user who chose
   English keeps English across loads.
3. **One locale axis.** Use the DSH locale service and typed dictionaries; do not
   add a plugin-local language preference.
4. **Mixed copy by contract.** Chinese prose and actions; English codes,
   artifact names, schema fields, role/lens names, and `BizSim`. The glossary
   owns the list; the tests pin the dictionary parity and key terms.
5. **Pin the entry.** The test asserts the locale entry's id, package name, and
   preference; a DSH bundle rename is caught rather than silently reverting the
   default.

## Alternatives

- **`ctx.locale.setLocale('zh')` on mount.** Rejected: it overwrites an explicit
  user choice on every load; the locale service owns the preference.
- **Plugin-local zh dictionary while the shell stays English.** Rejected: two
  locale axes and a mixed shell/plugin language.
- **Profile-only seed.** Rejected as the product default: a fresh install still
  opens English; the profile seed remains the user override mechanism.
- **Translate codes/artifacts.** Rejected: `FINAL`, `D-*`, `B-*`, `DEC-*`,
  `DECISION.json`, `run`, and `schema` are stable identifiers; translating them
  breaks search and audit.

## Risks / Trade-offs

- **A user who wants English** must select it once in Settings → General; the
  profile write persists and wins over the bundle default.
- **The locale entry id/package** is a DSH public surface; the test pins it. If
  DSH renames the entry, the patch fails the test rather than silently showing
  English.
- **Chinese shell completeness** is DSH-owned; the shipped zh dictionary covers
  the shell. If a new shell string is untranslated, it falls back to English;
  the cockpit dictionaries are complete.
- **The brand row** stays `BizSim`; the name is not translated.

## Migration Plan

None. The bundle patch adds a default; a profile/user preference is unchanged
and wins. No projection, view, tab, store, or run bundle changes.
