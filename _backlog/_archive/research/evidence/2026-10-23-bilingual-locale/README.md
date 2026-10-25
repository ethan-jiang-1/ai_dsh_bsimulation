> Screenshots in this note are local-only and not committed; the
> measurements are the durable record.

# Bilingual locale live check — 2026-10-23

Non-authoritative evidence for change `2026-10-23-bilingual-locale`.

## Default (pack bundle, no profile locale entry)

- Pack patch: `- id: locale`, `name: @deepseek-ai/dsh-client-locale`, `config.preference: zh`.
- `document.documentElement.lang`: `zh-CN`.
- Shell: `新会话`, `插件`, `自动化任务`, `工作区`, `对话` / `轨迹` / `决策`, `更多`.
- Cockpit: `决策简报`, `判断`, `关键点`, `你的决定`, `证据`; identifiers stay English
  (`BizSim`, `FINAL`, `B-001`, `run`, `basis`/`scenario`/`assessment`).
- Screenshot: `zh-default-1280.png`.
- The synthetic brief's data strings remain English by design; they are data,
  not UI copy.

## Profile override (English wins)

- Profile patch: `- id: locale`, `config.preference: en`.
- `document.documentElement.lang`: `en`; no CJK; shell and cockpit English.
- Screenshot: `en-override-1280.png`.
- The profile patch was restored afterwards; the pack default remains `zh`.

## Notes

- DSH's Settings → General language row writes the same `locale.preference`
  through the profile Cordis patch; the profile override above is the testable
  equivalent. A user can switch English and it persists over the bundle default.
- The client does not call `setLocale`; the locale service owns the preference.
- No vendor edit, no shell/title change, no second locale axis.
- The zh probe reported 0 console errors; the en page mounted with the English
  shell and cockpit.
