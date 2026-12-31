<div align="center">

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.svg">
    <img alt="商业推演 · BizSim" src="docs/assets/hero-light.svg" width="100%">
  </picture>

  <p><strong>把一份商业计划书（BP）变成受治理的假设核验、确定性测算、独立专家评审与可溯源决策简报。</strong></p>

  <p>
    <a href="#install-in-five-minutes"><img src="https://img.shields.io/badge/DSH-%3E%3D0.3.0--rc.4%20%3C0.4.0--0-0f766e?style=flat-square" alt="DSH Compatibility"></a>
    <a href="#status"><img src="https://img.shields.io/badge/release-0.7.5-0284c7?style=flat-square" alt="Release 0.7.5"></a>
    <a href="https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/workflows/release-canary.yml"><img src="https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/workflows/release-canary.yml/badge.svg" alt="CI Status"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-16a34a?style=flat-square" alt="MIT License"></a>
  </p>

  <p>
    <b>中文</b> | <a href="README.en.md">English</a>
    &nbsp;·&nbsp;
    <a href="#preview">界面预览</a> ·
    <a href="#why-bizsim">为什么是它</a> ·
    <a href="#how-it-works">推演流程</a> ·
    <a href="#install-in-five-minutes">五分钟安装</a> ·
    <a href="#status">当前状态</a> ·
    <a href="#working-on-this-repo">参与开发</a>
  </p>

</div>

> **非官方社区项目**：**商业推演 · BizSim** 是基于 DeepSeek Harness 的独立扩展层（**Overlay, not a fork**），未经过 DeepSeek 官方审查、背书或支持。它运行在你的 DSH 内，所有案件产物落在你自己的项目目录中，最终商业拍板始终属于你。

---

## <a id="preview"></a>界面预览

以下截图均来自真实 Web 界面与随插件内置的脱敏只读示例（`packages/bizsim-pack/specimens/cafe-payback/`，社区咖啡店扩店回本分析）：

<p align="center">
  <img src="docs/assets/readme-decision-brief.png" alt="全宽决策台：结论、证据覆盖条、敏感性交互试算" width="100%">
</p>

- **① 顶部核验与进度轨**：逐项区分「确定性算账 / 证据覆盖 / 盲评与验证 / 拍板回执」，不再靠口头感觉判断结论是否站得住。
- **② 结论与可靠性条**：明确给出「有条件进入」的边界条件、重开阈值、负责人、时点与可用/有条件/缺失证据比例。
- **③ 最可能改变判断的变量与本地只读试算**：定位关键假设（如日均杯数 `B-02`），并提供本地只读的敏感性交互试算（不改动案件文件）。

| 商业推演幕僚接待台（统一新会话入口） | 案件中心（Master-Detail 预览） | 右侧座舱过程与分歧视图 |
|---|---|---|
| ![商业推演幕僚接待台](docs/assets/readme-first-screen.png) | ![案件中心](docs/assets/readme-cases-hub.png) | ![右侧座舱过程视图](docs/assets/readme-process-cockpit.png) |
| 支持导入资料文件夹、仅凭想法起步或一键体验预置咖啡店示例。 | 按项目工作区归档案件，选中即在右栏只读预览结论与版本适配提示。 | 逐阶段呈现立项至关闭状态，完整保留 CFO/CMO/Ops 独立立场与分歧。 |

## <a id="why-bizsim"></a>为什么是 BizSim？

普通聊天回答往往顺着商业计划书的乐观叙事往下写，把猜测、心算与事实混为一谈。**BizSim** 把商业评估改造成一条可复核、可追溯、由人拍板的受治理流程：

