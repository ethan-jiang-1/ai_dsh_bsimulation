# Issue: case 的数据承诺、默认位置与删除契约

> 立卡: 2026-10-27 | 状态: 已结 | 类型: Feature

## 问题与期望结果

FAQ 26 的结论是“先定承诺，再找家”。BizSim 的 case 实际是 P2（项目内、用户可见、可带走），但默认 `bsim setup` 把 case root 放在 `<DSH_HOME>/cases`，把用户交付物放进了机器本地的 app home；同时没有一张数据卡说明每块事实的权威、寿命、删除和迁移。

期望：case 的承诺被写成一张可检查的数据卡；新部署默认不再把 case 放进 `DSH_HOME`；`bsim doctor --data` 能打印每个数据的归属和清理方式；卸载/删除有一条明确的命令与文档路径。

## 当前情况

- `setup` 默认 `path.join(home, 'cases')`（`scripts/bsim/commands/setup.mjs`）。
- README Data、安装手册 §4、guide 67 §3、design 50/70 各写一部分，没有单一表格。
- 没有 `clean`/`delete` 命令；卸载后 `$DSH_HOME/bizsim/setup.json` 残留。
- `doctor` 不打印数据归属，也不提示 case root 在 home 内。

## 未决问题

- 默认位置：已定 `~/BizSim/cases`（用户可见、不随 DSH home 生命周期）；显式 `--data` 仍可覆盖；已有 setup 记录保持原路径。
- 删除范围：只清部署元数据，不碰 case、session、profile；case 由用户自行删除。

## 下一步

写数据卡 → 改 setup 默认与 doctor → 加 `bsim clean` → 更新 specs/tests/docs。

## 方案与取舍

- 不改“case 就是目录”的 D32；只改默认位置和契约表达。
- 不用 `ctx.storageDomain`：case 要用户可见、可复制、可被 Host 外的 CLI 写；domain 不适合。
- `clean` 只删 `$DSH_HOME/bizsim` 记录，避免误删用户内容。

## 验收标准

- `bsim setup` 无 `--data` 时 case root 在 `$DSH_HOME` 之外，并记录在 setup 记录里。
- 已有 setup 记录不因升级改变；`bsim doctor` 对 case root 在 home 内给出 warning。
- `bsim doctor --data` 打印 home、profile、cases root、setup 记录、sessions、pack、workspace-documents 的路径/存在性/归属/删除方式。
- `bsim clean --home <dir> --yes` 只删部署记录；case、sessions、profile 不变。
- 数据卡覆盖 case README 的每个 top-level path 和 home 侧每块部署数据；`pnpm verify`、`pnpm test` 通过。

## Change map
- change_count: 1
- changes: 2026-10-27-case-data-contract
- why_this_many: 一个“case 数据承诺”契约；默认位置、数据卡、doctor 和清理是同一条承诺的实现，拆开会让文档与行为不同步。
- not_split_because: 位置改了但数据卡没改，用户仍不知道删什么；数据卡有了但没有 doctor/clean，卡不可执行。
- landing_order: 数据卡与 D 行 -> setup 默认/doctor -> clean -> specs/docs/tests。

## 落地关联
- change: `2026-10-27-case-data-contract` (archived 2026-10-27)
