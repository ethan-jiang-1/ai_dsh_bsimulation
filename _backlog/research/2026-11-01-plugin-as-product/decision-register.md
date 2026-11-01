---
topic: Human decisions for the plugin-as-product correction
intent: Put every choice that changes observable behavior or the product's public story in one place, with options, a recommendation, and the consequence, so the program can graduate without re-deciding during implementation.
---

# 待拍板项

- date: 2026-11-01
- 非权威：本页只准备选项；决定落 `docs/decisions.md`（D89+）或 change 的 `design.md`
- 每项格式：**问题 / 选项 / 推荐 / 影响 / 谁定**

## 0. 最小拍板包（已授权）

2026-11-01，human: bowhead 授权按本页决定执行，并明确“做对最重要，不需要兼容考虑”：

1. **DR-1** 会话身份：`header.cwd` = workspace、run = 有效工作目录；
2. **DR-2** Cases 首页：项目 workspace 分组；
3. **DR-3** 首启：先选项目 → 建 run → 在项目上建 session + 绑定；
4. **DR-4** 安装面：当前只做 tarball/自托管，明说 Plugins 页/Desktop 未发布；
5. **DR-7 / DR-9** 版本/旧根：本轮 0.3.0，直接移除旧根/旧旗标，`adopt` 只作一次性迁移工具。

其余 DR-5/6/8/10/11/12/13 按上表决定；DR-11 的实现仍以 P0 证据为准，但方向已定。

> **2026-11-01 授权（human: bowhead，delegated review）**：本页全部 DR 按下列选择生效；
> 用户明确“做对最重要，不需要兼容考虑”。因此 DR-7 选 C（本轮直接移除旧根/旧旗标，0.3.0），
> DR-4 选 B（当前只做 tarball/自托管，不声称 Plugins 页可用），DR-9 选 B（0.3.0），
> DR-10 选 B（保留 rc.2 测试基线，手册写支持范围差异）。其余按推荐 A。

## 1. 登记表

| ID | 问题 | 决定 | 阻塞的卡 | 状态 |
|---|---|---|---|---|
| DR-1 | 新 session 的身份 | A：`header.cwd` = 用户 workspace；`workingDirectory` = run；enter 绑定 | change 1 | approved |
| DR-2 | Cases 首页 | A：项目 workspace 分组，行内列 run；旧 run-as-workspace 标 legacy | change 1 | approved |
| DR-3 | 首启流程 | A：选/确认项目 → 建 run → 在项目上建 session → 绑定 run；取消零写入 | change 1 | approved |
| DR-4 | 安装面 | **B**：只做 tarball/自托管；明说 Plugins 页/Desktop 未发布；不假装跨面 | change 3 | approved |
| DR-5 | 包内 `workspace/` 改名 | A：改 `scaffold/`；`assetsDigest` 变化用 `accept-pack` 说明 | change 3 | approved |
| DR-6 | run set 簿记位置 | A：留在 `<workspace>/runs/`，数据卡声明 derived/admin | change 3 | approved |
| DR-7 | 旧根/旧旗标 | **C**：本轮移除 `BSIM_CASES`/`--data`/`casesRoot` 回退；`adopt` 只作一次性迁移工具 | change 2/3 | approved |
| DR-8 | 文档 sweep 的 change 形态 | A：作为 change 3 的任务组 | change 3 | approved |
| DR-9 | 版本号 | **B**：0.3.0（含旧根移除） | 发布 | approved |
| DR-10 | DSH 基线 | **B**：留 rc.2；手册写支持范围与测试基线差异 | change 3 | approved |
| DR-11 | trace 如何认绑定 | A：读 `working-directory/change` + `bsim session` 写 `state.session_id` | change 2 | approved |
| DR-12 | 用户项目写入政策 | A：产品只写 `runs/`；agent 默认只读项目其它文件，只有用户明确要求才写 | change 1/3 | approved |
| DR-13 | `--from-default-profile` 在 README | A：从 Quick start 删除，只留“全新/救援”警告 | change 3 | approved |

## 2. 逐项

### DR-1 · 会话身份

| 选项 | 形态 | 代价 |
|---|---|---|
| **A（推荐）** | `sessions.create({ workspaceId: <项目> })` → `header.cwd` = workspace；`POST /bizsim/session/enter { run }` → 有效目录 = run | 页面/客户端要改；trace/link 要改；旧 cwd=run session 保留 legacy |
| B | 维持今天：`workspaces.create({ path: casePath })`，session 开在 run | 产品能力仍只覆盖 run，和 README 承诺相反；不改代码但必须改 README/产品承诺 |
| C | session 只给 `cwd: workspace`，不登记 DSH workspace；Cases 首页用产品自有记录 | 失去 DSH 侧栏分组；Cases 首页要自己维护项目列表 |

