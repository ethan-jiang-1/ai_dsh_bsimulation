---
topic: DSH 插件对外根部 README 五类风格总览与跨仓共性规范
intent: 提供五种主流 README 风格的横向速查对比表，以及不挑风格的 DSH 生态 7 条共性底线（安装路径、双语、徽章、预览图与市场索引、Monorepo 双 README 分工），方便 BizSim 快速比选和未来其他仓库 5 分钟直接复用。
---

# DSH 插件对外根部 README 五类风格总览与跨仓共性规范

## 一、如何使用本风格库

本目录沉淀了 **5 份同构的独立风格样板**（A–E）以及 **1 份本仓现状与门禁审计**。五份样板统一按「风格画像 → 真实标杆拆解 → 视觉与结构配方 → 可直接仿写的 Markdown 骨架 → 适用/不适用 → 维护成本与避坑」六节撰写，便于并排比选，也便于今后其他 DSH 仓库直接借走复用。

建议阅读顺序：
1. 先扫下方「五类风格横向对比表」，锁定 1–2 个气质最贴合的候选；
2. 点开对应 `2026-12-28-style-*.md` 看真实标杆与完整骨架；
3. 结合 [2026-12-28-06-bizsim-gap-audit-and-gate-inventory.md](2026-12-28-06-bizsim-gap-audit-and-gate-inventory.md) 核对 BizSim 自身品牌识别、过时截图、发布口径与既有机械门禁；
4. 无论单选还是主辅混搭，落地前逐条核对「三、不挑风格的 DSH 生态 7 条共性底线」。

## 二、五类风格横向对比表

| 风格代号与定位 | 独立样板 | 代表真实项目 | 第一屏抓手 | 视觉投入 | 最适合的仓库画像 | 最大踩坑点 |
|---|---|---|---|---|---|---|
| **风格 A**：开源桌面产品 / DSH 发行版门面型 | [style-a](2026-12-28-style-a-distribution-product-landing.md) | `amplifthq/oh-my-dsh`、`CherryHQ/cherry-studio`、`lobehub/lobe-chat` | 居中 Logo / 宽幅 `hero.svg` + 一句话定位 + 全景 UI 图 | 高（Hero + 多场景截图，明暗适配） | 完整桌面工作台、多角色 Bundle 发行版、深度重塑原生 UI | 截图过多过重不压缩、把产品官网腔写成空洞营销词 |
| **风格 B**：DSH 工作台 / 能力增强插件直给型 | [style-b](2026-12-28-style-b-workbench-plugin-direct.md) | `omdsh-dev/DSH-better-sidebar`、`Anionex/dsh-vision-toolkit`、`songoao25/dsh-bottom-info-bar`、`dsh-market` | 兼容版本门槛 + 一行 `dsh plugin add` + 前后对照/分栏截图 | 中（1–3 张局部/分栏实拍图） | 单点或工作台级增强插件、面向已有 DSH 用户的工具扩展 | 缺乏「为什么需要它」的上下文，陌生访客难建立心智 |
| **风格 C**：概念隐喻 + `Why` 叙事转化漏斗型 | [style-c](2026-12-28-style-c-concept-metaphor-funnel.md) | `kenz1117/dsh-engram` | 记忆点隐喻头图 + `Quick Start` → `Why this one` 对比表 + 流转图 | 中高（概念头图 + 流转图 + 标注 UI 图） | 引入新心智模型（受治理推演、角色隔离、可验证计算）且需说服专业读者 | 隐喻过度生造导致晦涩，或对比表贬低竞品却缺诚实局限 |
| **风格 D**：轻消费 / 伴生应用痛点故事型 | [style-d](2026-12-28-style-d-consumer-companion-story.md) | `shaobeichen/dsh-pocket`、`Clarklevis1995/dsh-mobile`（*Whaleness*）、`saya-ch/dsh-mobile` | 独立品牌名 + 口语化 Slogan + 痛点开场 + 多端实拍并排图 | 高（定制品牌 Hero + 多设备故事图） | 面向终端用户/非重度极客的伴生客户端、高频生活化痛点 | 只讲情绪故事不交代安全模型、计算边界与校验和 |
| **风格 E**：极简硬核工程 / 方法论极客型 | [style-e](2026-12-28-style-e-minimalist-engineering-harness.md) | `deepseek-ai/deepseek-harness`、`code-yeongyu/oh-my-opencode`、`obra/superpowers`、`anomalyco/opencode` | 一句话锋利主张 + 两行命令 + 架构/编排流图或目录树 | 低（纯排版/ASCII/Mermaid，无凑数截图） | CLI、协议、技能库、底层 harness 或纯开发者方法论仓库 | 拿给强 UI 桌面工作台套用，导致访客完全看不到软件长相 |

## 三、不挑风格的 DSH 生态 7 条共性底线

以下规律来自本仓只读宿主文档（[vendor/dsh/README.md](../../../../vendor/dsh/README.md)、[publish.zh.md](../../../../vendor/dsh/docs/user/develop/basic/publish.zh.md)、[adding-a-plugin-preview.zh.md](../../../../vendor/dsh/docs/cookbook/adding-a-plugin-preview.zh.md)、[plugin-market.zh.md](../../../../vendor/dsh/docs/user/guide/plugin-market.zh.md)）及生态高频实践，任何风格都建议守住：