| 维度 | 普通云端 AI 对话 | 自由多智能体脚本 | **商业推演 · BizSim** |
|---|---|---|---|
| **假设与数字核验** | 口头总结，模型心算易漂移 | 角色间互相引用未核验数字 | **`Basis` 登记（`B-*`/`SRC-*`）+ 确定性 `bsim calc` 复算** |
| **反方质疑与分歧** | 单一上下文迎合提问者 | 易收敛为折中平均意见 | **独立角色工具面 + 专家评审保留分歧、不取平均** |
| **决策权归属** | 容易越权直接下「结论」 | 缺乏强制人工检查点 | **`H0 / H1 / H2` 检查点显式交回人类拍板** |
| **数据与隐私归属** | 散落在云端会话记录 | 依赖外置服务或数据库 | **纯本地 `<project>/runs/case-<slug>/`，卸载不删数据** |
| **状态一致性** | 无权威状态，易前后矛盾 | 多方并发写文件难审计 | **`bsim` 是 `state.json` 唯一写入方，座舱严格只读** |
| **运行依赖与打扰** | 绑定外部 SaaS | 常需额外依赖或反复弹权限 | **零第三方运行时 npm 依赖，默认路径零宿主机审批弹窗** |

## <a id="how-it-works"></a>受治理推演如何运转

```mermaid
flowchart LR
  BP["BP / 商业想法"] --> H0["H0 定题与边界"]
  H0 --> Basis["Basis 推演依据<br/>B-* / SRC-*"]
  Basis --> Calc["确定性测算与情景<br/>bsim calc"]
  Calc --> Panel["独立专家评审与红队<br/>保留分歧不取平均"]
  Panel --> PEV["独立 PEV 验证<br/>validator"]
  PEV --> H12["人类 H1 / H2 拍板"]
  H12 --> Final["决策简报<br/>deliverables/FINAL.md"]
```

| 角色 | 职责 | 隔离边界（不能做什么） |
|---|---|---|
| `lead` | 接待定题、调度各阶段、汇总与 `present` 交付 | 不替代人类决策，不做自我验证 |
| `analyst` | 按市场 / 财务 / 运营单维度拆解与取证 | 无外网直搜权限，不写终态简报 |
| `critic` | 红队攻击失效模式、审查证据质量与止损条件 | 不直接向用户提问，不委托子角色 |
| `panelist` | 按独立视角给出结构化裁决与反对理由 | 不看其他席位结论，不向用户提问 |
| `validator` | 独立执行 PEV-A / PEV-C 复核 | 不修改上游业务产物，不替代拍板 |

## <a id="capabilities"></a>核心体验亮点

- **开箱可试的幕僚接待台**：既支持拖入 Word / PDF / PPT / MD / TXT 或导入整个资料文件夹，也能仅凭一个商业想法经三步问答整理成案，还可以零成本点开内置咖啡店示例。
- **确定性算账与结构门禁**：核心单店模型与敏感性通过 `bsim calc` 确定性复算，任何缺口、未验证假设或被篡改状态都会 fail-closed 显式暴露。
- **只读决策台与本地试算沙箱**：右栏 `BizSim` 座舱聚焦简报 / 过程 / 推演设置；全宽决策台呈现证据覆盖条、关键变动因子、专家立场光谱以及仅在内存生效的试算滑块。
- **项目数据完全归你**：仅在你的项目目录下创建 `runs/case-<slug>/`；不改写你的业务文档，不引入独立运行时或后台数据库。

## <a id="install-in-five-minutes"></a>五分钟安装与上手

> **在源码仓库内操作？** 请先执行 `source tools/dev/env.sh` 切换至隔离开发环境；下方命令面向终端接收方，详见 [dev-environment](docs/engineering/dev-environment.md)。

**前置条件**：DSH `>=0.3.0-rc.4 <0.4.0-0`、Node `^24.22.3 || >=26.13.1`、pnpm。模型凭据仅在实际执行推演时需要（在 DSH 设置或环境变量中配置），安装阶段无需凭据。

**术语速查**：**BP** 即你的商业计划书；**H0 / H1 / H2** 分别为定题、路径与采纳三个关键人类拍板点；**受治理推演** 指分阶段推进并留存可复核证据的评估流程。

