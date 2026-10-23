# Issue: Bilingual cockpit — Chinese first, English selectable

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The BizSim Web GUI starts in English because the fresh browser falls back to
`en`; the pack's Chinese dictionaries are already registered and complete, but
nothing makes Chinese the product default. Expected: a fresh BizSim profile
opens in Chinese (shell + sidebar Brief + Decision view), English remains
selectable, and an explicit profile/user preference wins over the bundle
default. The copy is mixed by design: Chinese prose, English codes and artifact
names.

## 当前情况

- DSH locale: `@deepseek-ai/dsh-client-locale` reads the `locale` config form
  (`preference`), persists a user selection through the profile's Cordis patch,
  and falls back to `navigator.languages` then English.
- The pack client already registers `bizsim` `zh`/`en` dictionaries and binds
  every label through `ctx.locale`; `document.documentElement.lang` follows the
  active locale.
- Live experiment (2026-10-23): with the pack bundle patch
  `- id: locale` + `config.preference: zh`, the GUI opened with
  `lang=zh-CN`, `新会话` / `插件` / `对话` / `轨迹` / `决策` and a Chinese
  cockpit. A profile patch `preference: en` overrode it (verified separately).
- The host fallback `brand.localBuild` is replaced by the BizSim brand; the
  product name stays `BizSim` in both languages.

## 方案与取舍

| Option | Verdict | Why |
|---|---|---|
| Every plugin calls `ctx.locale.setLocale('zh')` on mount | rejected | it would overwrite an explicit user choice on every load; the locale service owns the preference |
| A plugin-local zh dictionary while the shell stays English | rejected | a second locale axis; mixed shell/plugin language; DSH already has one locale service |
| A profile-only seed | insufficient | it works for one home, but a fresh install still starts English; the bundle is the product default |
| Pack bundle patch sets `locale.preference: zh` | chosen | the bundle layer is the product default; a profile/user write is applied after it and wins; English remains selectable |

Mixed copy policy: translate prose, actions, states, and help; keep `BizSim`,
`DSH`, `FINAL`, `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`, `PEV`, `run`,
`schema`, and role/lens names in English. Codes and artifact names are stable
identifiers, not prose.

## 验收标准

- A fresh BizSim profile (pack bundle only, no profile locale entry) opens with
  `lang=zh-CN`; the shell and both cockpit surfaces are Chinese.
- A profile patch `locale.preference: en` overrides the bundle default and opens
  English; removing it returns to Chinese. English is selectable through DSH's
  Settings → General language row.
- The client source has no `setLocale(` call; the plugin never forces a locale.
- The `zh`/`en` dictionaries have identical key sets; key terms stay English in
  both dictionaries (e.g. `FINAL`, `D-ID`, `DEC`); the copy glossary is on file.
- A live zh screenshot and an en-override screenshot are recorded.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: `2026-10-23-bilingual-locale`
- why_this_many: the bundle default, the copy policy, and their tests are one
  bilingual contract; a split would let a default land without the copy rules.
- not_split_because: the locale default and the mixed copy are one user-facing
  language experience; the cockpit surfaces already read both dictionaries.
- landing_order: 5 (post-brand follow-up)

## 落地关联

- change: `2026-10-23-bilingual-locale` (archived 2026-10-23)
- verification: fresh pack-default zh (`lang=zh-CN`, Chinese shell/cockpit,
  screenshot); profile `preference: en` override (`lang=en`, English shell/
  cockpit, screenshot); profile restored; locale tests 5/5; `pnpm verify` 9/9,
  `pnpm openspec:check` PASS, `pnpm test` passes.
- triggers: T-004 waits for a real BP + human reviewer; T-013 waits for a real
  cases-home need; no other trigger fired.
