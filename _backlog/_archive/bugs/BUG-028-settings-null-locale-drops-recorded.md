---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: writeRunSettings keeps the recorded locale for null/invalid input; new writer test, pnpm test 1083 pass, verify:fast PASS
---

# BUG-028: 设置保存带 locale:null 会丢掉已记录的界面语言

## 症状

设置文件已有 `locale: en` 时，一次普通的设置保存如果显式携带
`locale: null`（例如客户端加载到旧的空值后把整份对象写回），文件会变成
`locale: null`；随后 `bsim init` 读不到界面语言，回退 `zh`。  
规范明确写「The file SHALL also carry an optional `locale` ... no save may drop
it」；当前只保证「省略 locale」时保留，没保证「null/非法值」时保留。

## 根因

[`writeRunSettings`](../../packages/bizsim-pack/src/lib/run-settings.mjs#L183)：

```js
const recorded = readRunSettings(workspace).locale;
const locale = input !== null && typeof input === 'object' && 'locale' in input ? input.locale : recorded;
```

只要调用方带了 `locale` 键，就用它的值，哪怕值是 `null`/`fr`；随后
`normalizeRunSettings` 把非法值折成 `null`。`'locale' in input` 只区分「省略」，
不区分「有值但不合法」。

## 复现

```js
writeRunSettings(workspace, { locale: 'en' });
writeRunSettings(workspace, { pace: 'fast', locale: null });
readRunSettings(workspace).locale; // null
```

路由等价：

```json
POST /bizsim/run-settings
{ "workspace": "<project>", "settings": { "pace": "fast", "locale": null } }
```

成功后文件丢掉 `locale: en`，`resolveDeliveryLanguage` 回退 `zh`。

## 修好判据

- `writeRunSettings` 只在输入的 `locale` 是合法 `zh`/`en` 时覆盖；`null`、空串、
  未知值都保留已记录的 locale（没有记录时保持 `null`）。
- `POST /bizsim/run-settings` 的省略 / `null` / `zh` / `en` 四种输入都有测试；
  省略与 `null` 都保留 `en`，显式 `zh`/`en` 覆盖。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: direct` — `writeRunSettings` now treats only a valid `zh`/`en` input as an
override; `null`/empty/unknown keep the recorded locale. Test:
`tests/lib/cockpit/run-settings.test.mjs` :: a null or invalid locale keeps the
recorded interface locale. Targeted 9 pass; full suite/verify named in the
closeout. 来源：
[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md)
X1。owner：`cockpit`（settings writer）。
