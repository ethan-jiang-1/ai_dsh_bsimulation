# Issue: 启动时知道 workspace（`bsim start` + doctor 读数 + README / `_dist` 手册）

> 立卡: 2026-11-01 | 状态: 已结 | 类型: Feature

研究：[2026-11-01-workspace-as-product](../research/2026-11-01-workspace-as-product/README.md) · **进程模型与命令面** [cli-contract](../research/2026-11-01-workspace-as-product/cli-contract.md) · 待拍板 [decision-register](../research/2026-11-01-workspace-as-product/decision-register.md)

上游卡：[workspace-placement](../_archive/issues/2026-11-01-workspace-placement.md)（`bsim setup --workspace` 之后，`bsim start` 才有解析基础）。

## 问题与期望结果

数据落点（`workspace-placement`）和会话绑定（`workspace-session`）解决之后，还差**入口的最后一公里**：

- 用户怎么「启动一次就知道 workspace」？今天的文档教用户 `export BSIM_CASES=...` 再 `dsh --profile bizsim`，产品契约漏在 shell 史里。
- 部署出问题时，用户怎么知道「我这次开的是哪个 workspace、它可写吗、里面有哪个 run」？今天 `bsim doctor` 只认识 case root。
- 两份面向用户的文档（仓库 `README` 与 `_dist/安装手册.md`）今天描述的是 case root 模型；手册是生成物，模板硬编码在 `checks/release/export-dist.mjs` 里。

期望结果（可观察）：

- `bsim start [--workspace <dir>] [--profile <p>] [--port <n>]` 一条命令完成：解析 workspace → 设 `BSIM_WORKSPACE` → exec 原生 `dsh --profile` → 打印可打开的 URL。**不引入第二 runtime**。
- `bsim doctor` 打印这次部署的 workspace（路径、可写性、标记状态、run 数）并在不可用时给出可执行修复；`--data` 的数据卡增加 workspace 与推演集两行。
- `README` 与 `_dist/安装手册.md` 讲同一件事：profile 是启动组合，workspace 是用户的项目，`runs/` 是产品唯一创建的数据面；旧 case 的迁移用 `bsim adopt`。

## 当前情况

- 启动命令只有 `dsh --profile bizsim --port 3132 --no-open`；`setup` 打印的命令行里带 `export DSH_HOME` / `export BSIM_CASES`。
- `bsim doctor` 检查 home、profile、pack 身份、`workspaceDocuments`、case-root 类型/边界、端口；没有 workspace 概念。
- `README.md` 的 Quick start 是 `pnpm ...` 开发口径 + `pnpm dsh plugin --profile bizsim add link:...`；`_dist/安装手册.md` 六节里第二、三、四节按 case root 写，第六节的 14 行排障也按 case root 写。
- 手册由 `pnpm export-dist` 从 `checks/release/export-dist.mjs` 内的模板生成；`checks/gates/release.mjs` 校验版本/包名/基线三行，`_dist` 下只允许这一份被跟踪。
- `BSIM_CASES` 的弃用提示与升级文案没有落点（依赖 DR-3）。

## 未决问题

1. **DR-4** 是否新增 `bsim start`（推荐新增）——不加则本卡的验收退化为「环境变量 + 文档」，产品口径弱一档。
2. **DR-3** `BSIM_CASES` 的弃用话术与时限（影响手册的升级与排障两节）。
3. **DR-8** 发版节奏（影响本卡的手册是「一次写全」还是「先写 0.2.0 再补 0.2.x」）。
4. 手册是否要为新用户加一节「第一次使用：选一个项目目录」，还是在「启动」节里内联。

## 方案与取舍

