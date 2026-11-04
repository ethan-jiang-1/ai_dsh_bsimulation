---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: the gate caught the 11 real shape sites before the fixes; fixtures prove TS2339/TS2353 and a missing compiler is a gate error; typecheck 0, verify 16 gates PASS, test 956/956. No behavior change, no new dependency.
---

# Issue: 静态形状门：宽松 checkJs 接入 verify

## 问题与期望结果

产品代码是 `.mjs`，没有 `tsc`/`checkJs` 门，全仓只有 3 行 JSDoc 类型注解。
选项包（`{ id, yes }`、`{ question, slug, bpText }`、`{ sessionId, run }` 等）
没有形状，调用点把字段名拼错时只有运行时才暴露。期望：`pnpm verify` 里有一个
宽松的静态形状检查，钉住这些内部选项包；新代码写错字段能立刻变红。

## 当前情况

同一批 `src` + `scripts` 文件（排除生成的 `client.js`）：

- 严格口径：1106 条错误，几乎全是 implicit-any（缺 JSDoc）；
- 关掉 implicit-any（`--checkJs --strict false --noImplicitAny false`）：11 条；
- 11 条全是“选项包未声明形状”，外加 `start.mjs` 的 signal 字符串类型。
- `typescript` 6.0.3 已是 devDependency；没有新增运行时依赖。

## 未决问题

- 门放在 `pnpm verify` 还是只用独立的 `pnpm typecheck`？——选 `verify`；否则
  不会在 pre-commit 跑到。
- 是否打开 `noImplicitAny`？——本轮不打开，否则是 1106 条；先钉边界，后续再
  ratchet。
- 是否检查 `src/client/**`？——不检查：DOM 全局与生成的 bundle 不在这个门的
  目标内，且 `client.js` 是生成文件。

## 下一步

1. 新增 product-file 列表的宽松 `checkJs` 检查与负例 fixture；
2. 修 11 条形状错误（JSDoc `@param` + 一处 signal 收窄）；
3. 接入 `verify`，加 `pnpm typecheck`，写 D 记录。

## 方案与取舍

- **完整 TS 迁移**：1106 条 + 全仓改造，收益是编译期类型；当前运行时
  `validateState`/gate 已承担边界，成本远大于收益。不做。
- **ESLint + jsdoc 插件**：新依赖与新配置面，规则比 `tsc` 窄。不做。
- **宽松 checkJs（选中）**：用已装 `typescript`，显式产品文件列表，排除 client
  与 vendor；只抓“已知对象上的未知属性/错误调用”，成本 < 5s。
- **不加门，只写 D 记录**：11 条形状错误会继续漂移；已有证据表明选项包是活
  的（W1 刚改过 createCase/adopt 的输入面）。不选。

## Change map

- change_count: 1
- changes: `2026-11-04-static-shape-gate`
- carried_by: none
- why_this_many: 一个工具门 + 11 处形状修复是同一验收面；无行为 delta，走
  `skip_specs`。
- not_split_because: 拆成“门”和“修错”会留下一个永远红的门，或一个没有门的修复。
- landing_order: none

## 验收标准

- `pnpm typecheck` 在 11 条修复后为 0 条错误；
- 负例 fixture（一个未知属性）能让 gate 变红；gate 在 `pnpm verify` 里；
- 单个 gate 耗时 < 5s；`pnpm test` 与现有 15 个 gate 全绿；
- 不改变产品行为，不打开 `noImplicitAny`，不把 `client/` 或 vendor 拉进来。

## 落地关联

- change: `2026-11-04-static-shape-gate` (archived 2026-11-04)