推荐 A：这是 D89 已经写下的模型，也是“插件能力施加到用户 workspace”的唯一实现方式。B 是上一轮的现状，已经是 P0。C 是 DSH 限制下的降级，不是首选。

### DR-2 · Cases 首页

| 选项 | 形态 |
|---|---|
| **A（推荐）** | 一行一个项目 workspace；展开列 `runs/` 里的 run；`header.cwd` = 项目 |
| B | 一行一个 run（旧模型）；项目只是路径前缀 |
| C | 平铺所有 run，不分组 |

推荐 A：用户先认项目，再认一次评审；一个项目多份评审是产品承诺。B 会让“打开 run”继续把 session 开在 run 上；C 在多项目时不可读。

### DR-3 · 首启流程

| 选项 | 形态 | 代价 |
|---|---|---|
| **A（推荐）** | token 门 → 产品首屏（D88）→ 选/确认项目 → 新建表单 → 建 run → 在项目上建 session → enter 绑定 → openSession | 需要项目 workspace id 传到新建流程；取消/失败要零写入 |
| B | 先建一个“空 session”在项目上，再让用户建 run | 会留下无 run 的 session；cases 首页/投影要处理空态 |
| C | 自动建默认项目目录 | 违反 FAQ 16“不代建”；用户选错盘会得到空项目 |

推荐 A：不在没有 run 时先建 session；把“项目选择”作为新建流程的第一步，但保留 D88 的三行陈述。B 只在“用户先聊天、后建 run”的产品形态下才合理；当前不是。

### DR-4 · 安装面

| 选项 | 形态 | 代价 |
|---|---|---|
| **A（推荐）** | 发布 pack 到 registry（npm 或私有 registry），GUI 默认 Plugins 页；CLI `--profile` 仅 web 自动化；`bsim setup` 自托管 | 需要 npm 发布/版本/凭据/registry 决策；Desktop 仍需确认 |
| B | 只发 tarball；手册明确“当前只能 CLI/自托管，Plugins 页/Desktop 不可用” | 最诚实、最快；但“插件即产品”的跨面安装故事弱一档 |
| C | 只写 CLI，不解释 Plugins 页 | 与 FAQ 默认冲突；用户以为只能在终端装 |

推荐 A（如果发布成本可接受）；否则 B，并把“未发布 registry”写成显式限制，不假装 Plugins 页可用。**无论选哪个，都不能在 README/手册里同时暗示两条都可用。**

### DR-5 · 包内 `workspace/` 改名

| 选项 | 影响 |
|---|---|
| **A（推荐）** | 改 `scaffold/`：`package.json files`、`ASSETS_SURFACE`、`checks/gates/workspace.mjs`、`initRun`、测试、文档同步；`assetsDigest` 变化，在途 run 需 `accept-pack` |
| B | 保留名字，只在文档解释“这是 pack 资产，不是用户 workspace” |

推荐 A：`packages/bizsim-pack/scaffold/` 和用户 workspace 同名，是这一轮术语混乱的物理根源；改名一次，后面少解释十次。

### DR-6 · run set 簿记位置

| 选项 | 位置 | 代价 |
|---|---|---|
| **A（推荐）** | `<workspace>/runs/.bizsim.json`、`INDEX.md`、`.archive/`、`.gitignore` | 用户可见、可移植；数据卡把它标为 run-set derived/admin，不是插件内容 |
| B | `$DSH_HOME/bizsim/workspaces/<hash>/...` | 插件状态回家；但用户看不见索引/归档，换 home/迁移会丢；`setup.json` 之外又多一个产品目录 |

推荐 A：这些是**推演集**的簿记，跟着 run set 走最自然；只要数据卡不把它们叫“插件内容”，就不违反“插件内容在插件内部”。B 会让用户丢索引/归档，且要新写迁移。

### DR-7 · 旧根/旧旗标

| 选项 | 0.2.x | 0.3.0 |
|---|---|---|
| **A（推荐）** | `BSIM_CASES`/`--data`/旧 casesRoot 只读 + 弃用提示；新写入只走 workspace | 移除旧旗标/默认根；`adopt` 保留 |
| B | 本轮直接 0.3.0 移除 | 迁移窗口短；30 条 legacy 测试要重写；用户升级可能断 |

