---
status: 已修
opened: 2026-11-13
severity: P1
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-043: 客户端把 DSH locale 快照读成 id，en 界面永远记成 zh

## 症状

DSH 的 `locale.getLocale()` 返回 `LocaleSnapshot`，真实形状是
`{ active, locales, revision }`；客户端 registration 读 `snapshot.id`，因此
**永远拿到 undefined 并回落 `'zh'`**。在 en 界面：

- `SettingsTab`/`SettingsEntry` 把 `zh` 传给 `useRunSettings`，
  `syncSettingsLocale` 向 `runs/_run-settings.json` 写 `locale: "zh"`（或存储已是
  zh 时不写），H0 因此按 zh 交付；
- `CaseCard`、Brief、Process 的相对时间用 zh 格式化，en 界面显示“前天”而不是
  “2 days ago”。

## 根因

`packages/bizsim-pack/src/client/registration.mjs:23-24`：

```js
var snapshot = ctx.locale.getLocale();
return snapshot && snapshot.id ? snapshot.id : 'zh';
```

`vendor/dsh/packages/client/locale/src/client/index.ts:74-81` 的
`LocaleSnapshot` 只有 `active`，没有 `id`。测试的 fake ctx 用 `{ id: currentLocale }`
（`tests/contracts/cockpit-settings-client.spec.mjs` 的 `boot()`），所以套件一直绿，
真实宿主却永远 zh。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-locale.mjs
# locale snapshot given to the client: {"active":"en","locales":[],"revision":1}
# localeId() seen by every surface when the interface is en: zh
# settings POSTs while the interface is en: 1
# settings POST locale field: "zh"
# case card time text in en: "前天"
```

## 本该红的检查

客户端 locale 契约测试全部用手写 `{ id }` 快照，没有一条用 vendor 的
`LocaleSnapshot` 形状；也没有 en 界面下断言 settings POST 的 `locale` 字段。
`docs/design/40-cockpit.md` 的时间格式与 D118/D120 的 locale 交接都没有入口断言。

## 修好判据

- 永久回归: tests/contracts/cockpit-settings-client.spec.mjs :: the real DSH locale snapshot shape records en
- 覆盖：`getLocale()` 返回 `{active:'en',...}`，断言 POST body `locale === 'en'`，并有一个 en 时间戳。
- `registration.localeId` 优先读 `snapshot.active`，保留 `id` 作为旧 fake/兼容
  fallback；`localeSubscribe` 不变。
- 检查所有 `localeOf`/timestamp 调用吃到 en。

## 修复关联

- 期望 `fix: direct`（一处取值 + 契约测试）。
- oracle：`openspec/specs/cockpit/spec.md:517-521`（active locale en → 写 en）、
  `:164-165`（locale-aware timestamps）；D118/D120。
- 证据（2026-11-14，direct）: `tests/contracts/cockpit-settings-client.spec.mjs` :: the real DSH locale snapshot shape records en 先红后绿；`pnpm test` 全lane通过。
- 补记（2026-11-14，诚实修正）：命名测试是修复后补写的（产品修复先于该测试）；
  当时只有探索脚本 repro-locale 的红证据，测试本身没有先跑红。2026-11-14 变异验证：
  撤掉 `snapshot.active` 读取后该测试变红。
