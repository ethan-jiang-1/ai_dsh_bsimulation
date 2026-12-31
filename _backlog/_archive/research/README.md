# research — 已归档的研究题

研究题不再服务活跃卡、缺陷或已授权工作时，整目录从 [`_backlog/research/`](../../research/README.md)
迁入此处；slug、题名页与正文原样保留。本页是**题名索引**：一题一行；问题、历史消费者与材料明细
住在各题的题名页（`<slug>/README.md`）。

归档是**冻结证据**，不是实施授权；引用归档材料不使研究「复活」。

## 怎么读

1. 先在下面找到与当前卡相关的题名；
2. 打开题名页，读问题、历史消费者与材料清单；
3. 再按材料表进入具体正文。需要引用时链**具体材料**，不链本页。

## 迁移规则

`git mv _backlog/research/<slug>/ _backlog/_archive/research/<slug>/`，slug 不变；题名页补
`> 归档：YYYY-MM-DD`，本表加一行。正文不重写，只修搬迁所需的相对链接。

2026-10-30 之前按材料类型归档的旧形态（shelf 根平铺、`evidence/`、`reviews/`、`programs/`）已整批
改为题名目录：单材料题的目录名与材料名同 stem——stem 就是这轮研究的档案标识，改名会丢引用。
唯一例外是 `bizsim-harness-gap/`，它本来就没有日期前缀，保留原名。