推荐 A：D89/T-022 已经承诺 0.2.x 兼容；这一轮先把新模型修对，不把“旧根退役”绑在同一刀上。

### DR-8 · 文档 sweep 的 change 形态

| 选项 | 形态 |
|---|---|
| **A（推荐）** | 作为 change 3 的任务组（T3.2-T3.6），不另开 contract change |
| B | 拆一个 `plugin-product-vocabulary` `skip_specs` change，专做 docs/改名/gate |

推荐 A：默认 3 个 change；如果 review 认为 change 3 太大，再拆 B（`skip_specs` 有明确理由）。不要在 issue 阶段就预拆成 4 个。

### DR-9 · 版本号

| 选项 | 版本 | 场景 |
|---|---|---|
| **A（推荐）** | 0.2.1 | 行为修正，不删旧根；手册/引擎范围同步 |
| B | 0.3.0 | 同时移除旧根/旧旗标；升级说明要写 `adopt` |
| C | 0.2.0 重打 | 已发布版本不可重打；不推荐 |

推荐 A；如果 DR-7 选 B，则 DR-9 只能是 B。

### DR-10 · DSH 基线

| 选项 | 形态 |
|---|---|
| **A（推荐）** | re-pin `vendor/dsh` 到 rc.3（FAQ 基线），更新 `engines.dsh`/peer/手册；跑 vendor 机制测试 + 组合探针 |
| B | 留 rc.2；手册写“支持范围 >=rc.2 <0.3.0；测试基线 rc.2；FAQ 参考 rc.3” |

推荐 A（如果 re-pin 成本可控）；否则 B，但必须把“测试基线”和“支持范围”分开写，不能只改一行版本号。

### DR-11 · trace 如何认绑定

| 选项 | 机制 | 风险 |
|---|---|---|
| **A（推荐）** | 读 session log 的 `working-directory/change`（或 `workingDirectory.get` 的等价证据）；`bsim session <run> --id <session>` 写 `state.session_id` | 依赖日志事件存在；旧日志无事件 → legacy 分支 |
| B | 产品自写 `runs/<run>/.binding.json`（session→run） | 第二权威，会和日志/工作目录漂移；不推荐 |
| C | 只接受 legacy cwd=run | 新模型 run 永远 link 不上，等于放弃修正 |

推荐 A；P0 探针要证明新模型 session 能 link + `check --gate trace` PASS。若事件读不到，退 C 只作为 legacy，不把新模型说成可用。

### DR-12 · 用户项目写入政策

| 选项 | 政策 |
|---|---|
| **A（推荐）** | 产品自身只写 `<workspace>/runs/`；agent 默认只读项目其它文件，只有用户明确要求才写；preset/run 手册写死 |
| B | agent 可自由写整个 workspace（sandbox 允许） | 用户项目可能被顺手改；和“只创建 runs/”的承诺冲突 |

推荐 A：sandbox 的写根是 workspace 是**能力**，不是**授权**；产品自己的写入范围仍只 `runs/`，agent 对用户文件的写要显式请求。这条要进 preset、run 手册和数据卡。

### DR-13 · `--from-default-profile` 在 README

| 选项 | 形态 |
|---|---|
| **A（推荐）** | 从 Quick start 删除；只在“全新 profile/救援”节出现，加 destructive 警告 |
| B | 保留在 Quick start，加警告 | 用户仍可能第一条命令重置 profile |

推荐 A：Quick start 用 `bsim setup`（只在 profile 不存在时创建）；`--from-default-profile` 是救援工具，不是安装步骤。

## 3. 决定之后

- 每项决定 → 一条 `docs/decisions.md` 行（D90+），或写进对应 change 的 `design.md`（不影响契约的技术选择）。
- `workspace-session-identity` / `workspace-path-provenance` / `plugin-product-surface` 的 proposal 要引用本页的 DR 编号；未定的 DR 不得写成 normative requirement。
- 任一推荐值改选，先改本页和 issue 的 `## Change map`，再开 change；不要在实现中临时改契约。

## See also

- 模型：[plugin-product-model](plugin-product-model.md)
- 证据：[gap-audit](gap-audit.md)
- 计划：[landing-plan](landing-plan.md)
- 程序卡：[2026-11-01-plugin-as-product](../../_archive/issues/2026-11-01-plugin-as-product.md)
