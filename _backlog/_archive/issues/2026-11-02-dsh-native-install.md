# Issue: DSH 原生安装面 — 让外部体验与社区插件一致

> 立卡: 2026-11-02 | 状态: 已结 | 类型: Feature

> 参照：同一宿主上的已发布社区插件（npm + market index + 三行安装命令）。
> 本卡只改**外部**的安装/发现/配置面；`bsim` 仍只做 run 数据与部署记录。

## 问题与期望结果

上一轮把制品做成了可发布、把 profile 归属修对了，但外部体验仍比社区惯例重：

1. 安装文档以"本地 tarball 的绝对路径"为主，社区惯例是 `dsh plugin --profile <p> add <name>@<version>`；
2. 证据里没有 market index，也没有 Discover 的启用步骤——社区插件靠一个仓库根的 `market-index.json` 被发现；
3. manifest 缺 `main`（社区插件都声明）；17 条按包 DSH peer 与社区惯例不同（本轮不收敛，见下）；
4. 手册让 `bsim setup` 看起来是必做步骤，而 DSH 的惯例是装完直接 `dsh --profile` 打开，首次使用在页面里完成。

期望：一个没读源码的人，能用**三行 DSH 命令**装起、打开、开始；能在 Discover 里搜到并安装；`bsim` 只在做 run 操作时出现。

## 当前情况

- `packages/bizsim-pack/package.json`：publish-clean，但 17 条 peer、无 `main`。
- `checks/release/market-index.mjs`：能生成 format-1 索引并通过宿主校验，但缺 `icon`/`metadata.category`/`metadata.labels`/`source.registry`，也没有落到仓库根的入口。
- `_dist/安装手册.md` 与 pack README 的安装节仍以 tarball 路径 + `bsim setup` 开场。
- `bsim setup` 实际是**可选**的：不跑它，页面会问项目目录；但文档没说清楚。

## 方案与取舍

- **market index 只在发布后落库**：索引列出的版本必须真实存在于 registry，否则 Discover 会给出一个装不上的卡片。生成器与 gate 先就位；发布那一步生成并提交索引。
- **peer 暂不收敛**：把 17 条按包 peer 换成一条 `@deepseek-ai/dsh` 会让工作区 lockfile 整体重解析（实测 1 万行 churn），而 `engines.dsh` 已是准入权威，peer 只是声明。降到一条的收益是安装噪音，代价是一次大范围锁文件变更，因此**留给单独的卡**，本轮只补 `main`。
- **`bsim setup` 降级为可选**：文档主路径是 DSH 三行命令；workspace 可以首次在页面里选，setup 用于"一次性记录 + 专用 profile 默认值"。
- 不做：产品内设置面板（另开卡）、真实 npm 发布（人的一步）。

## 验收标准

1. README 与生成手册的安装节是：建 profile → `dsh plugin add` → `dsh --profile` 启动；tarball 作为其中一种 spec 出现，不是主叙事。
2. Discover 步骤（启用实验性插件市场 → 添加索引源 → 搜索安装）在 README/手册里可照做。
3. `pnpm market:index` 在仓库根生成 `market-index.json`；生成物通过宿主 `parseMarketIndex`；若文件存在，其 name/version/engines 必须与 manifest 一致（gate 守住）。
4. manifest 有 `main`；pack gate 断言它（peer 形态另卡处理）。
5. `pnpm verify`、`pnpm test` 全绿。

## Change map

- change_count: 1
- changes: pack-dsh-native-install
- why_this_many: 安装面、发现面、manifest 形态是同一个对外契约，一起改才不出现"能装但搜不到"或"搜得到但 peer 一堆警告"的半套。
- not_split_because: 三项共享同一条判据——外部只出现 DSH 的套路；拆开会让文档先于制品说谎。
- landing_order: pack-dsh-native-install

## 落地关联

- change: `pack-dsh-native-install` (archived 2026-11-02)