## 新归档（19）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2027-01-01-ci-red-since-dec27/](2027-01-01-ci-red-since-dec27/README.md) · 0.7.4/0.7.5 的 tag CI 为什么仍红：annotated-tag 警告、whole-client reconnect 失败、dsh-page 探针失败各是什么？ | 0.7.4/0.7.5 的 tag CI 为什么仍红：annotated-tag 警告、whole-client reconnect 失败、dsh-page 探针失败各是什么？ | — | — | 2027-01-01 |
| [2027-01-01-release-flow-evidence-in-the-loop/](2027-01-01-release-flow-evidence-in-the-loop/README.md) · 证据为什么这么贵：为什么 0.7.4 的发布要跑 5 轮全量预检、还被 CI 判为不可复现？发布证据应该由谁、在什么时候、以什么成本产生？ | 为什么 0.7.4 的发布要跑 5 轮全量预检、还被 CI 判为不可复现？发布证据应该由谁、在什么时候、以什么成本产生？ | — | — | 2027-01-01 |
| [2026-12-31-post-ui-adjustment-e2e-audit/](2026-12-31-post-ui-adjustment-e2e-audit/README.md) · 近期界面调整之后，从真实 E2E 入口逐页走查，哪些界面、衔接与底层支持存在系统性缺口，应如何归并并决定下一步？ | 近期界面调整之后，从真实 E2E 入口逐页走查，哪些界面、衔接与底层支持存在系统性缺口，应如何归并并决定下一步？ | — | — | 2026-12-31 |
| [2026-12-31-bp-hero-naming-and-home-ux/](2026-12-31-bp-hero-naming-and-home-ux/README.md) · 如何通过视觉化高保真原型对比「商业计划推演」vs「商业计划推演工作台」vs「商业推演工作台」、窄侧栏单行宽度约束、BP 三卡首屏与草稿态防误解提示，供决策者直观拍板？ | 如何通过视觉化高保真原型对比「商业计划推演」vs「商业计划推演工作台」vs「商业推演工作台」、窄侧栏单行宽度约束、BP 三卡首屏与草稿态防误解提示，供决策者直观拍板？ | 1 份纪要 + `ux/` 视觉评审原型 | [2026-12-31-bp-hero-naming-and-home-copy](../issues/2026-12-31-bp-hero-naming-and-home-copy.md) | 2026-12-31 |
| [2026-12-31-entry-first-screen-delight/](2026-12-31-entry-first-screen-delight/README.md) · 面向带着真实商业决策、时间紧迫且警惕 AI 编造的决策者，如何在严守 vendor/dsh 只读与既有护栏前提下，消除轻视感、术语障、草稿遮蔽与首屏三问悬空，打造零压力、高尊重、一秒上手的 BizSim 入口体验？ | 面向带着真实商业决策、时间紧迫且警惕 AI 编造的决策者，如何在严守 vendor/dsh 只读与既有护栏前提下，消除轻视感、术语障、草稿遮蔽与首屏三问悬空，打造零压力、高尊重、一秒上手的 BizSim 入口体验？ | 2 份报告（含红蓝对抗终审）+ `ux/` 原型工作台 | [2026-12-31-entry-first-screen-polish](../issues/2026-12-31-entry-first-screen-polish.md) | 2026-12-31 |
| [2026-12-30-plugin-first-run-and-guide-ux/](2026-12-30-plugin-first-run-and-guide-ux/README.md) · 用户刚装/启动 BizSim 后为什么还会被迫选工作区、看不到模型，以及「推演原理与示例」页为什么让人不知所措；默认应怎样继承 DSH 的设置，这一页应以哪条唯一主线把用户送到第一次可用推演？ | 用户刚装/启动 BizSim 后为什么还会被迫选工作区、看不到模型，以及「推演原理与示例」页为什么让人不知所措；默认应怎样继承 DSH 的设置，这一页应以哪条唯一主线把用户送到第一次可用推演？ | — | — | 2026-12-30 |
| [2026-12-30-universal-bp-what-if-architecture/](2026-12-30-universal-bp-what-if-architecture/README.md) · 如何将 BizSim 回调至辅助探索型 Business Plan、以透明因果赢得说服力的通用推演助手，用单一极强的统一 What-If 因果引擎（整合单期/多期递推、敏感性、反向求解与不确定性区间）替代多套垂类日常算账器，并清晰界定蓝图模板、UX 呈现与既有资产转轨？ | 如何将 BizSim 回调至辅助探索型 Business Plan、以透明因果赢得说服力的通用推演助手，用单一极强的统一 What-If 因果引擎（整合单期/多期递推、敏感性、反向求解与不确定性区间）替代多套垂类日常算账器，并清晰界定蓝图模板、UX 呈现与既有资产转轨？ | `north-star-and-recalibration.md` · `unified-what-if-engine-design.md` · `persuasion-ux-and-migration-options.md` · `core-thesis-validation-and-anti-drift-lock.md` · `2026-12-30-prototype-verification.md` · `ux/` | [01](../issues/2026-12-30-01-bp-lock-engine-and-skills.md) → [02](../issues/2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md) → [03](../issues/2026-12-30-03-retire-legacy-engines-and-guide-extension.md) | 2026-12-30 |
| [2026-12-29-simulation-engine-architecture/](2026-12-29-simulation-engine-architecture/README.md) · 推演引擎可扩展架构、DSH 原生能力与中小老板沙盘表达 | 如何在严守 vendor/dsh 只读、bsim 单写与零依赖等既有护栏下，构建「显性 ID + SKILL-frontmatter 自说明 + 动态选择 + 易扩展定制」的 5 引擎商业推演架构（现有 2 个 + 强烈建议 3 个），并突破性地以亲民交互沙盘呈现给国内中小老板？ | 6 份 + ux/ UX v10 5页原型 | [01 内核](../issues/2026-12-29-01-engine-spine-and-five-engines-core.md) → [02 发现问数](../issues/2026-12-29-02-lead-discovery-and-pocket-elicitation.md) → [03 投影体验台](../issues/2026-12-29-03-ux-v10-projection-and-showcase.md) → [04 五沙盘回执](../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md) | 2026-12-30 |
| [2026-12-29-full-ui-ux-surface-scan/](2026-12-29-full-ui-ux-surface-scan/README.md) · 如何系统性走遍 BizSim 全部界面与状态以无死角暴露低级错误与体验短板？当前实测发现哪些问题、根因是什么、分别能否及如何修复？ | 如何系统性走遍 BizSim 全部界面与状态以无死角暴露低级错误与体验短板？当前实测发现哪些问题、根因是什么、分别能否及如何修复？ | 2 份 | 用户委托（2026-12-29，重启插件后全界面体检与扫描方案） | 2026-12-29 |
| [2026-12-29-what-and-eval-round4-bug-engine-remediation/](2026-12-29-what-and-eval-round4-bug-engine-remediation/README.md) · 关停 1,195 个历史 Bug 的四重结构生成器 | 在前三轮之后，1,195 个历史 Bug 暴露出的硬功夫、流程、下笔改码思路与智能体质量思路的深层结构性生成器是什么？如何中肯取舍既有二轮评估交接建议，并制定可证伪、不重复前三轮的根本改观蓝图？ | [活文档](2026-12-29-what-and-eval-round4-bug-engine-remediation/what-and-eval-round4-bug-engine-remediation.md)、[证据](2026-12-29-what-and-eval-round4-bug-engine-remediation/2026-12-29-bug-engine-forensics.md) | 用户委托（2026-12-29，第四轮剥洋葱与根本改观规划） | 2026-12-29 |
| [2026-12-28-what-and-eval-round3-unanswered-ask/](2026-12-28-what-and-eval-round3-unanswered-ask/README.md) · A1 修好了量尺，但评估里没有「人」 | 两轮采纳之后，第二轮 Phase A1 修好了 oracle 量尺；W2 剩余 11/21 失败里 8 个 `wallMs>180s`、7 个停在未回答的 `ask_user_question`——第三层根因是否是 eval 没有 operator（只认隐藏 id `horizon_target` 的 H0 答案）把「守规矩地问人」判成 trial-timeout，以及把 pending ask 作为 stage slice 合法终态是否就是最小修复？ | — | 用户委托（2026-12-28，第三轮剥洋葱） | 2026-12-29 |
| [2026-12-28-what-and-eval-round2-root-remediation/](2026-12-28-what-and-eval-round2-root-remediation/README.md) · 第一轮采纳（Wave 1–4）归档后，为何真模型 organic eval 仍仅 6/21（28.6%、4/7 切片 0/3）、1,195 个历史 Bug 背后的五大结构性虫窝未断血、B 桶流程机器仍自产 35.4% 近期 Bug 且 141K 测试仅净减 0.5%？如何对照 06-what-and-eval-not-how 与 Matt Pocock 体系做根本性改观而非继续补丁叠层？ | 第一轮采纳（Wave 1–4）归档后，为何真模型 organic eval 仍仅 6/21（28.6%、4/7 切片 0/3）、1,195 个历史 Bug 背后的五大结构性虫窝未断血、B 桶流程机器仍自产 35.4% 近期 Bug 且 141K 测试仅净减 0.5%？如何对照 06-what-and-eval-not-how 与 Matt Pocock 体系做根本性改观而非继续补丁叠层？ | 3 | 用户委托（2026-12-28） | 2026-12-28 |
| [2026-12-28-what-and-eval-not-how-paradigm-shift/](2026-12-28-what-and-eval-not-how-paradigm-shift/README.md) · 对照 06-what-and-eval-not-how（及 Matt Pocock 技能体系），面对历史 1,195 个 Bug 与 2026-12-27 真模型 organic eval 9.5% 通过率的现状，本仓在硬功夫、流程、改码思路与智能体质量观上卡在哪里，如何根本改观而非再做一轮流程加法？ | 对照 06-what-and-eval-not-how（及 Matt Pocock 技能体系），面对历史 1,195 个 Bug 与 2026-12-27 真模型 organic eval 9.5% 通过率的现状，本仓在硬功夫、流程、改码思路与智能体质量观上卡在哪里，如何根本改观而非再做一轮流程加法？ | [活文档](2026-12-28-what-and-eval-not-how-paradigm-shift/what-and-eval-not-how-paradigm-shift.md)、[法医台账与映射](2026-12-28-what-and-eval-not-how-paradigm-shift/2026-12-28-repo-diagnosis-and-06-mapping.md)、[Eval 尸检](2026-12-28-what-and-eval-not-how-paradigm-shift/2026-12-28-live-eval-transcript-autopsy.md) | 用户委托（2026-12-28） | 2026-12-28 |
| [2026-12-28-output-schema-compat-and-legacy-audit/](2026-12-28-output-schema-compat-and-legacy-audit/README.md) · 为什么存量历史案件打开即报错？当前产物 Schema 与版本兼容存在哪些深层断裂与漂移？今后如何建立防回归的产出 Schema 与兼容升级策略？ | 为什么存量历史案件打开即报错？当前产物 Schema 与版本兼容存在哪些深层断裂与漂移？今后如何建立防回归的产出 Schema 与兼容升级策略？ | — | 用户委托（待定性后立项） | 2026-12-28 |
| [2026-12-28-dsh-plugin-readme-and-brand-showcase/](2026-12-28-dsh-plugin-readme-and-brand-showcase/README.md) · 优秀的 DSH 插件与开源 AI 桌面/Agent 项目在根部 README 上有哪些典型风格流派？结合 BizSim on DSH 自身的产品定位、指南针品牌识别与既有机械门禁，应如何选型并重塑对外发布级开源门面？ | 优秀的 DSH 插件与开源 AI 桌面/Agent 项目在根部 README 上有哪些典型风格流派？结合 BizSim on DSH 自身的产品定位、指南针品牌识别与既有机械门禁，应如何选型并重塑对外发布级开源门面？ | 7 份（总览 + A–E 五类风格样板 + BizSim 现状与门禁审计） | [2026-12-28-public-readme-and-brand-showcase.md](../issues/2026-12-28-public-readme-and-brand-showcase.md) | 2026-12-28 |
| [2026-12-27-ai-era-comment-prose-and-agent-control/](2026-12-27-ai-era-comment-prose-and-agent-control/README.md) · 对照 pstack 08_why-no-comments、AI 时代低质量注释研究与主流 Agent 控制流派（含 DSH），本仓传统代码、智能体提示词/配置与流程文档三层现状如何，应汲取什么、警惕什么？ | 对照 pstack 08_why-no-comments、AI 时代低质量注释研究与主流 Agent 控制流派（含 DSH），本仓传统代码、智能体提示词/配置与流程文档三层现状如何，应汲取什么、警惕什么？ | 3 份 | [2026-12-27-agent-surface-truth-and-leak-guard](../issues/2026-12-27-agent-surface-truth-and-leak-guard.md) · [2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync](../issues/2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync.md) | 2026-12-27 |
| [2026-12-26-case-format-version-and-example-upgrade/](2026-12-26-case-format-version-and-example-upgrade/README.md) · 如何治理存量运行例子与随包样本的版本脱节，并制定今后输出格式、版本演进与防漂移计划？ | 如何治理存量运行例子与随包样本的版本脱节，并制定今后输出格式、版本演进与防漂移计划？ | [现状与议题](2026-12-26-case-format-version-and-example-upgrade/case-format-version-and-example-upgrade.md) | — | 2026-12-27 |
| [2026-12-26-shape-issue-consolidation-audit/](2026-12-26-shape-issue-consolidation-audit/README.md) · 7 张推敲中 issue 如何压成尽量少、且不违背 capability / review 边界的 issue 结构？哪些「死代码/死分支」说法经复查不成立、哪些改动会破坏 v7..v14 兼容？ | 7 张推敲中 issue 如何压成尽量少、且不违背 capability / review 边界的 issue 结构？哪些「死代码/死分支」说法经复查不成立、哪些改动会破坏 v7..v14 兼容？ | 5 份 | 用户委托（2026-12-26） | 2026-12-27 |
| [2026-12-26-deep-modules-and-layout-borrowing/](2026-12-26-deep-modules-and-layout-borrowing/README.md) · 对照 02-deep-modules-and-layout（深模块词表与深化 × 目录/导入机械边界 × 文档导航与规则落位 × 热点只读巡检 × Design It Twice），本仓哪些已落地、哪些触碰禁区、哪些经实验成立的缺口值得立卡，应如何借？ | 对照 02-deep-modules-and-layout（深模块词表与深化 × 目录/导入机械边界 × 文档导航与规则落位 × 热点只读巡检 × Design It Twice），本仓哪些已落地、哪些触碰禁区、哪些经实验成立的缺口值得立卡，应如何借？ | 4 份 | 用户委托（2026-12-26） | 2026-12-27 |