- **`bsim start` 作为薄封装**：只做三件事——解析 workspace、设环境、exec `dsh`；失败时打印 `bsim setup` 的修复命令。与 `setup` 一样走原生 CLI，不碰 vendor。进程模型（`spawn` + `stdio:'inherit'` + 信号转发 + 退出码透传 + Windows 限制）已写成可执行规格：[cli-contract](../research/2026-11-01-workspace-as-product/cli-contract.md) §6。
- **doctor 只读**：workspace 检查包括「存在且是目录 / 可写 / 有可识别标记或至少一个 run / 不在受保护根内」；不自动修。
- **手册重写而非补丁**：模板整篇重排为「产品形态 / 安装 / 指定工作区 / 启动 / 数据与保留 / 升级与卸载 / 排障」，因为旧结构的主语是 case root，逐段打补丁会留下两套说法。
- **否掉的**：让用户自己 `export BSIM_WORKSPACE`（契约外泄）；把 `BSIM_CASES` 永久保留为 workspace 别名（两套模型）；在 `start` 里做端口探测/自动建 profile（`setup` 的职责）。

## 验收标准

1. `bsim start --workspace W --profile bizsim --port N` 以 `BSIM_WORKSPACE=W` exec 原生 `dsh`，打印 URL；除 home/profile 外不写任何路径；`dsh` 不存在时报出安装指引。
2. 解析优先级可观察：`--workspace` > `BSIM_WORKSPACE` > setup 记录 > 从 cwd 向上找到的 `runs/` > 明确报错；每一级都有测试。
3. `bsim doctor` 在 workspace 缺失/不可写/是文件/在受保护根内时给出 `FAIL` 行与修复命令；`--data` 输出 workspace 与推演集两行（含 owner 与删除步骤）。
4. 运行 `pnpm export-dist` 后，`_dist/安装手册.md` 含：产品形态、三种指定工作区的方式、`bsim start`、数据与保留、0.1.x→0.2.0 的 `adopt` 升级段、与实现一致的排障行；`pnpm verify` 的手册校验通过。
5. 手册与 README 都明确写出 FAQ 16 的那个坑：**DSH 首用会自动建一个 Documents 下的默认 workspace，它不是你的项目**；产品入口是 BizSim 标签里的选择/打开流程。
6. `bsim start --workspace W` 之后，页面在没有本地选择时仍能拿到 W：host 的 `GET /bizsim/workspace` 解析 env → setup 记录 → null。
7. `README.md` 的 Quick start 在一台干净临时 home 上逐字可执行，实际输出被记录（不是「应该可以」）。
8. `pnpm verify`、`pnpm test` 绿。

## Change map

- change_count: 1
- changes: `workspace-launch`
- why_this_many: 一个可观察契约——「启动命令能解析 workspace，doctor 能读回它，两份用户文档描述同一模型」。它跨 deployment + distribution 两个 capability，共 4 个 block（新增 `bsim start`、doctor 就绪、doctor 数据卡、`_dist` 手册），在单 change 的 2 capability / 4 条 A+M / 6 block 上限内。
- not_split_because: 手册与 doctor 是同一个契约的两个读数面；拆开会出现「命令有了但文档还在讲旧模型」或「文档承诺了 doctor 不检查的事」。
- landing_order: 单个 change，内部顺序为 `bsim start` + 解析 → doctor 两处读数 → README 叙事 → 手册模板重写与重生成；它排在 `workspace-entry` 之后落地，手册才能把 onboarding 一次写准

## 下一步

0. 顺序与门见 [landing-plan](../research/2026-11-01-workspace-as-product/landing-plan.md)：P5，三个卡里的最后一棒。
1. 回答 **DR-4** / **DR-3** / **DR-8**。
2. `workspace-creation` 落地后 `bsim setup --workspace` 即可用；但本 change 排在 **`workspace-entry` 之后**，`pnpm openspec:new workspace-launch --issue 2026-11-01-workspace-launch` 时手册要一次写到终态。
3. 实现顺序：先写 `start` 的解析测试（解析链优先级），再 doctor，最后生成手册并逐条对照实际输出。
4. 归档时用 `--close` 关闭本卡；0.2.0 的 tag 与手册版本同源。

## 明确不做

- 不做第二 runtime、不 fork DSH shell、不改 `vendor/`。
- 不在 `start` 里自动创建 profile、自动选端口、自动建目录。
- 不手改 `_dist/安装手册.md`；只改生成器。
- 不承诺本轮未验证的平台（Windows 见 T-019）。

## 落地关联

- change: `workspace-launch` (archived 2026-11-01)
