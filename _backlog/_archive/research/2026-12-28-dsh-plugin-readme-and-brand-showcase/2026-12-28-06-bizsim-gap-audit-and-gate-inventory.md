---
topic: BizSim on DSH 根部 README 现状差距、门禁盘点与真实截图采证入口
intent: 记录 ai_dsh_bsimulation 实查的 6 项门面差距、10 道既有机械门禁/契约测试、相关 R-NNN 否决路线与 triggers 核对，以及仓库现成的无模型脱敏截图采证入口，确保后续改造不撞红灯、不虚构口径。
---

# BizSim on DSH 根部 README 现状差距与门禁盘点

> 本文所有事实均直接核自当前仓库源码与既有测试；改动根部 README、品牌图标或根布局前以此清单为准。

## 一、本仓现状盘点（6 个实查事实）

1. **英文单语且混入维护者流水账，篇幅被紧卡在 130 行**：
   - 根部 [README.md](../../../../README.md) 目前为纯英文（129 行，紧贴 [doc-contract.spec.ts](../../../../tests/contracts/doc-contract.spec.ts) 的 `<= 130` 行预算），没有中文对照版；
   - `## Working on this repo` 与 `## Status` 段落混入了 `BUG-715`、`2026-12-15` / `2026-12-16` rc.2 历史探针流水与 `page-evidence.json` 细节，对首次访问的外部用户信噪比偏低，缺乏清晰转化漏斗。