## 蓝图与审计（0）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|

## 运行协议与证据（2）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-11-25-dsh-sandbox-escalation/](2026-11-25-dsh-sandbox-escalation/README.md) · 一次“纯读命令要 danger-full-access”的完整解剖 | 为什么一个纯读命令会被要求 danger-full-access，以及怎样把工作搬回可控工作区以避免这类审批 | 3 份 | 本机 BizSim H0 operator run（dev 开关落于 [63-dev-environment](../../../docs/guides/63-dev-environment.md)） | 2026-11-26 |
| [2026-10-23-t016-publish-evidence/](2026-10-23-t016-publish-evidence/README.md) · T-016 — publish provenance from the run own Lead session | 正式发布能否由 run 自己的 Lead session 产生，并从 trace 取证？ | 1 份 | [T-016](../../triggers.md)、[brief-render 缺陷](../issues/2026-10-23-brief-render-field-contract.md) | 2026-10-25 |

## Cockpit 与管理者面（8）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-26-first-run-trust-and-brand-ux/](2026-12-26-first-run-trust-and-brand-ux/README.md) · 怎样让经营者一眼认出商业推演，并在提交材料前自行核对一笔账？ | 怎样让经营者一眼认出商业推演，并在提交材料前自行核对一笔账？ | 1 份 + `ux/`（IA-1 交互原型） | [2026-12-26-ux-v9-first-run-trust-and-brand](../issues/2026-12-26-ux-v9-first-run-trust-and-brand.md)（已结） | 2026-12-26 |
| [2026-12-10-evidence-doc-link-empty/](2026-12-10-evidence-doc-link-empty/README.md) · 证据文档链接的空面板 | 决策评审面板底部的 5 个链接点开为空：是内容被删还是状态假象？ | 1 份（复现矩阵 + 历史卡族 + 代码级机制） | [BUG-711](../bugs/BUG-711-evidence-doc-open-silent-failure.md)（已修） | 2026-12-10 |
| [2026-12-06-zero-confusion-decision-desk-ux-v8/](2026-12-06-zero-confusion-decision-desk-ux-v8/README.md) · UX v8 全旅程零困惑原生商业决策台 | 在 UX v7 完成零阻力首屏入口之后，BizSim 在推演全生命周期与全桌面如何实现 UX v8 零困惑原生商业决策台？ | 1 份 + `ux/`（`index.html`, `ux-v8.css`） | [ux-v8-zero-confusion-decision-desk](../issues/2026-12-06-ux-v8-zero-confusion-decision-desk.md)（已结） | 2026-12-06 |
| [2026-12-06-entry-ux-and-zero-workspace-friction/](2026-12-06-entry-ux-and-zero-workspace-friction/README.md) · 面向没有工作区/预设/权限概念商业用户的极致入口 UX（UX v7 方案 A）与去工作区摩擦 | 面向没有「工作区 / 预设 / 权限 / 斜杠指令」概念的普通商业用户，BizSim 当前入口体验存在哪些结构性摩擦，如何将首屏打磨至 UX v7 方案 A？ | 1 份 + `ux/`（`index.html`, `dsh-shell.css`） | [entry-ux-and-zero-workspace-friction](../issues/2026-12-06-entry-ux-and-zero-workspace-friction.md)（已结） | 2026-12-06 |
| [2026-12-03-guided-intake-ux/](2026-12-03-guided-intake-ux/README.md) · 面向管理者的商业推演幕僚接待台（Guided Intake UX）与多格式材料安全入库转换 | 如何在 DSH 空白会话与启动入口清晰传达 BizSim 的商业材料输入契约（Word/PDF/PPT/MD/TXT 与多文件资料文件夹），通过 100% DSH 原生槽位与安全入库转换引导管理者无痛启动？ | 1 份 + `ux/`（5 方案原型，Final Variant E） | [executive-concierge-guided-intake](../issues/2026-12-04-executive-concierge-guided-intake.md)（已结） | 2026-12-04 |
| [2026-11-28-bizsim-decision-workbench-ux/](2026-11-28-bizsim-decision-workbench-ux/README.md) · BizSim 决策工作台 UX/UI 深度调研与 DSH 原生能力实验 | 如何跳出侧栏只读工程表单，充分利用 DSH 103 槽位与高阶原生原语，把 BizSim 演进为可视化、可溯源、可试算、且在多代理推演期现场可见的商业决策工作台？ | 3 份 + 交互原型 | [bizsim-decision-studio-and-native-ux](../issues/2026-11-28-bizsim-decision-studio-and-native-ux.md)（已结） | 2026-12-02 |
| [2026-11-26-dsh-native-ux-ui/](2026-11-26-dsh-native-ux-ui/README.md) · DSH 原生能力深挖与 BizSim 体验/UI 跃升 | 如何不魔改 DSH、严格站在 DSH 原生扩展面上，把 BizSim 的体验与 UI 拉高到旗舰级商业决策工作台，并在 DSH 后续版本升级时自然继承宿主能力？ | 4 份 | [cockpit-native-ux-elevation](../issues/2026-11-26-cockpit-native-ux-elevation.md) | 2026-11-26 |
| [2026-10-23-keyboard-decision/](2026-10-23-keyboard-decision/README.md) · Keyboard-only Decision view — 2026-10-23 | 不碰鼠标，只靠 Tab / Enter 能不能走到 Decision 视图？ | 1 份 + 本地资产 | `2026-10-23-cockpit-v2-live`（cockpit-v2-live） | 2026-10-23 |

