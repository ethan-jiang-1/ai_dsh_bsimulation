# BUG-003: bridge close cannot resolve an archived change or preserve a multi-change card

> 严重级别: P1 | 发现: 2026-10-25 | 状态: 已修 
> 修复: bridge-closeout

## 症状

- `openspec archive` 会把 `openspec/changes/<id>` 改名为 `openspec/changes/archive/YYYY-MM-DD-<id>`，但 `pnpm backlog:move <card> --change <id>` 只认 `openspec/changes/<id>` 或 `openspec/changes/archive/<id>`，不认日期前缀。
- 多 change 卡片已经有多条 `- change:` 链接时，`setChangeLink` 只替换第一条匹配行；close 第三个 change 会覆盖原来的第一条，而不是追加/更新对应的那一条。
- `setChangeLink` 无条件写 `(archived <date>)`，即使 change 还在 active，记录会提前声称已归档。

## 根因

- `checks/backlog/move.mjs` 的 `changeExists` 只做精确路径检查；`checks/gates/openspec.mjs` 的 `changeExists` 却接受 `name.endsWith('-'+id)`，两套 resolver 不一致。
- `setChangeLink` 使用非全局的 `text.replace(/^([-*]\s*change:\s*).*$/m, line)`，只替换第一个匹配。
- `setChangeLink` 的文案是硬编码 `archived`，没有根据 change 所在位置计算状态。

## 复现

1. 建 temp root：`openspec/changes/archive/2026-10-22-change-a`、`_backlog/issues/card-a.md`，卡片的 `Change map` 包含 `change-a`。
2. `checkCardShape` 返回 `[]`。
3. `moveCard({ id: 'card-a', status: '已结', change: 'change-a', archive: true })` 抛 `change not found: change-a`。
4. 另建三 change 卡，`落地关联` 已有 `change-a`、`change-b`；以 `change-c` 调用 `moveCard`，结果第一条被替换成 `change-c`，`change-a` 丢失。

## 修好判据

- `move.mjs` 与 gate 共用同一个 change resolver，`archive/YYYY-MM-DD-<id>` 能按 stem 解析。
- `--change` 可重复或逗号分隔；按 change id 更新对应行，保留其他链接；重复调用幂等。
- 归档目标已存在时拒绝覆盖；错误信息包含 target path。
- `落地关联` 的状态按 change 实际位置写 `proposed`/`applied`/`archived`，不提前声称 archived。
- `tests/checks/backlog-move.test.mjs` 覆盖 dated archive、多 change、幂等、目标存在四个 case；`pnpm test`、`pnpm verify`、`pnpm openspec:check` 绿。

## 修复关联

- change: `bridge-closeout`
- 处理顺序: 1/3（A 先落；B/C 依赖它的 close 行为）
