# Issue: client.js section 完整性守卫（A− Phase 4）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`client.js` 是 1516 行的预构建 browser bundle，顶部有 section map，六个
`// --- ... ---` 段承担字典、样式/primitive、host bridge、pure helpers、surface
renderers、slot registration。当前没有测试保证：
1. 新增/改名 section 必须出现在 map；
2. 导出的 `apply`/`decisionDocument` 等公共面不会悄悄丢失。

期望：加一个 section/export 守卫，不拆文件（DSH 只加载一个 bundle），让 1516 行成为
有地图、有边界的预构建产物，而不是不可审计的平铺源文件。

## 当前情况

- 6 个 section；map 是手写注释。
- `tests/contracts/cockpit-client.test.mjs` 已经加载 bundle 并验证 tabs/Decision；
  但没有 section map 完整性或 export 清单断言。
- `client.js` 没有 build step；拆文件会引入 loader/build 链，超出 A− 的结构收益。

## 方案与取舍

- 在 `cockpit-client.test.mjs` 增加一个 contract test：解析六个 section 标题、解析
  section map、验证一一对应；再 pin 公共 exports。
- map 与 section 标题使用显式 alias 表（Dictionaries / Style tokens / Host bridge /
  Pure helpers / Surface renderers / Slot registration），新增 section 必须更新 alias。
- 不做：不拆 `client.js`、不改 bundle 格式、不改 UI 行为。

## 验收标准

- section 数必须为 6；每个标题在 map 中有对应概念；缺一即红。
- exports 必须包含现有公共 API；缺一即红。
- `pnpm test` 646；`pnpm verify` 13 gates；无产品行为变化。

## Change map
- change_count: 1
- changes: `2026-10-28-client-section-guard`
- why_this_many: 一个 contract test；没有独立 capability/landing 边界。
- not_split_because: 守卫与 map/alias 必须一起落地，否则没有意义。
- landing_order: `2026-10-28-client-section-guard`

## 落地关联

- change: `2026-10-28-client-section-guard` (archived 2026-10-28)