2. **现有两张配图严重过时，甚至包含已否决旧界面**：
   - [readme-first-screen.png](../../../../docs/assets/readme-first-screen.png)（2026-11-05）仍展示已退役的 `新建推演` / `BizSim Cockpit` 入口，而独立 `新建推演` 表单已在 [R-039](../../../../openspec/rejected/cockpit.md#r-039) 明确否决；
   - [readme-decision-brief.png](../../../../docs/assets/readme-decision-brief.png)（2026-11-03）仅是一张裁切的英文窄侧栏旧卡片；
   - 完全没有展示当前的 **Executive Intake Desk（商业推演幕僚接待台）**、预置只读示例 `packages/bizsim-pack/specimens/cafe-payback`、左栏 **Cases Master-Detail Hub**、**Live Expert Room** 实时角色卡，以及全宽 **Decision Desk / Decision Studio**（证据覆盖条、敏感度龙卷风、四席光谱矩阵、情景矩阵与本地只读 `WhatIfLab` / `CashflowLab`）。
3. **品牌视觉母题与包内文案发生分裂**：
   - 客户端 UI [brand.tsx](../../../../packages/bizsim-pack/src/client/contract/brand.tsx) 渲染的是 **`BizSimMark`（指南针 Compass 符号）**；
   - 侧栏与空白会话 Hero 标题分别为 `商业推演 · BizSim` / `BizSim` 与 `商业推演工作台` / `Business Simulation`（见 [dictionaries-zh-intake.ts](../../../../packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts)、[dictionaries-en-intake.ts](../../../../packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts)）；
   - 但插件包图标 [icon.svg](../../../../packages/bizsim-pack/icon.svg) 却是一张无关的深灰四格连线流程图（`#0f172a` / `#38bdf8` / `#fbbf24`）；
   - 包元数据 [locale/zh.json](../../../../packages/bizsim-pack/locale/zh.json) 与 [locale/en.json](../../../../packages/bizsim-pack/locale/en.json) 则写着 `BizSim 推演包` / `BizSim Pack`。
4. **核心护城河被内部文档掩盖**：
   - 面向决策者的真正差异化尚未翻译成 30 秒可读的 `Why BizSim` 表达：受治理流转（BP → Basis `B-*`/`SRC-*` → 确定性 `bsim calc` → 情景 → 独立角色隔离的 5 角色评审团 `lead` / `analyst` / `critic` / `panelist` / `validator`，保留分歧不取平均 → PEV-A / PEV-C → 人类 `H0/H1/H2` 检查点 → 终态 `FINAL.md`）、单一 `state.json` 写入方、只读 Decision Studio、零宿主机授权弹窗（[CHARTER.md](../../../../CHARTER.md) §17）以及零第三方运行时 npm 依赖（[R-003](../../../../openspec/rejected/platform.md#r-003)）。
5. **开源门面标配缺失**：
   - 仓根没有 `LICENSE`（目前仅包内有 [packages/bizsim-pack/LICENSE](../../../../packages/bizsim-pack/LICENSE)）；
   - 缺双语根部 README 成对文件；
   - 缺高信号徽章行（`DSH >=0.3.0-rc.4 <0.4.0-0`、`0.7.3`、指向 [release-canary.yml](../../../../.github/workflows/release-canary.yml) 的 CI 徽章、`MIT`）；
   - 缺明确的 *Unofficial community project / Overlay, not a fork* 声明。
6. **分发口径必须诚实且严守不可变标签铁律**：
   - `0.7.3` 已是打标发布版本，当前唯一真实可用安装路径为本地 tarball `dsh-bizsim-pack-0.7.3.tgz`（npm 发布与 `market-index.json` 尚在待发布态）；
   - 按 [R-012](../../../../openspec/rejected/platform.md#r-012)，已打标版本禁止用不同字节覆写重切 tarball；若后续决定同步修改包内 `icon.svg` 或 `locale/*.json`，其新 tarball 须随下一版本（`0.7.4`）切版时产出，不得覆盖 `0.7.3`。

## 二、既有机械门禁与契约测试清单（10 道红线）

改造根部 README、品牌图标、视觉资产或双语文件时，必须正面适配以下 10 项既有检查：

| # | 门禁 / 测试 carrier | 当前硬约束 | 改造时注意点 |
|---|---|---|---|
| 1 | `CHARTER.md` §16 + [checks/gates/root.ts](../../../../checks/gates/root.ts) + [docs/engineering/repo-hygiene.md](../../../../docs/engineering/repo-hygiene.md#root-layout-registry) | 仓根为冻结闭集；新增顶层文件/目录必须由人类授权并登记 `human:<YYYY-MM-DD>` | 若新增根 `LICENSE` 与双语 README 副本，须经拍板后登记；建议视觉资产复用已有 `docs/assets/` 而非新增顶层目录 |
| 2 | [checks/gates/hygiene.ts](../../../../checks/gates/hygiene.ts) | 单文件 `<= 1 MiB`；禁绝对家目录路径；`IMAGE_ALLOWED` **已包含** `docs/assets/`、`snapshots/visual/`、`_backlog/` 与 `packages/bizsim-pack/icon.svg` | 截图目标 `<= 300 KiB`/张，优先落入既有 `docs/assets/` |
| 3 | [tests/contracts/doc-contract.spec.ts](../../../../tests/contracts/doc-contract.spec.ts) | `README.md` 行数 `<= 130`；**禁止**在规范文档中写 `\d+ presets/skills/gates/verbs/tests/specs/scripts/requirements` 或 `\d+ lines` 类静态计数；要求 `^## Status$` 锚点、`Plugins page` 字样、`no workspace resolved` 排障行、非 `3080` 端口 | 需由人类确认放宽 `README.md` 行数预算（不动 `AGENTS.md`/`CHARTER.md`/`CONTEXT-MAP.md`/`docs/README.md`）；文案中用命令或角色名代替静态数量词 |
| 4 | [tests/contracts/readme-facts.spec.ts](../../../../tests/contracts/readme-facts.spec.ts) | 校验 `README.md` 含当前版本 `.tgz`、`engines.dsh`、tagged release 状态行、`dsh default: 3080`、`Start page`、`**BizSim** cockpit tab`、`Process`、`left sidebar has **Cases**`、`**Decision** (\`决策\`) view` | 若选英文主 `README.md` + `README.zh.md`，零迁移成本；若改为中文主 `README.md`，须同步更新该契约测试 |
| 5 | [tests/contracts/readme-manual-commands.spec.ts](../../../../tests/contracts/readme-manual-commands.spec.ts) | `README.md` 至少 5 条代码块命令且必须是 `_dist/安装手册.md` 子集；首个 `## Install` 块内按顺序出现 3 条主机命令；含 `export DSH_HOME=...`；**前 25 行**禁出现内部词（`distribution`/`bundle`/`preset`/`roster`/`patch`/`scaffold`/`host row`/`six axes`/`pack`）；保留 `^## Status$` 与 `_dist/安装手册.md` 链接 | 重写 HTML Hero 首屏时尤其注意：**前 25 行（去掉 fenced code 后）**绝不能出现上述 9 个英文词 |
| 6 | [tools/release/status.ts](../../../../tools/release/status.ts) | 读取并回写 `<!-- release-status:start -->` 与 `<!-- release-status:end -->` | 必须在 `README.md` 的 `## Status` 段落原样保留这对标记 |
| 7 | [checks/gates/release.ts](../../../../checks/gates/release.ts) | `installLiteralProblems` 检查根 README tarball 版本字面量；`packInstallBlockProblems` 检查包内 README 的 `## Install` 块；tag 处校验 cut-commit 滞后 | 根 README 必须显式给出 `dsh-bizsim-pack-0.7.3.tgz`，且不改动已打标产物 |
| 8 | [checks/gates/readme-limitations.ts](../../../../checks/gates/readme-limitations.ts) | 包内 [packages/bizsim-pack/README.md](../../../../packages/bizsim-pack/README.md) 必须保留规范标题 `## Known Limitations and Deferred Work` 及至少一条 bullet | 不要把包内 README 改成对外营销页 |
| 9 | [checks/terms.ts](../../../../checks/terms.ts) | 扫描 `LIVE_FILES` 拦截已退休术语（如 `product profile`、`data-plane` 等） | 新增双语 README 后应将其加入 `LIVE_FILES` |
| 10 | [checks/gates/docs-links.ts](../../../../checks/gates/docs-links.ts) + [release-canary.yml](../../../../.github/workflows/release-canary.yml) | 自动扫描所有根层 `.md` 的相对链接、标题锚点与反引号路径；CI 的 `DOCS_RE` 目前只列了 `README.md` | 新增双语 README、根 `LICENSE` 与 `docs/assets/` 变更时，可一并检查 `DOCS_RE` 路由覆盖 |

## 三、否决路线（`openspec/rejected/`）与挂起条件（`openspec/triggers.md`）核对

- **已核查并严守的 `R-NNN`**：
  - `R-001`：`vendor/dsh/` 绝对只读，绝不改动或打补丁。
  - `R-002` / `R-003`：保持单一发布单元 `packages/bizsim-pack` 与零第三方运行时 npm 依赖。
  - `R-012`：已打标 `0.7.3` tarball 不可变，不以相同版本号覆写重切；新包内修改随下次发版切版。
  - `R-039`：禁止在新截图中继续展示已退役的 `新建推演` 表单；必须展现统一的新会话 + 资料导入 / 接待台入口。
  - `R-040` / `R-042`：遵循客户端现有品牌槽位（`sidebar.brand.mark`、`sidebar.brand.name`、`conversation.hero.brand.mark`）与双语词典契约。
  - `R-047` / `R-049`：不开 `notes/` 平行台账；单目标不按文件拆成多个变更。
  - `R-058` / `R-059`：不引入退休词汇；开发文档严守隔离 `DSH_HOME` 与非 `3080` 端口。
- **`openspec/triggers.md` 核对**：经 `pnpm backlog:status` 检查当前活跃 triggers，均与本轮对外 README 与品牌统一无冲突或被触发。

## 四、仓库现成的脱敏截图采证入口

后续执行 S2 重拍界面图时，无需临时造假图或暴露私人项目数据，可直接复用仓库既有能力：

- **脱敏预置示例**：`packages/bizsim-pack/specimens/cafe-payback/`（社区咖啡店扩店回本示例，随包分发且已脱敏，适合展示完整 Decision Studio 与交互式回本试算）；
- **无模型截图/实页探针**：
  - [probes/e2e/cockpit-shot.ts](../../../../probes/e2e/cockpit-shot.ts)（支持按视图截取 `cases|brief|process|settings|decision`）；
  - [probes/e2e/dsh-page.ts](../../../../probes/e2e/dsh-page.ts)（隔离 profile 实页验证，无模型依赖）；
  - [probes/e2e/dom-replay.ts](../../../../probes/e2e/dom-replay.ts)（无 DSH 浏览器 DOM 几何/主题复现）。
