# Issue: pack 目录独立启动 — 独立 home/profile、数据根、first-run

> 立卡: 2026-10-25 | 状态: 已完备 | 类型: Task

## 问题与期望结果

`packages/bizsim-pack` 目录本身可以复制到一个独立环境，用自己的 DSH_HOME/profile 启动，不依赖本仓库的 `dev/env.sh`、`vendor/dsh` submodule、root pnpm workspace；case 数据在 pack 之外。期望：一条文档化的 bootstrap 路径 + 可重复 smoke；不是新 runtime。

## 当前情况

- pack 代码自包含（bsim 只用 Node 内置；src 无外部运行时 import），这是好底子。
- 只有 repo 级 `dev/env.sh`，强制 vendor/dsh + runtime/harness-home；不能带走。
- 没有 bootstrap/doctor：建 home、建 profile、装 pack、选 port、定 case root、起 Web/headless。
- 没有默认数据根；`runs/` 是本仓库约定。
- 没有 first-run：模型/provider/凭证、profile 模板、workspace 注册、UI 打开 case。
- preset 技能目录按 `node_modules/dsh-bizsim-pack/...` 解析，假定已装进 profile；直接 `--patch` 未验证。
- 没有 clean-room smoke；L2 是开发机上的 profile install。
- cockpit 接受任意绝对路径的 run-like 目录；共享 Web 的信任边界未声明。

## 决策

- **级别**：L2 作为契约——pack 内的 `bsim setup` 用 DSH 原生命令创建独立 `DSH_HOME`/web profile 并安装 pack（link/file）；L3 是可选薄包装，不单独立约。直接 `--patch` 从 pack 目录启动不作为契约。
- **数据根**：`BSIM_CASES` 环境变量优先；bootstrap 默认建议 `<home>/cases` 或 pack 的 sibling `cases/`，绝不写进 pack。
- **first-run**：setup 只建 home/profile/数据根并打印启动命令；模型/provider/凭证仍由 DSH 自己的设置负责，不在 pack 里复制一套。
- **Web 边界**：单用户本地 Web；共享 Web/tenant 是 non-goal。
- **入口**：`bsim setup` / `bsim doctor` 是 `bsim` 的子命令，不是第二个 executable entry，不启动自己的 webserver，只编排 `dsh`。

## 方案与取舍

- 直接 `--patch` 从 pack 目录启动：不建 profile，最接近“目录独立”，但 preset 技能解析和 bundle row 包名解析都假定安装；需要改 preset 解析，风险高，否决。
- 只支持干净 profile install：标准，但不满足“目录独立启动”，不足以覆盖本卡。
- 推荐：L2 —— pack 自带 `bsim setup`，用 DSH 原生命令建独立 home/profile 并安装，数据根在 pack 外；`bsim doctor` 做只读自检；L3 只做薄包装。

## 验收标准

- 复制 pack 到临时目录，设全新 DSH_HOME，按 `bsim setup` 一条命令建 profile；pack 目录只读，无写入。
- 在 pack 外数据根 init 一个 case，`BSIM_CASES` 下 `bsim list`/cockpit 能看见；重装 pack 不删 case。
- `bsim doctor` 检查 dsh、profile、pack 版本、one-of-two、数据根可写、端口占用；失败有明确错误。
- 负向：缺 dsh、宿主版本不符、端口占用、pack 只读、数据根不可写，均有明确错误。
- 一次真实 Web 会话（preset mount）或 headless turn 的证据；无模型时标 controlled observation。

## Change map

- change_count: 1
- changes: standalone-bootstrap
- why_this_many: one environment contract: bootstrap, doctor, data root, and smoke share the same topology and acceptance.
- not_split_because: bootstrap without a data root would create cases inside the pack; a data root without bootstrap would not make the directory independently startable.
- landing_order: topology decision -> setup/doctor -> data root -> clean-room smoke -> docs.

## 落地关联

- change: standalone-bootstrap (2026-10-25, proposed)
