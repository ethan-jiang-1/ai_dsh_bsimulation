---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-13
reviewer: agent:deepseek-v4.1-flash
review_note: Local-calendar dates for backlog cards and archive closeouts; full suite 1106 pass, verify:fast 15 gates PASS. This card's own reviewed date was written by the pre-fix closeout and is corrected to the local day; the pre-fix issue card remains the evidence.
---

# Bug: backlog:new 与 openspec:archive 用 UTC 取日期，本地凌晨建卡/归档会写成前一天

## 症状

在 Asia/Shanghai 的本地凌晨（UTC 仍是前一天）建卡或归档，工具写入的是 UTC 日期：

- 2026-11-13 04:25 建 `unrun-proof-closeout`，`pnpm backlog:new` 把文件名日期
  写成前一天（`2026-11-12`）、`opened: 2026-11-12`；
- 2026-11-13 05:13 归档并关卡，`pnpm openspec:archive ... --close` 写入
  `reviewed: 2026-11-12`，于是卡上出现 **`opened: 2026-11-13` + `reviewed:
  2026-11-12`**（审阅早于建卡）；
- 2026-11-13 05:14 再建本卡时，旧代码会把它写成 `2026-11-12-utc-date-in-cards.md`；
  本卡实际按本地日归档为 `2026-11-13-utc-date-in-cards.md`（修复后的对照）。

不影响产品，但影响两张账本的可读性：归档日期、审查日期、`_backlog` 目录名与团队
实际工作日不一致，跨凌晨的会话会出现"倒签"。

## 根因

两处都用 UTC 截断，而不是本地日期：

- `checks/backlog/new.mjs` 的 `today()`：
  `new Date().toISOString().slice(0, 10)`；
- `checks/openspec/archive-change.mjs` 的 `date` 默认值：
  `new Date().toISOString().slice(0, 10)`。

同一棵树的其它日期并不一致：`openspec:archive` 的归档目录前缀由 `openspec` CLI 生成
（本机得到 `2026-11-13-`），`tasks.md` 与 Daily 记录也按本地日写。所以这是两处工具
默认值的偏差，不是全仓约定。

## 复现

```sh
TZ=Asia/Shanghai date '+%Y-%m-%d %H:%M %Z'   # 2026-11-13 05:xx CST
node checks/backlog/new.mjs bug --slug repro --severity P2
# created _backlog/bugs/2026-11-12-repro.md（本地已是 13 日）
```

归档侧同理：`closeout()` 的 `date` 参数默认 `toISOString`，`--reviewed` 未传时
`moveCard` 用它写 `reviewed`。

## 修好判据

- 两个默认值改为本地日期（`toLocaleDateString('en-CA')` 或等价的本地 `YYYY-MM-DD`
  格式化），不改任何显式传入的 `--reviewed` / `--opened` 行为；
- 回归测试：`TZ=Asia/Shanghai` 下用固定时刻（如 `2026-11-12T20:25:00Z`，即本地
  11-13 04:25）断言 `today()` 返回 `2026-11-13`；`closeout` 的默认 `reviewed`
  同理；
- 已归档的 `_archive/issues/2026-11-13-unrun-proof-closeout.md` 的 `reviewed:
  2026-11-12` **不追改**：它是这个缺陷的证据，不是要修的数据；本卡按本地日归档为
  `2026-11-13-utc-date-in-cards.md`，作为修复后的对照；
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: direct`：`checks/gates/lib.mjs` 新增 `localDate(now)`（本地 `YYYY-MM-DD`）；
`checks/backlog/new.mjs` 的 `today()` 与 `checks/openspec/archive-change.mjs` 的默认
`reviewed` 都改用它。显式 `--reviewed` / 传入的 `date` 行为不变。

回归测试：`tests/checks/backlog-new.test.mjs :: the card date is the local day,
not the UTC day`（`TZ=Asia/Shanghai` 下 `2026-11-12T20:25:00Z` → `2026-11-13`）；
`tests/checks/archive-change.test.mjs :: the closeout review date is the local
day, not the UTC day`（fake local 2026-11-13 / UTC 2026-11-12）。

live 证据：2026-11-13 05:18 本地执行 `pnpm backlog:new bug --slug
cases-open-owned-case`，生成 `_backlog/bugs/2026-11-13-cases-open-owned-case.md`
（修复前会写成 `2026-11-12-`）。

不改已在档案里的 `_archive/issues/2026-11-13-unrun-proof-closeout.md` 的
`reviewed`：它是缺陷证据。本卡自身的 `reviewed` 由 pre-fix closeout 写成 12，已按
本地日校正为 13。观察来源：
[_archive/issues/2026-11-13-unrun-proof-closeout.md](../_archive/issues/2026-11-13-unrun-proof-closeout.md)
的"相邻观察"一节。