## 设计与演进（12）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-26-shape-data-and-evals-borrowing/](2026-12-26-shape-data-and-evals-borrowing/README.md) · pstack 05-shape-data-and-evals 全仓对标与借鉴规划 | 对照 05-shape-data-and-evals（左头 Data/Schema × 中间脚本底座与去 How 派活 × 右头行为契约与防胡说 Eval），在全仓源码核查后，本仓哪些已更强、哪些触碰禁区不借、哪些是高杠杆真缺口，以及应如何分波立卡落地？ | 3 份 | [BUG-1203](../bugs/BUG-1203-eval-compare-drops-manifest.md)–[BUG-1211](../bugs/BUG-1211-skill-and-scaffold-order-method-journal-drift.md)（均已修）；[Wave 1A](../../issues/2026-12-26-shape-w1a-http-dto-settings-and-brief-parser.md) · [1B](../../issues/2026-12-26-shape-w1b-constructive-types-dead-api-and-locks.md) · [2](../../issues/2026-12-26-shape-w2-organic-eval-explain-and-blind-ab.md) · [3A](../../issues/2026-12-26-shape-w3a-bsim-levers-cli-hints-and-surface-split.md) · [3B](../../issues/2026-12-26-shape-w3b-subagent-receipts-journal-and-h1-freeze.md) · [4](../../issues/2026-12-26-shape-w4-test-debt-mutants-and-review-binding.md)（`推敲中`） | 2026-12-26 |
| [2026-12-26-live-run-reliability-and-trust-ux/](2026-12-26-live-run-reliability-and-trust-ux/README.md) · 在现有静态门禁与 UX 底座上，如何让真实推演全程不犯错、不绕圈，并在界面上直观呈现验真依据以赢得经营者信服？ | 在现有静态门禁与 UX 底座上，如何让真实推演全程不犯错、不绕圈，并在界面上直观呈现验真依据以赢得经营者信服？ | 1 份 | [01](../issues/2026-12-26-01-ingest-coverage-and-readability-receipt.md) · [02](../issues/2026-12-26-02-numeric-truth-spine-v13.md) · [03](../issues/2026-12-26-03-human-receipts-and-review-audit-v14.md) · [04](../issues/2026-12-26-04-runtime-resilience-posture-and-rerun-diff.md) · [05](../issues/2026-12-26-05-dual-sandbox-routing-and-studio-upgrade.md) · [06](../issues/2026-12-26-06-cockpit-trust-proof-and-clean-export.md) · [07](../issues/2026-12-26-07-reconnect-resilience-and-trajectory-eval.md)（均已结） | 2026-12-26 |
| [2026-12-18-dsh-0-3-0-rc4-upgrade-research/](2026-12-18-dsh-0-3-0-rc4-upgrade-research/README.md) · DSH 0.3.0-rc.4 升级安全调研：vendor/dsh 0.3.0-rc.2 → rc.4 | 从 vendor/dsh dsh-v0.3.0-rc.2 升到 dsh-v0.3.0-rc.4，本仓要改什么、有哪些默认行为变化、按什么顺序做才安全？ | 1 份 | [2026-12-18-dsh-0-3-0-rc4-upgrade](../issues/2026-12-18-dsh-0-3-0-rc4-upgrade.md)（已结） | 2026-12-19 |
| [2026-12-14-single-agent-harness-borrowing/](2026-12-14-single-agent-harness-borrowing/README.md) · 结合 DSH 原生能力与历史 Bug 考古，借鉴 single-agent-engineering 强化双系统质量 | 围绕 `ai_dsh_bsimulation` 的「生产态研发 Harness」与「运行态 BizSim 插件 Harness」两套系统，如何以 `vendor/dsh` 原生能力为第一优先，结合四波漏网 Bug 考古与实盘实验回答为什么门禁全绿仍持续漏 Bug 并给出可落地行动清单？ | 4 份 | [Phase 1（已结）](../issues/2026-12-14-host-monotonic-role-guards-and-bash-parsegap.md) · [Phase 2（已结）](../issues/2026-12-14-eval-oracle-ecg-and-typed-tools-skill-sync.md) · [Phase 3（已结）](../issues/2026-12-14-dsh-native-reanchor-breaker-and-session-query.md) · [Phase 4（已结）](../issues/2026-12-14-mutant-blindspots-baseline-guard-and-gate-cap.md) | 2026-12-14 |
| [2026-12-13-extensible-bizsim-framework-and-agent-legibility/](2026-12-13-extensible-bizsim-framework-and-agent-legibility/README.md) · 面向后续演进的 BizSim 柔韧扩展框架与 Fresh Agent 显性化设计 | 如何将本仓隐性定制知识充分显性化，并基于 DSH 原生插件与编排原语，把治理内核与具体商业模拟方法解耦，以低摩擦支持 What-If 之外的多范式 BP 商业模拟与 Fresh Agent 后续定制？ | 2 份（架构方案 + 源码验真与 4 张 Issue 蓝图） | [Wave 1（已结）](../issues/2026-12-13-customization-legibility-and-formula-single-source.md) · [Wave 2（已结）](../issues/2026-12-13-simulation-method-registry-and-host-service.md) · [Wave 3（已结）](../issues/2026-12-13-multi-period-cashflow-simulation-method.md) · [Wave 4（已结）](../issues/2026-12-13-dsh-typed-tools-for-simulation-loop.md) | 2026-12-13 |
| [2026-12-11-dev-experimental-isolation-hardening/](2026-12-11-dev-experimental-isolation-hardening/README.md) · 开发态实验插件隔离与发布零依赖加固可借鉴性评估 | `ai_dsh_assitant` 的开发态实验插件隔离加固方案（动态实验包门禁、dev 实例账本防串用、排障手册对齐）对 BizSim 是否有必要借鉴？哪些应落、哪些不照搬？ | 1 份 | [2026-12-11-dev-experimental-isolation-and-zero-dep-guards](../issues/2026-12-11-dev-experimental-isolation-and-zero-dep-guards.md)（已结） | 2026-12-12 |
| [2026-12-07-typescript-alignment-with-vendor-dsh/](2026-12-07-typescript-alignment-with-vendor-dsh/README.md) · 编程语言选型与 TypeScript 对齐 vendor/dsh 调研 | 在 JS/TS/MJS 多形态并存的生态下，DSH 插件仓各层应如何定语言规矩以对齐 `vendor/dsh` 的 TypeScript 工程体系，如何彻底理顺 TS 与 JS/MJS 互调、DSH 插件系统与运行时的耦合，以及 BizSim 应如何低风险增量落地？ | 4 份 | [2026-12-07-ts-01-foundation-and-gates](../issues/2026-12-07-ts-01-foundation-and-gates.md) → [ts-02](../issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md) → [ts-03](../issues/2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md) → [ts-04](../issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md)（均已结） | 2026-12-09 |
| [2026-12-09-gate-network-effectiveness-and-economics/](2026-12-09-gate-network-effectiveness-and-economics/README.md) · 门禁与回归资产的效力边界：对标 DSH《质量门禁 / 限制 / 绕过》 | 把 DSH 的门禁网络与 1,732 处抑制标记当镜子：我们的 31 门 + 回归资产处在哪一档，哪些纪律该抄、哪些结构抄了会亏、绕过缺口在哪、时间账对不对？ | 2 份 | [BUG-709](../bugs/BUG-709-baseline-guard-never-compares-against-base.md)、[lint-rule-set-fingerprint](../issues/2026-12-09-lint-rule-set-fingerprint.md)、[suppression-family-floor](../issues/2026-12-09-suppression-family-floor.md)、[gate-admission-red-proof](../issues/2026-12-09-gate-admission-red-proof.md)（均已修/已结） | 2026-12-09 |
| [2026-12-07-agent-progressive-disclosure-and-modularity/](2026-12-07-agent-progressive-disclosure-and-modularity/README.md) · 双智能体渐进披露与模块化治理调研 | DSH 插件仓的长代码与长文档卡在哪个智能体/哪一层，如何合流 Matt skills、`vendor/dsh` 原生方法与本地门禁治理，并沉淀跨仓手册与 Skill？ | 4 份 | [2026-12-07-ts-02-client-tsx-and-domain-graph](../issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md)（P0 Client 项合流，已结） | 2026-12-09 |
| [2026-12-06-dsh-0-2-2-upgrade-assessment/](2026-12-06-dsh-0-2-2-upgrade-assessment/README.md) · DSH 0.2.2-rc.5 升级可行性与彻底迁移评估 | 是否应立刻升级全局 DSH 到 0.2.2，以及将 vendor/dsh 与 bizsim-pack 从 0.2.1-rc.5 升级到 0.2.2-rc.5 的风险、障碍与迁移路线是什么？ | 1 份 | [2026-12-06-dsh-0-2-2-migration](../issues/2026-12-06-dsh-0-2-2-migration.md)（已结） | 2026-12-07 |
| [2026-12-15-dsh-0-3-0-upgrade-adaptation/](2026-12-15-dsh-0-3-0-upgrade-adaptation/README.md) · DSH 0.3.0 升级适配：vendor/dsh 0.2.2-rc.5 → 0.3.0-rc.2 及本仓适配 | 从 vendor/dsh dsh-v0.2.2-rc.5 升到 dsh-v0.3.0-rc.2，本仓（pack 清单/presets/host/客户端/测试/门禁/工具链/工作区）有哪些破坏性适配点，哪些无需改动？ | 1 份 | [2026-12-15-dsh-0-3-0-upgrade-adaptation](../issues/2026-12-15-dsh-0-3-0-upgrade-adaptation.md)（已结） | 2026-12-16 |
| [2026-12-06-single-role-preset-surface/](2026-12-06-single-role-preset-surface/README.md) · 单角色零选择预设：默认直进 BizSim Lead 并隐藏预设下拉 | BizSim 只有唯一面向用户的入口角色（BizSim Lead），如何在不改 vendor/dsh 的前提下实现无需用户选择预设的「零选择（Zero-Choice）」体验？ | 1 份 | [single-role-zero-choice-preset](../issues/2026-12-06-single-role-zero-choice-preset.md)（已结） | 2026-12-06 |