1. **非官方社区声明与不 fork 立场**：独立插件/发行版应在首屏显式说明 *"Unofficial community project... Overlay, not a fork"*，避免被误认为官方 DeepSeek 产品，也第一时间立住与上游的清晰边界。
2. **兼容性前置（`engines.dsh` / Node / pnpm）**：在安装命令之前或紧贴处标注支持的 DSH 版本范围（本仓当前 `>=0.3.0-rc.4 <0.4.0-0`）与 Node/pnpm 要求，防止用户照抄命令后才在启动时报错。
3. **终端用户安装 vs 源码贡献者开发彻底分流**：
   - 前半区只讲「怎么装进我的 DSH」（npm 包 / 本地或 Release tarball / 应用内 Plugins 页 + 安装后验证、重启 profile 与 `Cmd/Ctrl + Shift + R` 硬刷新提醒）；
   - 后半区（或 `<details>` 折叠）才放 `git clone`、submodule、`pnpm install`、测试与构建命令；
   - **特别注意 `github:` 直装门槛**（据 [publish.zh.md](../../../../vendor/dsh/docs/user/develop/basic/publish.zh.md)）：git 安装拉取的是源码而非构建产物，需要自包含 `prepare` 脚本及 pnpm `allowBuilds` 授权；若不想增加安装摩擦，应分发预构建 tarball 或 npm 包。
4. **品牌与视觉标识单一真源**：
   - 产品展示名、npm 包名与仓库 slug 允许职责解耦，但包图标 `packages/bizsim-pack/icon.svg`、客户端 `BizSimMark`、README Hero 与 Social Preview 应同源同母题，杜绝两套图形打架；
   - 若计划对接 DSH 插件市场索引（据 [plugin-market.zh.md](../../../../vendor/dsh/docs/user/guide/plugin-market.zh.md)）：`icon` 支持相对路径文件或不超过 **32 KiB** 的内联 `data:` URL；
   - 若计划提供 DSH 官方插件详情页配图（据 [adding-a-plugin-preview.zh.md](../../../../vendor/dsh/docs/cookbook/adding-a-plugin-preview.zh.md)）：固定 `640×300`（32:15）的 `preview.svg` + `preview.zh.svg`（放在插件包 `docs/` 下），自包含无 `<text>`/脚本/样式表/外链（文字转路径），中英双图合计 ≤ 1 MiB，同一张图兼容明暗主题。
5. **徽章克制纪律**：只留 4–5 枚高信号徽章（DSH 兼容版本、版本/Release、CI 状态、License、双语入口），不堆凑数徽章墙。
6. **双语与开源发现标配**：
   - **双语策略三选一**：
     - 英文主 `README.md` + 中文 `README.zh.md`：对齐 DSH 上游与本仓现有根部 README 契约测试，最利于国际访客与自动索引；
     - 中文主 `README.md` + 英文 `README.en.md`：更贴合中文默认受众，首屏中文亲和力最强（需同步迁移现有英文断言测试）；
     - 单页上下双语（`English | 中文` 锚点）：零跨文件同步漏改风险，仅适合篇幅很短的轻量插件。
   - **仓根 `LICENSE`**（让 GitHub 右侧栏自动亮 License 标）、GitHub Topics 加 **`dsh-plugin`**（据 [vendor/dsh/README.md](../../../../vendor/dsh/README.md)），并保持 `package.json` 的 `description`、`icon`、`homepage`、`repository` 与 `engines.dsh` 准确。
7. **Monorepo / Bundle 仓库的双 README（或三方文档）分工**：
   - **仓根 `README.md`（及双语副本）**：面向陌生访客、潜在用户与生态目录，负责「看懂价值 → 建立信任 → 快速上手 → 找文档」；
   - **分发包内 [packages/bizsim-pack/README.md](../../../../packages/bizsim-pack/README.md)**：随 tarball / npm 分发的自闭装包契约（守住 `## Known Limitations and Deferred Work` 等既有门禁）；
   - **生成手册 `_dist/安装手册.md`**：由 `pnpm export-dist` 衍生的带 SHA-256 与基线溯源的接收方安装手册。

## 四、跨仓 5 分钟选型决策树

未来任何新 DSH 仓库开写根部 README 前，按以下 5 问定位：

1. **主要交付是一套完整桌面体验 / 多角色工作台发行版吗？** → 以 **风格 A** 打底。
2. **主要是给已有 DSH 用户加一个好用的局部功能吗？** → 以 **风格 B** 打底。
3. **是否引入了用户此前没见过的新心智模型（如受治理推演、物理/角色隔离、确定性复算、独立评审团）且需要说服理性读者？** → 选 **风格 C**，或在风格 A/B 里嫁接 **`Why` 对比表 + 流转图 + `Known Limitations`**。
4. **核心卖点是高频日常痛点或伴生客户端，目标用户包含大量非开发者？** → 选 **风格 D**（独立品牌名 + 痛点开篇 + 4 步上手）。
5. **纯 CLI / 底层框架 / 协议 / 技能方法论，几乎没有值得展示的 GUI？** → 选 **风格 E**，绝不硬凑花哨 UI 图。

> 注：本仓（`dsh-bizsim-pack` / BizSim on DSH）的 6 项现状事实、10 道既有机械门禁与推荐定案详见 [2026-12-28-06-bizsim-gap-audit-and-gate-inventory.md](2026-12-28-06-bizsim-gap-audit-and-gate-inventory.md) 及消费者卡 [2026-12-28-public-readme-and-brand-showcase.md](../../issues/2026-12-28-public-readme-and-brand-showcase.md)。