为 BizSim 创建独立的 DSH profile（仅首次需要；若已存在 `bizsim` profile 请跳过第 1 步，`--from-default-profile` 会重建并覆盖该 profile 的配置补丁）：

```sh
dsh --profile bizsim --from-default-profile web --dump-config   # 1) 首次创建，已有则跳过
dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-0.7.5.tgz   # 2) 安装本地 tarball
dsh --profile bizsim --port 3132   # 3) 启动（务必显式指定 --port；dsh 默认端口 3080）
```

> **安装后防坑提醒**：
> - 请将 `/path/to/dsh-bizsim-pack-0.7.5.tgz` 替换为收到的发布包路径（或源码执行 `pnpm export-dist` 后位于 `_dist/` 的产物）；也可在首次装包前通过 Web 界面左侧 **Plugins** 页添加同一路径。
> - 安装完成后**必须重启该 profile**，并在浏览器执行一次硬刷新（`Cmd/Ctrl + Shift + R`）。
> - 本包目前**尚未发布至 npm**，`dsh-bizsim-pack-0.7.5.tgz` 本地 tarball 是当前唯一真实可用的安装路径；`0.7.5` 对应 DSH `0.3.0-rc.4`，已打标版本禁止用不同字节覆写重切。
> - 在源码仓内可运行 `pnpm handoff` 核对 commit、tarball、SHA-256 与宿主版本范围四元组。

`dsh plugin add` 若提示 peer dependencies 警告可忽略（由 DSH 内置提供）。新建 `DSH_HOME` 会在首次缺失凭据引用时从 `~/.dsh`（或 `$BSIM_CREDENTIALS_HOME`）单向继承至 `$DSH_HOME/.credentials.yaml`（权限 `0600`）；设 `BSIM_INHERIT_CREDENTIALS=0` 可关闭继承。

**安装成功标志**：开始页与右侧边栏出现 **BizSim** 座舱标签页（含 `简报` / `过程` / `推演设置` 分段），左侧栏出现 **案件** 入口，会话内提供 **决策** 视图，新会话默认使用 BizSim 主理人，启动日志无 `did not activate`。（默认会隐藏侧栏 **Plugins** 项；如需恢复，在 `<profile>/cordis.patch.yml` 中将 `ui-plugin-manager` 的 `disabled` 设为 `false`。）

验证命令（仅列出已注册行，不代表运行时激活；仍以实际启动为准）：

```sh
dsh --profile bizsim --dump-config
```

## 首次推演与产物落点

1. 在你的**项目工作区**（不要选它的 `runs/` 子目录）新建会话。
2. 拖入 / 粘贴 BP 与决策问题，选择快速评审、压力测试或决策评审。
3. 确认 **H0**（问题与目标），等待生成 `Basis` 推演依据与情景测算。
4. 核对专家评审团与验证结论，依次完成 **H1**（路径）与 **H2**（采纳 / 修订 / 拒绝）。
5. 阅读 `deliverables/FINAL.md`，确认后执行 `present` 并 `publish`。

也可以通过 CLI 在项目中直接初始化案件（`bsim` 不在 `PATH` 中，请先导出 `DSH_HOME`）：

```sh
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review --question "East-China DC: build now or phase it?"
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" list --workspace ~/projects/acme
```

产物全部落在你自己的项目目录下：

```text
<project>/runs/case-<slug>/
  state.json             机器状态（仅由 bsim 写入）
  RUN_RECORD.md          一次性写入的案件身份记录
  input/                 BP 原文与导入溯源
  basis/                 B-* 依据条目与 SRC-* 来源账本
  scenarios/             驱动树与情景模型
  panel/                 评审标尺、独立裁决与分歧
  deliverables/FINAL.md  最终决策简报
```

卸载插件（`dsh plugin remove`）或移除部署记录（`bsim uninstall`）均**不会删除**你的任何案件数据。如需了解扩展行业模板、公式、门禁或推演方法，见 [customization-architecture](docs/engineering/customization-architecture.md)。

## 常见问题