## 流程纪律对照（6）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-23-batch-bug-fix-velocity/](2026-12-23-batch-bug-fix-velocity/README.md) · 批量修 Bug 效能复盘：为何 Round 6/7 批量修 bug 收尾耗时仍是实现耗时的 3-4 倍 | 为何 Round 6/7 批量修 bug 收尾耗时仍是实现耗时的 3-4 倍？如何根治反向补丁同步税、收据失效、伪批处理与工序错配，在不降门禁底线前提下实现 3x 提速？ | 4 份 | [2026-12-24-batch-bug-fix-closeout-contracts](../issues/2026-12-24-batch-bug-fix-closeout-contracts.md)（已结） | 2026-12-24 |
| [2026-12-22-closeout-tail-anatomy/](2026-12-22-closeout-tail-anatomy/README.md) · 收尾尾部解剖：同一类收尾问题修了至少 6 次，为什么“做完之后”还要 1.5–2 小时 | 同一类收尾问题在 11-25 到 12-22 之间修了至少 6 次，为什么“做完之后”仍然要再花 1.5–2 小时？ | 2 份 | [Wave 1](../issues/2026-12-22-closeout-isolation-and-lock-fix.md)、[Wave 2](../issues/2026-12-22-closeout-tier-unification-and-receipts.md)、[Wave 3](../issues/2026-12-22-closeout-orchestrator-and-review-flow.md)、[Wave 4](../issues/2026-12-22-closeout-metabolism-and-budget-guard.md)（均已结） | 2026-12-22 |
| [2026-12-21-round3-closeout-speed-retro/](2026-12-21-round3-closeout-speed-retro/README.md) · Round 3 收口为什么慢了 5.5 小时：时间账、根因与提速方案 | Round 3 的修复→证据→评审→归档花了 5h32m（46 bug）；时间花在哪里、如何压缩且不降质量？ | 1 份 | 用户委托（提速 playbook 已合流至 Round 3 工具与 Closeout Waves 1–4） | 2026-12-22 |
| [2026-12-13-archive-lifecycle-and-metabolism/](2026-12-13-archive-lifecycle-and-metabolism/README.md) · 归档生命周期与自动化代谢：OpenSpec 与 backlog 归档分池分治、冷账本与 Git L2 按需直达 | OpenSpec 与 backlog 归档必然无限增长：如何设计有逻辑、不丢审计底线、且今后可自动执行的归档代谢机制，使其长期不干扰日常开发、门禁与 AI 上下文？ | 3 份 | [openspec-archive-metabolism](../issues/2026-12-13-openspec-archive-metabolism.md)、[backlog-archive-metabolism](../issues/2026-12-13-backlog-archive-metabolism.md)、[frozen-archive-rescan-cost](../issues/2026-12-13-frozen-archive-rescan-cost.md)（均已结） | 2026-12-13 |
| [2026-12-04-adr-thickness-and-guardrails/](2026-12-04-adr-thickness-and-guardrails/README.md) · ADR 厚实化与负向约束护栏：收归 `openspec/rejected/` 四格单权威、退役 `decisions.md`、事前防错 | 如何在不破坏单次阅读上限、也不制造双源维护的前提下，让架构负向约束与淘汰路线具备可读厚度，承接历史 153 条决策与归档 `design.md`，并让 `_backlog` 与 `openspec` 事前暴露并约束禁区？ | 4 份 | [openspec-rejected-and-retire-decisions](../issues/2026-12-04-openspec-rejected-and-retire-decisions.md)（已结） | 2026-12-04 |
| [2026-11-30-openspec-specs-truth-and-governance/](2026-11-30-openspec-specs-truth-and-governance/README.md) · OpenSpec 规格真相、DSH 智能体双面同步与存量重基线 | 如何结合 DSH 插件双面架构与 OpenSpec 2.1.1 原生机制，先建防线管住今后增量（代码+提示词同步、去 bugfix 污染、防噪声），再对存量 327 条 openspec/specs 做受控重基线？ | 2 份 | [control-plane-and-catalog](../issues/2026-11-30-openspec-control-plane-and-catalog.md)、[anti-drift-and-conformance-gates](../issues/2026-11-30-openspec-anti-drift-and-conformance-gates.md)、[controlled-rebaseline](../issues/2026-11-30-openspec-specs-controlled-rebaseline.md)、[agent-surface-dual-track-sync](../issues/2026-11-30-agent-surface-spec-and-dual-track-sync.md)（均已结） | 2026-11-30 |

## 测试证据系统与完成标准（14）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-25-user-story-e2e-exploration/](2026-12-25-user-story-e2e-exploration/README.md) · User Story 驱动的 E2E 探索与快资产下沉 | 以 Story Charter 驱动真实 GUI 探索，在当前 BizSim 主干上能否抓到可复现缺陷，并把发现下沉到更快的确定性测试资产？ | 6 份 | [e2e-exploration-measurement](../issues/2026-12-25-e2e-exploration-measurement.md)（已结）；产出 BUG-1200（已修）、BUG-1201（已修） | 2026-12-25 |
| [2026-12-23-recurring-bug-prevention/](2026-12-23-recurring-bug-prevention/README.md) · 复发缺陷防漏：为什么沉淀总停在文字层 | 历次防漏沉淀（文档、测试资产、流程、门禁、工具）为何收效有限？pstack 的五层杠杆与反顾忌闸门中，哪些真正对症、哪些本仓已有、哪些不适用？ | 3 份 | 用户委托（2026-12-23）；产出 [defect-class-key-and-recurrence-breaker](../issues/2026-12-23-defect-class-key-and-recurrence-breaker.md)、[rule-enforcer-column-and-subtraction](../issues/2026-12-23-rule-enforcer-column-and-subtraction.md)、[probabilistic-track-evidence](../issues/2026-12-23-probabilistic-track-evidence.md) | 2026-12-23 |
| [2026-12-21-round3-prevention-retro/](2026-12-21-round3-prevention-retro/README.md) · Round 3 复盘：如何让提交时就高质量，而不是靠猎虫兜底 | 三轮猎虫（126 个 bug）之后：哪些架构收口、构造期不变量与验证底座能把同类缺陷提前到构造期就拦住，而不是每轮靠猎虫兜底？ | 1 份 | 用户委托（Round 3 收口后的预防研究）；产出 [shell-fence-fail-closed-and-parser-budget](../issues/2026-12-21-shell-fence-fail-closed-and-parser-budget.md)、[single-owner-structural-prevention](../issues/2026-12-21-single-owner-structural-prevention.md)、[submit-time-verification-hardening](../issues/2026-12-21-submit-time-verification-hardening.md)（均已结） | 2026-12-21 |
| [2026-12-20-round1-retro-early-prevention/](2026-12-20-round1-retro-early-prevention/README.md) · Round 1 47 bug 复盘：绿测试为何未提前红，下一次把预防写进哪里 | Round 1 的 47 个 P0/P1 缺陷借助哪些测试思路被发现；现有测试资产、门禁与流程中哪些缺口本可以提前拦住它们，接下来最值得先补哪几件事？ | 1 份 | 用户委托（2026-12-20 retrospective）；产出 [closeout-test-lane-proof](../issues/2026-12-20-closeout-test-lane-proof.md)、[owner-pair-parity-witness](../issues/2026-12-20-owner-pair-parity-witness.md)、[production-shaped-fixtures](../issues/2026-12-21-production-shaped-fixtures.md)、[state-sequence-invariants](../issues/2026-12-21-state-sequence-invariants.md)、[guard-decision-table-hostile-shape](../issues/2026-12-21-guard-decision-table-hostile-shape.md)、[round1-defect-family-metadata](../issues/2026-12-21-round1-defect-family-metadata.md)、[proof-friction-reverse-patch](../issues/2026-12-21-proof-friction-reverse-patch.md) | 2026-12-21 |
| [2026-12-14-escape-after-750-780/](2026-12-14-escape-after-750-780/README.md) · 为什么 750–780 波次的 31 个缺陷在全绿门禁下漏出，下一层测试资产的单位是什么 | 2026-12-14 的 31 张探索性 e2e 缺陷为什么在门禁与测试全绿时漏出；下一层测试资产的单位、优先级与可证伪指标是什么？ | 1 份 | 用户委托（2026-12-14）；产出 [BUG-781](../bugs/BUG-781-publish-success-audit-atomicity.md)–[BUG-787](../bugs/BUG-787-write-failure-absolute-path.md)（均已修） | 2026-12-14 |
| [2026-12-07-dsh-0-2-2-tooling-round2/](2026-12-07-dsh-0-2-2-tooling-round2/README.md) · DSH 0.2.2 测试、探针、日志与侦测手段第二轮查漏补缺 | 第一轮 DSH 0.2.2 侦测工具与探索式 QA 落地后，为何仍有 24 例 0.2.2 缺陷（BUG-618..BUG-641）逃逸，还有哪些 DSH `0.2.2-rc.5` 原生能力值得第二轮借鉴落地？ | 1 份 | [2026-12-07-dsh-0-2-2-tooling-round2-hardening](../issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md)（已结） | 2026-12-07 |
| [2026-12-07-dsh-0-2-2-tooling-and-observability/](2026-12-07-dsh-0-2-2-tooling-and-observability/README.md) · DSH v0.2.2-rc.5 测试、探针、检测、端到端与日志侦测能力盘点与借鉴评估 | 升级到 `vendor/dsh` `dsh-v0.2.2-rc.5` 后，DSH 侧有哪些测试、探针、静态检测、端到端与运行态侦测手段最值得零新依赖借鉴落地？ | 3 份 | [2026-12-07-dsh-0-2-2-detective-tooling-and-routes](../issues/2026-12-07-dsh-0-2-2-detective-tooling-and-routes.md)（已结） | 2026-12-07 |
| [2026-12-05-ui-ux-regression-prevention/](2026-12-05-ui-ux-regression-prevention/README.md) · UI/UX 变更后高频缺陷复发根因与长期防线体系 | 为什么在 `post-ux-escape-autopsy` 及其 3 张修复卡落地后，UI/UX 变动仍连续引发 Wave 3A/3B（`BUG-548..593`，45 张 P0/P1 UI/UX 缺陷）；如何从架构、真实 TS 契约、横向不变量矩阵与工具链闭环系统性防复发？ | 2 份 | [ui-real-seam-tooling-and-invariant-oracles](../issues/2026-12-05-ui-real-seam-tooling-and-invariant-oracles.md)、[client-viewmodel-and-session-mode-convergence](../issues/2026-12-05-client-viewmodel-and-session-mode-convergence.md)（均已结） | 2026-12-05 |
| [2026-12-05-post-ux-escape-autopsy/](2026-12-05-post-ux-escape-autopsy/README.md) · post-ux-escape-autopsy：UI/UX 大改与探索测试集中暴露 180+ 缺陷的结构盲区深度尸检与高复利止血蓝图 | 为什么在已有 23 道门禁、235 个测试套件、54/54 变异体与五轮预防研究之后，近期 UI/UX 变革与探索测试仍集中暴露 180+ 缺陷（含 13 个 P0）；根因在哪些结构盲区，今后测试与工程建设应如何调整以获得更高长期复利？ | 2 份 | [dsh-real-boundary](../issues/2026-12-05-dsh-real-boundary-and-ui-interaction-guards.md)、[new-file-coverage-cap](../issues/2026-12-05-new-file-coverage-cap-and-dual-track-conformance.md)、[ingest-real-corpus](../issues/2026-12-05-ingest-real-corpus-and-honest-guardrails.md)（均已结） | 2026-12-05 |
| [2026-12-02-prevention-odds/](2026-12-02-prevention-odds/README.md) · 预防的赔率：三条前置投入线，哪一笔能在下一波之前挡住家族复发 | PROB（探针）、测试资产、劳动纪律三条线上，哪些前置投入能用最小成本阻止缺陷家族复发；为什么前四轮五份预防研究之后，12-02 仍一次漏出 20 个？ | 3 份 | [defect-family-loop](../issues/2026-12-02-defect-family-loop.md)（已结） | 2026-12-03 |
| [2026-11-29-test-strategy-harness-and-agent-eval/](2026-11-29-test-strategy-harness-and-agent-eval/README.md) · 测试策略、Harness 抗熵与 DSH 原生 BizSim Agent 评测体系研究 | 对照 RE-01/RE-02/RE-04 与 vendor/dsh 原生能力，在首轮测试治理之后，本仓测试资产、防线闭环与 BizSim 多智能体本体评测还缺什么，如何以最薄的 DSH-native 方案分期落地？ | 2 份 | [escape-ledger-and-baseline-guard](../issues/2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard.md)、[dsh-native-agent-eval-mvp](../issues/2026-11-29-dsh-native-bizsim-agent-eval-mvp.md)、[rule-metabolism-and-backpressure](../issues/2026-11-29-harness-rule-metabolism-and-output-backpressure.md)（均已结） | 2026-11-29 |
| [2026-11-29-test-asset-rationality-and-dsh-native/](2026-11-29-test-asset-rationality-and-dsh-native/README.md) · 测试资产合理性实证审计与 DSH 原生测试基础设施接入 | 逐项质疑并实证试探本仓现有测试资产的合理性：哪些看似慢/重的测试其实不可替代、哪些真正该降级或重构，以及 vendor/dsh 全部 7 件原生测试工具箱中哪些值得直接复用、如何低成本接入？ | 3 份 | [test-coverage-single-pass-and-timer-hygiene](../issues/2026-11-29-test-coverage-single-pass-and-timer-hygiene.md)、[dsh-agent-loop-host-harness-and-mutant-blindspots](../issues/2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots.md)、[dsh-whole-client-test-harness](../issues/2026-11-29-dsh-whole-client-test-harness.md)、[e2e-demotion-and-fixture-cloning](../issues/2026-11-29-e2e-demotion-and-fixture-cloning.md)（均已结） | 2026-11-29 |
| [2026-12-09-kickoff-roadmap-ux/](2026-12-09-kickoff-roadmap-ux/README.md) · 丢进 BP 后不知所措：先交底再动手 | 用户把 BP 丢进去后为什么不知所措？能否不大改现有 UI，只靠「先交底、再动手」的对话脚本加最小的路标/文案对齐，把推演全程变得可预期？ | 3 份 | [kickoff-briefing-and-stage-spine](../issues/2026-12-09-kickoff-briefing-and-stage-spine.md)（已结）、`BUG-710`（已修冷归档） | 2026-12-09 |
| [2026-12-15-decision-desk-middle-states-ux/](2026-12-15-decision-desk-middle-states-ux/README.md) · UX v9 决策台：全周期状态诚实、DSH 原生协同与可恢复架构 | 构建对齐 DSH 原生骨架的 UX v9 全周期状态诚实、可恢复决策台与底层边界守卫，并双向同步晋升至两张 Issue。 | 4 份 | [2026-12-15-case-pack-recovery-and-hitl-boundary-guards](../issues/2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md)；[2026-12-15-ux-v9-decision-desk-and-resilient-cockpit](../issues/2026-12-15-ux-v9-decision-desk-and-resilient-cockpit.md)（均已结） | 2026-12-15 |