下文 `bsim` 指上述安装包内的 `node .../scripts/bsim/cli.mjs` 入口（不在全局 `PATH`）。

| 现象 | 解决办法 |
|---|---|
| `bsim: command not found` | 数据 CLI 不在全局 `PATH`，请使用上方完整 `node .../scripts/bsim/cli.mjs` 路径。 |
| 页面看不到 BizSim 主理人 | 在项目工作区内新建会话；检查 `dsh --profile bizsim --dump-config` 是否含 `preset-lead`，重启 profile 并硬刷新（仅 Web 表面可用）。 |
| 首页默认不是我的项目 | 默认指向 DSH 工作区；打开左侧 **案件** 页点击选择项目文件夹即可切换。 |
| `no workspace resolved` | 通过接受该参数的入口显式传入：`bsim start --workspace <dir>`、`BSIM_WORKSPACE=<dir>` 或 `bsim setup --workspace <dir>`。`bsim status` 仅在案件目录内运行，不接受参数。 |
| `workspace ... is inside the DSH home` | 请选择位于 `$DSH_HOME` 之外的项目目录。 |

完整排障表、升级、卸载、安全边界与限制说明见随发布包同行的 [中文安装手册](_dist/安装手册.md)。

## <a id="status"></a>当前状态

<!-- release-status:start -->
`0.7.5` is the tagged release; `0.7.4` was the previous release.
<!-- release-status:end -->

- **分发方式**：当前通过本地 tarball（`dsh-bizsim-pack-0.7.5.tgz`）或应用内 **Plugins** 页安装；npm 与 `market-index.json` 尚待发布。仅支持 Web 表面（不支持 Electron Desktop 专属 profile）。
- **验证口径**：发布级校验依托 `pnpm handoff` 与隔离实页证据 `page-evidence.json`（绑定当前钉死宿主 `0.3.0-rc.4`）；真实模型对话轮次属于受控观察而非无条件保证，完整真人端到端 L4 走查仍为发布前待办。详见 [evaluation](docs/engineering/evaluation.md) 与 [release](docs/distribution/release.md)。
- **明确不做与已知边界**：不做确定性预测、不自动拍板、不包含 Monte Carlo、不提供审计 / 法律 / 税务意见；不提供独立桌面壳、第二启动器、第二安装器或第二更新器。

<a id="working-on-this-repo"></a>

<details>
<summary><b>参与开发与仓库文档地图（维护者 / 贡献者展开）</b></summary>

仓内规则与命令权威入口为 [AGENTS.md](AGENTS.md)、[dev-loop](docs/engineering/dev-loop.md) 与 [docs/README.md](docs/README.md)。

- **首次克隆准备**：`pnpm bootstrap` 会初始化钉死子模块、先装 `vendor/dsh` 再装根工作区、构建并跑完 `verify:fast`（`--check` 可预览）；若中途停下，关键顺序是先运行 `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`（BUG-715），再执行 `pnpm install`。
- **隔离开发 home**：开发期务必 `source tools/dev/env.sh`（使用 `runtime/harness-home` 与非 `3080` 端口），详见 [dev-environment](docs/engineering/dev-environment.md) 与 [local-only-material](docs/engineering/repo-hygiene.md#local-only-material)。

| 入口 | 用途 |
|---|---|
| [AGENTS.md](AGENTS.md) · [CHARTER.md](CHARTER.md) | 仓内规则路由与不可违背不变量索引 |
| [docs/README.md](docs/README.md) | 架构、分发、工程与参考文档总索引 |
| [packages/bizsim-pack/README.md](packages/bizsim-pack/README.md) | 随分发包自闭发布的装包契约与限制清单 |
| [_dist/安装手册.md](_dist/安装手册.md) | 带 SHA-256 与基线溯源的接收方安装手册 |
| [docs/distribution/contract.md](docs/distribution/contract.md) | 六轴交付契约 |

</details>

---

**致谢与协议**：构建于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 之上 · 基于 [MIT License](LICENSE) 开源发布。