## 冷史摘要

下列研究已超出热窗，原文封存 Git 历史，请用 `pnpm backlog:history <slug>` 还原；此表刻意不挂相对路径链接，只作索引提示。

| 题名 | 归档 | 结论摘要 | 锚点 |
|---|---|---|---|
| `2026-11-21-e2e-quality` | 2026-11-25 | 四轮共登记 30 个真实缺陷（P1 × 12、P2 × 18，按归档卡当前级别），全部已修归档；第一轮 7 个中 6 个由 J1–J14 走查捕获（BUG-189 来自边跑 GUI 边跑全量），第三轮 8 个集中在 destinati... | `f440c22` |
| `2026-11-23-preventive-coding-and-detection` | 2026-11-25 | 后单一拥有者 42 张缺陷（15 P1 + 27 P2）76.2% 源于三类深层缺口（案例 I/O 可绕过 16 张、兄弟操作不对称与遗留现场 9 张、宽 catch 错误坍缩 7 张）；经 HEAD 2199c714 只读定标（41... | `f440c22` |
| `2026-11-21-preventive-quality` | 2026-11-21 | 后棘轮 100 张探索缺陷集中在 7 条事实副本与每入口手工义务复发链（CLI `args`、Cockpit 绕开 `document.mjs`/`paths.mjs`/`ledger.mjs`、客户端手写异步竞态、`shippedF... | `81fb103` |
| `2026-11-14-governance-ratchet` | 2026-11-16 | artifact-grammar 的 6 处缩水穿透暴露了三层制度错位（字面正则替代模块权限边界、零件单测冒充公开入口证明、越权 skip_specs 加无对账自审结卡）；必须先锁死宪章/归档对账/入口证明棘轮，再收口默认 Fail-... | `81fb103` |
| `2026-11-15-subdir-vocabulary` | 2026-11-16 | 源码侧不建目录，把已有的“只查提到过”的地图守卫收紧成“每个平铺模块恰好一行”；测试侧改用同一 6 个组名、把 17 个错放套件送回、解散 `core/`；给源码建目录留一个显式触发条件。 | `81fb103` |
| `2026-11-15-test-tree-carrier-mirror` | 2026-11-16 | 测试树镜像 carrier——`checks` 按家族、五个 carrier 各自成目录、`tests/lib` 平铺成一模块一文件；源码侧分组不在本议题内，另开卡。 | `81fb103` |
| `2026-11-13-notes-discipline-borrow` | 2026-11-14 | 骨架已经借到（两个轴、闭集、状态门禁、closeout、review、回写阶梯、链接代替叙述），且有处比 DSH 更硬；漏掉的是三条“语料变老之后才付费”的维护纪律——issue 没有便宜的“不”、research 第三层没有闭合、`... | `81fb103` |
| `2026-11-14-artifact-grammar` | 2026-11-14 | 文法已写成 G1–G20 并由一个解析器执行；六个重复扫描器退役；语料 9 份；十个规范 mutant 10/10 被杀，起点 7/8。 | `81fb103` |
| `2026-11-12-simulation-preferences` | 2026-11-13 | v1 落成三处——frame 的 `## Run posture`（schema 11）、H0 后建案 + `start` 技能、右栏「推演设置」页（档位 自动/快/中速/慢/自定义 + 证据/交付，zh + en，无语言选择）。不做... | `81fb103` |
| `2026-11-13-dsh-test-strategy` | 2026-11-13 | 长期优先已定——车道先行、客户端改成模块图（不止抽逻辑）、模型可见面先快照后回放；规模不抄，只抄形状。 | `81fb103` |
| `2026-11-13-test-asset-fence` | 2026-11-13 | 围栏的形状是对的；慢的主因是测试继承开发者的 DSH home（已修，122.9–157.3s → 30.1s），其次是 client harness 漂移（已合并）；端到端没有越位；产品侧关账扫描另卡，不应被测试修复掩盖。 | `81fb103` |
| `2026-11-13-why-bugs-escape` | 2026-11-13 | "完成"被三个可控替代品（文件、夹具、诚实字段）接管，所以在门禁可被形式满足时一定假绿；修复必须把规则放进模板空格而不是文档，并用"先红检查"给修复面增加分辨力。 | `81fb103` |
| `2026-11-03-fresh-agent-cleanup-r3` | 2026-11-11 | 七维复测 **D1 A−、D2 A−、D3 A−、D4 A−、D5 A−、D6 A−、D7 B+**（起点 D1–D3 A−、D4 B、D5 B+、D6 B、D7 B）。九轮落地 10 个 commit、6 条可失败的类规则、2 个 ... | `f3bc078` |
| `2026-11-11-dsh-orchestration-native-fit` | 2026-11-11 | 当前 PEV gate 是形状 gate（空 hooks/空诊断/第 4 次 pass 都能过），goal 只能在首个 human turn 创建，固定 subagent 角色组合已用真实 header 证明；按 worker top... | `f3bc078` |
| `2026-11-11-dsh-plugin-repo-evaluation` | 2026-11-11 | DSH 插件仓接手成本评估 — prompt v2 | `f3bc078` |
| `2026-11-04-mutation-audit` | 2026-11-04 | 不设全量变异 gate；12 个抽样中第一轮 6/12、补测试后 10/12 killed； | `f3bc078` |
| `2026-11-03-evaluation-history` | 2026-11-03 | Evaluation observations — dated history (2026-10-25..28) | `f3bc078` |
| `2026-11-03-seven-dimension-sweep` | 2026-11-03 | **D1–D6 = A−，D7 = B+**。审计问题已答完；D7 只剩「与官方 agent-team-profile 并存」一个待 owner 拍板的组合决定，已由 issue 承载，本题不再服务活跃工作 | `f3bc078` |
| `2026-10-29-bizsim-product-journey` | 2026-11-02 | BizSim product journey：产品定义、输入准入与决策旅程 | `f3bc078` |
| `2026-11-01-plugin-as-product` | 2026-11-02 | Plugin as product：插件是产品，workspace 是它工作的用户项目 | `f3bc078` |
| `2026-11-01-plugin-lifecycle-conformance` | 2026-11-02 | 插件生命周期一致性：从"能装进 profile"到"能被社区市场正确安装" | `f3bc078` |
| `2026-11-01-workspace-as-product` | 2026-11-02 | 2026-11-01-workspace-as-product：产品边界从 case root 移到用户的 workspace | `f3bc078` |
| `2026-10-23-cockpit-c0-brief-prototype` | 2026-10-29 | C0 — decision brief prototype from runs/sample-1 | `f3bc078` |
| `2026-10-23-cockpit-v1` | 2026-10-29 | Cockpit v1 evidence — 2026-10-23 | `f3bc078` |
| `2026-10-23-cockpit-v2-decision-surface-review` | 2026-10-29 | Cockpit v2 — decision-surface review | `f3bc078` |
| `2026-10-23-run-bundle-concept` | 2026-10-29 | Run bundle: plugin concept, not host carrier | `f3bc078` |
| `2026-10-25-cases-tab-title` | 2026-10-29 | Cases tab title live check — 2026-10-25 | `f3bc078` |
| `2026-10-25-cockpit-process` | 2026-10-29 | Run provenance live check — 2026-10-25 | `f3bc078` |
| `2026-10-25-cockpit-shell` | 2026-10-29 | Cockpit shell live check — 2026-10-25 | `f3bc078` |
| `2026-10-25-cockpit-surface` | 2026-10-29 | Cockpit surface live check — 2026-10-25 | `f3bc078` |
| `2026-10-27-case-export-archive-design` | 2026-10-29 | Case export / archive / retention — design notes | `f3bc078` |
| `2026-10-27-npm-dsh-page-turns` | 2026-10-29 | npm DSH 0.2.1-rc.3 page/model turns (2026-10-27) | `f3bc078` |
| `2026-10-28-executive-ux` | 2026-10-29 | 管理者 UX 方案 — 从工程控制台到决策台 | `f3bc078` |
| `2026-10-28-executive-ux-live` | 2026-10-29 | Executive UX — live checks | `f3bc078` |
| `2026-10-28-l4-clean-single-session` | 2026-10-29 | L4 clean single-session observation — 2026-10-28 | `f3bc078` |
| `2026-10-28-live-single-turn` | 2026-10-29 | Evidence: one real model turn (2026-10-28) | `f3bc078` |
| `2026-10-27-six-dimension-cleanup-sweep` | 2026-10-28 | 六维大扫除 — fresh-agent 审计与清理（2026-10-27） | `f3bc078` |
| `2026-10-28-six-dimension-second-sweep` | 2026-10-28 | 六维大扫除第二轮 — fresh-agent 审计（2026-10-28） | `f3bc078` |
| `2026-10-23-t004-real-case-evidence` | 2026-10-25 | T-004 — a real-BP decision review (v9) | `f3bc078` |
| `2026-10-21-l1-headless-follow-evidence` | 2026-10-23 | L1 headless follow evidence — BizSim Lead | `f3bc078` |
| `2026-10-21-l1-ui-turn-evidence` | 2026-10-23 | L1 UI turn evidence — BizSim Lead | `f3bc078` |
| `2026-10-21-l2-install-evidence` | 2026-10-23 | L2 install evidence — tarball into a clean profile | `f3bc078` |
| `2026-10-21-sample-1-evidence` | 2026-10-23 | Fixture BP slice evidence — H0 to Basis to Assessment | `f3bc078` |
| `2026-10-22-a-review` | 2026-10-23 | A review — the seven dimensions against a published bar | `f3bc078` |
| `2026-10-22-fresh-agent-sweep` | 2026-10-23 | Fresh-agent sweep — seven-dimension deep review | `f3bc078` |
| `2026-10-22-g7-decision-closeout-evidence` | 2026-10-23 | G7 decision closeout evidence — sample-1 | `f3bc078` |
| `2026-10-22-g8-agent-team-partial` | 2026-10-23 | G8 Agent Team partial evidence — sample-2 | `f3bc078` |
| `2026-10-22-headless-hitl-evidence` | 2026-10-23 | Headless HITL answerer evidence | `f3bc078` |
| `2026-10-22-second-pass-audit` | 2026-10-23 | Second-pass audit — after the acceptance and flow fixes | `f3bc078` |
| `2026-10-23-bilingual-locale` | 2026-10-23 | Bilingual locale live check — 2026-10-23 | `f3bc078` |
| `2026-10-23-cockpit-brand` | 2026-10-23 | Cockpit brand live check — 2026-10-23 | `f3bc078` |
| `2026-10-23-cockpit-cases-home` | 2026-10-23 | Cases home live check — 2026-10-23 | `f3bc078` |
| `2026-10-23-cockpit-v2-live` | 2026-10-23 | Cockpit v2 live E2E — 2026-10-23 | `f3bc078` |
| `2026-10-23-e2e-post-t004` | 2026-10-23 | Post-T-004 end-to-end check — 2026-10-23 | `f3bc078` |
| `bizsim-harness-gap` | 2026-10-23 | Research program: BizSim-on-DSH vs the old Harness | `f3bc078` |
| `2026-10-21-dsh-bizsim-plugin-blueprint` | 2026-10-22 | DSH BizSim 插件 — 立项蓝图（Draft v0.1） | `f3bc078` |
| `2026-10-22-repo-hygiene-audit` | 2026-10-22 | Repo hygiene audit — six axes | `f3bc078` |

## 维护

- 新归档只用题名目录形态；本页一题一行，逐文件清单住在题名页。
- 本页是导航，不是权威；结论、证据边界与未完成项住在各材料里。
