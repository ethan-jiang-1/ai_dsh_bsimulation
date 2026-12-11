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

## 蓝图与审计（11）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-11-11-dsh-plugin-repo-evaluation/](2026-11-11-dsh-plugin-repo-evaluation/README.md) · DSH 插件仓接手成本评估 — prompt v2 | 接手成本按哪些维度、怎么判色、怎么给处方？ | 1 份 | — | 2026-11-11 |
| [2026-11-04-mutation-audit/](2026-11-04-mutation-audit/README.md) · 变异测试可行性审计 — 12-mutant pilot | 12 个 mutant 能否被现有测试杀死，是否值得设 gate？ | 1 份 | [pev-v3-boundary](../../issues/2026-11-04-pev-v3-boundary.md) | 2026-11-04 |
| [2026-11-03-seven-dimension-sweep/](2026-11-03-seven-dimension-sweep/README.md) · 第七维大扫除 — fresh-agent 审计（2026-11-03） | 七项（披露/分层/验收/腐化/测试/反馈/DSH 约定）现在什么水平，哪些是硬伤？ | 3 份 | [agent-team-layer-duplication](../../issues/2026-11-03-agent-team-layer-duplication.md)、[session-log-retention](../../issues/2026-11-03-session-log-retention.md) | 2026-11-03 |
| [2026-10-21-dsh-bizsim-plugin-blueprint/](2026-10-21-dsh-bizsim-plugin-blueprint/README.md) · DSH BizSim 插件 — 立项蓝图（Draft v0.1） | 插件该长成什么形态：DSH 原生能力怎么用、设计资产住哪、哪些东西不做？ | 1 份 | [host-boundary 缺陷](../bugs/2026-10-22-host-boundary-spec-vendor-mode.md) | 2026-10-22 |
| [2026-10-22-repo-hygiene-audit/](2026-10-22-repo-hygiene-audit/README.md) · Repo hygiene audit — six axes | 结构、测试、文档、证据、发布与边界六个轴上，仓库的真实状态是什么？ | 1 份 | [host-boundary](../bugs/2026-10-22-host-boundary-spec-vendor-mode.md)、[agent-friendly-run-bundle](../issues/2026-10-23-agent-friendly-run-bundle.md)、[gate-spec-conformance](../issues/2026-10-22-gate-spec-conformance.md)、[publish-requires-present](../issues/2026-10-22-publish-requires-present.md)、[scenario-calc-wording](../issues/2026-10-22-scenario-calc-wording.md)、[acceptance-integrity](../issues/2026-10-22-acceptance-integrity.md) | 2026-10-22 |
| [2026-10-22-second-pass-audit/](2026-10-22-second-pass-audit/README.md) · Second-pass audit — after the acceptance and flow fixes | 修掉验收与流程问题之后，还剩哪些轴不达标？ | 1 份 | — | 2026-10-23 |
| [2026-10-22-a-review/](2026-10-22-a-review/README.md) · A review — the seven dimensions against a published bar | 按已发布的验收标准逐维打分，仓库到底到没到那条线？ | 1 份 | — | 2026-10-23 |
| [2026-10-22-fresh-agent-sweep/](2026-10-22-fresh-agent-sweep/README.md) · Fresh-agent sweep — seven-dimension deep review | 一个不带上下文的 agent 从零接手时，七维深审会卡在哪？ | 1 份 | [panel-gate-blank-content](../bugs/2026-10-22-panel-gate-blank-content.md)、[check-failure-no-trace](../bugs/2026-10-22-check-failure-no-trace.md) | 2026-10-23 |
| [2026-10-27-six-dimension-cleanup-sweep/](2026-10-27-six-dimension-cleanup-sweep/README.md) · 六维大扫除 — fresh-agent 审计与清理（2026-10-27） | 第一轮六维审计发现了什么、清掉了什么？ | 1 份 | [第二轮](2026-10-28-six-dimension-second-sweep/README.md) | 2026-10-28 |
| [2026-10-28-six-dimension-second-sweep/](2026-10-28-six-dimension-second-sweep/README.md) · 六维大扫除第二轮 — fresh-agent 审计（2026-10-28） | 第二轮审计是否把六项都推到 A−，还剩什么？ | 1 份 | [00-index History](../../../docs/00-index.md) | 2026-10-28 |
| [2026-11-03-evaluation-history/](2026-11-03-evaluation-history/README.md) · Evaluation observations — dated history | 哪些 dated 观察从 evaluation 移出、当前契约还剩下什么？ | 1 份 | [evaluation](../../../docs/evaluation.md) | 2026-11-03 |

## 运行协议与证据（17）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-11-25-dsh-sandbox-escalation/](2026-11-25-dsh-sandbox-escalation/README.md) · 一次“纯读命令要 danger-full-access”的完整解剖 | 为什么一个纯读命令会被要求 danger-full-access，以及怎样把工作搬回可控工作区以避免这类审批 | 3 份 | 本机 BizSim H0 operator run（dev 开关落于 [63-dev-environment](../../../docs/guides/63-dev-environment.md)） | 2026-11-26 |
| [2026-10-23-run-bundle-concept/](2026-10-23-run-bundle-concept/README.md) · Run bundle: plugin concept, not host carrier | run bundle 该由 DSH host 承载，还是插件自己的概念？ | 1 份 | [D32](../../../docs/decisions.md) | 2026-10-29 |
| [2026-10-23-t004-real-case-evidence/](2026-10-23-t004-real-case-evidence/README.md) · T-004 — a real-BP decision review (v9) | 一个真实 BP 走完决策评审后，产出是否可验收？ | 1 份 | — | 2026-10-25 |
| [2026-10-23-t016-publish-evidence/](2026-10-23-t016-publish-evidence/README.md) · T-016 — publish provenance from the run own Lead session | 正式发布能否由 run 自己的 Lead session 产生，并从 trace 取证？ | 1 份 | [T-016](../../triggers.md)、[brief-render 缺陷](../issues/2026-10-23-brief-render-field-contract.md) | 2026-10-25 |
| [2026-10-21-l1-headless-follow-evidence/](2026-10-21-l1-headless-follow-evidence/README.md) · L1 headless follow evidence — BizSim Lead | 没有页面时，一个 turn 能不能在 headless 下跟到底？ | 1 份 | [evaluation L1](../../../docs/evaluation.md) | 2026-10-23 |
| [2026-10-21-l1-ui-turn-evidence/](2026-10-21-l1-ui-turn-evidence/README.md) · L1 UI turn evidence — BizSim Lead | 真实页面上跑一个 turn，preset 挂载与回合是否成立？ | 1 份 | [evaluation L1](../../../docs/evaluation.md) | 2026-10-23 |
| [2026-10-21-l2-install-evidence/](2026-10-21-l2-install-evidence/README.md) · L2 install evidence — tarball into a clean profile | tarball 装进干净 profile 后，pack 行与 setup 是否成立？ | 1 份 | [evaluation L2](../../../docs/evaluation.md) | 2026-10-23 |
| [2026-10-21-sample-1-evidence/](2026-10-21-sample-1-evidence/README.md) · Fixture BP slice evidence — H0 to Basis to Assessment | fixture BP 从 H0 走到 Basis 与 Assessment，契约是否成立？ | 1 份 | [evaluation L3](../../../docs/evaluation.md) | 2026-10-23 |
| [2026-10-22-g7-decision-closeout-evidence/](2026-10-22-g7-decision-closeout-evidence/README.md) · G7 decision closeout evidence — sample-1 | sample-1 的决策收口能否作为可验收的交付面？ | 1 份 | [evaluation L4](../../../docs/evaluation.md) | 2026-10-23 |
| [2026-10-22-g8-agent-team-partial/](2026-10-22-g8-agent-team-partial/README.md) · G8 Agent Team partial evidence — sample-2 | Agent Teams 作为全量运行的主通道，证据到哪一步？ | 1 份 | [D4](../../../docs/decisions.md) | 2026-10-23 |
| [2026-10-22-headless-hitl-evidence/](2026-10-22-headless-hitl-evidence/README.md) · Headless HITL answerer evidence | headless 下 H0 答案只能来自 run 内 `human/ANSWERS.json`，是否成立？ | 1 份 | [D11](../../../docs/decisions.md) | 2026-10-23 |
| [2026-10-27-npm-dsh-page-turns/](2026-10-27-npm-dsh-page-turns/README.md) · npm DSH 0.2.1-rc.3 page/model turns (2026-10-27) | 用 npm 安装的 DSH 跑页面与模型 turn，行为是否一致？ | 1 份 | [evaluation](../../../docs/evaluation.md)、[README](../../README.md) | 2026-10-29 |
| [2026-10-28-l4-clean-single-session/](2026-10-28-l4-clean-single-session/README.md) · L4 clean single-session observation — 2026-10-28 | 一个干净的单 session 能否从 H0 走到可交付？ | 1 份 | [evaluation](../../../docs/evaluation.md)、[README](../../README.md) | 2026-10-29 |
| [2026-10-28-live-single-turn/](2026-10-28-live-single-turn/README.md) · Evidence: one real model turn (2026-10-28) | 一次真实模型 turn 里，session 实际用的是哪个 preset？ | 1 份 | [session-effective-preset](../issues/2026-10-28-session-effective-preset.md) | 2026-10-29 |
| [2026-10-23-e2e-post-t004/](2026-10-23-e2e-post-t004/README.md) · Post-T-004 end-to-end check — 2026-10-23 | T-004 之后整条链路还能端到端走通吗？ | 1 份 | [closed-status-draft](../bugs/2026-10-23-closed-status-draft.md) | 2026-10-23 |
| [bizsim-harness-gap/](bizsim-harness-gap/README.md) · Research program: BizSim-on-DSH vs the old Harness | 旧 Harness 的能力图谱与 BizSim-on-DSH 的差距在哪，按什么顺序补？ | 6 份 | [00-index](../../../docs/00-index.md) | 2026-10-23 |
| [2026-11-13-test-asset-fence/](2026-11-13-test-asset-fence/README.md) · 测试资产围栏 — 成本分级、真入口与 e2e 政策 | 测试资产该更新/补充/淘汰什么，才能让缺陷主要在快的单元与集成层被抓住？ | 2 份 | [test-hermetic-home](../bugs/BUG-049-test-hermetic-home.md)、[test-cost-fence](../../issues/2026-11-13-test-cost-fence.md) | 2026-11-13 |

## Cockpit 与管理者面（20）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-10-evidence-doc-link-empty/](2026-12-10-evidence-doc-link-empty/README.md) · 证据文档链接的空面板 | 决策评审面板底部的 5 个链接点开为空：是内容被删还是状态假象？ | 1 份（复现矩阵 + 历史卡族 + 代码级机制） | [BUG-711](../bugs/BUG-711-evidence-doc-open-silent-failure.md)（已修） | 2026-12-10 |
| [2026-12-06-zero-confusion-decision-desk-ux-v8/](2026-12-06-zero-confusion-decision-desk-ux-v8/README.md) · UX v8 全旅程零困惑原生商业决策台 | 在 UX v7 完成零阻力首屏入口之后，BizSim 在推演全生命周期与全桌面如何实现 UX v8 零困惑原生商业决策台？ | 1 份 + `ux/`（`index.html`, `ux-v8.css`） | [ux-v8-zero-confusion-decision-desk](../issues/2026-12-06-ux-v8-zero-confusion-decision-desk.md)（已结） | 2026-12-06 |
| [2026-12-06-entry-ux-and-zero-workspace-friction/](2026-12-06-entry-ux-and-zero-workspace-friction/README.md) · 面向没有工作区/预设/权限概念商业用户的极致入口 UX（UX v7 方案 A）与去工作区摩擦 | 面向没有「工作区 / 预设 / 权限 / 斜杠指令」概念的普通商业用户，BizSim 当前入口体验存在哪些结构性摩擦，如何将首屏打磨至 UX v7 方案 A？ | 1 份 + `ux/`（`index.html`, `dsh-shell.css`） | [entry-ux-and-zero-workspace-friction](../issues/2026-12-06-entry-ux-and-zero-workspace-friction.md)（已结） | 2026-12-06 |
| [2026-12-03-guided-intake-ux/](2026-12-03-guided-intake-ux/README.md) · 面向管理者的商业推演幕僚接待台（Guided Intake UX）与多格式材料安全入库转换 | 如何在 DSH 空白会话与启动入口清晰传达 BizSim 的商业材料输入契约（Word/PDF/PPT/MD/TXT 与多文件资料文件夹），通过 100% DSH 原生槽位与安全入库转换引导管理者无痛启动？ | 1 份 + `ux/`（5 方案原型，Final Variant E） | [executive-concierge-guided-intake](../issues/2026-12-04-executive-concierge-guided-intake.md)（已结） | 2026-12-04 |
| [2026-11-28-bizsim-decision-workbench-ux/](2026-11-28-bizsim-decision-workbench-ux/README.md) · BizSim 决策工作台 UX/UI 深度调研与 DSH 原生能力实验 | 如何跳出侧栏只读工程表单，充分利用 DSH 103 槽位与高阶原生原语，把 BizSim 演进为可视化、可溯源、可试算、且在多代理推演期现场可见的商业决策工作台？ | 3 份 + 交互原型 | [bizsim-decision-studio-and-native-ux](../issues/2026-11-28-bizsim-decision-studio-and-native-ux.md)（已结） | 2026-12-02 |
| [2026-11-26-dsh-native-ux-ui/](2026-11-26-dsh-native-ux-ui/README.md) · DSH 原生能力深挖与 BizSim 体验/UI 跃升 | 如何不魔改 DSH、严格站在 DSH 原生扩展面上，把 BizSim 的体验与 UI 拉高到旗舰级商业决策工作台，并在 DSH 后续版本升级时自然继承宿主能力？ | 4 份 | [cockpit-native-ux-elevation](../issues/2026-11-26-cockpit-native-ux-elevation.md) | 2026-11-26 |
| [2026-10-23-cockpit-v1/](2026-10-23-cockpit-v1/README.md) · Cockpit v1 evidence — 2026-10-23 | Cockpit v1 的只读投影在真实页面上成立吗？ | 1 份 | [cockpit-v2-decision-surface](../issues/2026-10-23-cockpit-v2-decision-surface.md) | 2026-10-29 |
| [2026-10-23-cockpit-v2-live/](2026-10-23-cockpit-v2-live/README.md) · Cockpit v2 live E2E — 2026-10-23 | Cockpit v2 两个原生面在 live 下是否都只读、都不写状态？ | 1 份 | [40-cockpit](../../../docs/design/40-cockpit.md)、[keyboard 路径](2026-10-23-keyboard-decision/README.md) | 2026-10-23 |
| [2026-10-23-cockpit-brand/](2026-10-23-cockpit-brand/README.md) · Cockpit brand live check — 2026-10-23 | 品牌与视觉标识在真实页面上是否按设计出现？ | 1 份 | [40-cockpit](../../../docs/design/40-cockpit.md) | 2026-10-23 |
| [2026-10-23-cockpit-cases-home/](2026-10-23-cockpit-cases-home/README.md) · Cases home live check — 2026-10-23 | Cases 首页能否一眼说清有哪些案件、该点哪个？ | 1 份 | [40-cockpit](../../../docs/design/40-cockpit.md) | 2026-10-23 |
| [2026-10-23-bilingual-locale/](2026-10-23-bilingual-locale/README.md) · Bilingual locale live check — 2026-10-23 | 中英切换后界面文案是否真的跟着换？ | 1 份 | [40-cockpit](../../../docs/design/40-cockpit.md) | 2026-10-23 |
| [2026-10-25-cases-tab-title/](2026-10-25-cases-tab-title/README.md) · Cases tab title live check — 2026-10-25 | Cases tab 的标题、chip 与引导语在 zh/en 下是否都本地化？ | 1 份 | [cases-title 缺陷](../bugs/2026-10-24-cockpit-cases-title-not-localized.md) | 2026-10-29 |
| [2026-10-23-keyboard-decision/](2026-10-23-keyboard-decision/README.md) · Keyboard-only Decision view — 2026-10-23 | 不碰鼠标，只靠 Tab / Enter 能不能走到 Decision 视图？ | 1 份 + 本地资产 | [cockpit-v2-live](2026-10-23-cockpit-v2-live/README.md) | 2026-10-23 |
| [2026-10-25-cockpit-shell/](2026-10-25-cockpit-shell/README.md) · Cockpit shell live check — 2026-10-25 | 谁拥有滚动：host 的 tab body，还是一个 CockpitShell？ | 1 份 | [D56](../../../docs/decisions.md)、[40-cockpit](../../../docs/design/40-cockpit.md) | 2026-10-29 |
| [2026-10-25-cockpit-surface/](2026-10-25-cockpit-surface/README.md) · Cockpit surface live check — 2026-10-25 | 只用 token 的样式表能否撑起一个 DSH 原生面板？ | 1 份 | [D57](../../../docs/decisions.md) | 2026-10-29 |
| [2026-10-25-cockpit-process/](2026-10-25-cockpit-process/README.md) · Run provenance live check — 2026-10-25 | run 的溯源面能否在不读日志的前提下展示阶段与门禁结果？ | 1 份 + 本地资产 | [executive UX 方案](2026-10-28-executive-ux/README.md) | 2026-10-29 |
| [2026-10-23-cockpit-c0-brief-prototype/](2026-10-23-cockpit-c0-brief-prototype/README.md) · C0 — decision brief prototype from runs/sample-1 | 从真实 case 能否产出一份管理者读得懂的决策简报？ | 1 份 | [cockpit-v2-decision-surface](../issues/2026-10-23-cockpit-v2-decision-surface.md)、[decision-brief-contract](../issues/2026-10-23-decision-brief-contract.md) | 2026-10-29 |
| [2026-10-23-cockpit-v2-decision-surface-review/](2026-10-23-cockpit-v2-decision-surface-review/README.md) · Cockpit v2 — decision-surface review | 一个只读投影、两个原生面，这个决定站得住吗？ | 1 份 | [D29](../../../docs/decisions.md) | 2026-10-29 |
| [2026-10-28-executive-ux/](2026-10-28-executive-ux/README.md) · 管理者 UX 方案 — 从工程控制台到决策台 | 不读工程日志的管理者，怎样看懂判断、风险、缺口与下一步？ | 1 份 | [executive-ux](../issues/2026-10-28-executive-ux.md) | 2026-10-29 |
| [2026-10-28-executive-ux-live/](2026-10-28-executive-ux-live/README.md) · Executive UX — live checks | 管理者 UX 的五层表达在真实页面上是否兑现？ | 1 份 | [executive-ux](../issues/2026-10-28-executive-ux.md) | 2026-10-29 |

## 设计与演进（14）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-11-dev-experimental-isolation-hardening/](2026-12-11-dev-experimental-isolation-hardening/README.md) · 开发态实验插件隔离与发布零依赖加固可借鉴性评估 | `ai_dsh_assitant` 的开发态实验插件隔离加固方案（动态实验包门禁、dev 实例账本防串用、排障手册对齐）对 BizSim 是否有必要借鉴？哪些应落、哪些不照搬？ | 1 份 | [2026-12-11-dev-experimental-isolation-and-zero-dep-guards](../issues/2026-12-11-dev-experimental-isolation-and-zero-dep-guards.md)（已结） | 2026-12-12 |
| [2026-12-07-typescript-alignment-with-vendor-dsh/](2026-12-07-typescript-alignment-with-vendor-dsh/README.md) · 编程语言选型与 TypeScript 对齐 vendor/dsh 调研 | 在 JS/TS/MJS 多形态并存的生态下，DSH 插件仓各层应如何定语言规矩以对齐 `vendor/dsh` 的 TypeScript 工程体系，如何彻底理顺 TS 与 JS/MJS 互调、DSH 插件系统与运行时的耦合，以及 BizSim 应如何低风险增量落地？ | 4 份 | [2026-12-07-ts-01-foundation-and-gates](../issues/2026-12-07-ts-01-foundation-and-gates.md) → [ts-02](../issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md) → [ts-03](../issues/2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md) → [ts-04](../issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md)（均已结） | 2026-12-09 |
| [2026-12-09-gate-network-effectiveness-and-economics/](2026-12-09-gate-network-effectiveness-and-economics/README.md) · 门禁与回归资产的效力边界：对标 DSH《质量门禁 / 限制 / 绕过》 | 把 DSH 的门禁网络与 1,732 处抑制标记当镜子：我们的 31 门 + 回归资产处在哪一档，哪些纪律该抄、哪些结构抄了会亏、绕过缺口在哪、时间账对不对？ | 2 份 | [BUG-709](../bugs/BUG-709-baseline-guard-never-compares-against-base.md)、[lint-rule-set-fingerprint](../issues/2026-12-09-lint-rule-set-fingerprint.md)、[suppression-family-floor](../issues/2026-12-09-suppression-family-floor.md)、[gate-admission-red-proof](../issues/2026-12-09-gate-admission-red-proof.md)（均已修/已结） | 2026-12-09 |
| [2026-12-07-agent-progressive-disclosure-and-modularity/](2026-12-07-agent-progressive-disclosure-and-modularity/README.md) · 双智能体渐进披露与模块化治理调研 | DSH 插件仓的长代码与长文档卡在哪个智能体/哪一层，如何合流 Matt skills、`vendor/dsh` 原生方法与本地门禁治理，并沉淀跨仓手册与 Skill？ | 4 份 | [2026-12-07-ts-02-client-tsx-and-domain-graph](../issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md)（P0 Client 项合流，已结） | 2026-12-09 |
| [2026-12-06-dsh-0-2-2-upgrade-assessment/](2026-12-06-dsh-0-2-2-upgrade-assessment/README.md) · DSH 0.2.2-rc.5 升级可行性与彻底迁移评估 | 是否应立刻升级全局 DSH 到 0.2.2，以及将 vendor/dsh 与 bizsim-pack 从 0.2.1-rc.5 升级到 0.2.2-rc.5 的风险、障碍与迁移路线是什么？ | 1 份 | [2026-12-06-dsh-0-2-2-migration](../issues/2026-12-06-dsh-0-2-2-migration.md)（已结） | 2026-12-07 |
| [2026-12-06-single-role-preset-surface/](2026-12-06-single-role-preset-surface/README.md) · 单角色零选择预设：默认直进 BizSim Lead 并隐藏预设下拉 | BizSim 只有唯一面向用户的入口角色（BizSim Lead），如何在不改 vendor/dsh 的前提下实现无需用户选择预设的「零选择（Zero-Choice）」体验？ | 1 份 | [single-role-zero-choice-preset](../issues/2026-12-06-single-role-zero-choice-preset.md)（已结） | 2026-12-06 |
| [2026-10-27-case-export-archive-design/](2026-10-27-case-export-archive-design/README.md) · Case export / archive / retention — design notes | 一个 case 离开 DSH 之后怎样带走、保留多久、谁能读？ | 1 份 | — | 2026-10-29 |
| [2026-11-01-plugin-lifecycle-conformance/](2026-11-01-plugin-lifecycle-conformance/README.md) · 插件生命周期一致性：从“能装进 profile”到“能被社区市场正确安装” | 包形已是 bundle，为什么 `_dist/` 仍与宿主的分发/安装/初始化/卸载约定差一截；差距与修的顺序 | 3 份 | [plugin-lifecycle-release](../issues/2026-11-01-plugin-lifecycle-release.md) | 2026-11-02 |
| [2026-10-29-bizsim-product-journey/](2026-10-29-bizsim-product-journey/README.md) · BizSim product journey：产品定义、输入准入与决策旅程 | 核心用户任务、输入准入、从新建到 FINAL 的旅程；结论落进 `bizsim-question-checkpoints` / `bizsim-candidate-pev` | 9 份 + `*.svg` | [product-journey](../issues/2026-10-29-bizsim-product-journey.md) | 2026-11-02 |
| [2026-11-01-plugin-as-product/](2026-11-01-plugin-as-product/README.md) · Plugin as product：插件是产品，workspace 是它工作的用户项目 | 插件/profile/workspace/run bundle 的身份、启动解析、会话身份、安装面；驱动 workspace 程序六个 change | 6 份 | [plugin-as-product](../issues/2026-11-01-plugin-as-product.md) | 2026-11-02 |
| [2026-11-01-workspace-as-product/](2026-11-01-workspace-as-product/README.md) · Workspace 即产品边界 | 独立 profile 启动后产物如何落在用户 workspace；目录、解析、绑定、归属与迁移 | 8 份 | [workspace-placement](../issues/2026-11-01-workspace-placement.md) 等三张 | 2026-11-02 |
| [2026-11-11-dsh-orchestration-native-fit/](2026-11-11-dsh-orchestration-native-fit/README.md) · BizSim 编排面与 DSH 原生原语 — 通道、合同、证据三层对照 | DSH 的委派/编排原语各自保证什么；BizSim 把 run 编排放在了哪条通道、哪层合同；哪些是 DSH 的能力缺口、哪些是本仓的设计缺口，先改哪个？ | 5 份 | [pev-evidence-contract](../issues/2026-11-11-pev-evidence-contract.md)、[worker-topology-native](../issues/2026-11-11-worker-topology-native.md)、[run-goal-contract](../issues/2026-11-11-run-goal-contract.md) | 2026-11-11 |
| [2026-11-03-fresh-agent-cleanup-r3/](2026-11-03-fresh-agent-cleanup-r3/README.md) · 第七维大扫除 — 第三轮 fresh-agent 审计 | 本轮（第三轮）七维的真实分是多少、腐化落到了哪一层、哪些是孤立/老旧可安全清理的？ | 1 份 | [tests-directory-type-alignment](../issues/2026-11-03-tests-directory-type-alignment.md)、[pack-publish-and-market-index](../issues/2026-11-03-pack-publish-and-market-index.md)、[code-residue-duplicates-and-hub](../issues/2026-11-03-code-residue-duplicates-and-hub.md) | 2026-11-11 |
| [2026-11-12-simulation-preferences/](2026-11-12-simulation-preferences/README.md) · 推演偏好与做法 — 启动声明、默认与消费者 | 启动时哪些偏好/做法要声明；v1 最小集合、载体与消费者 | 5 份 | [run-settings](../issues/2026-11-12-run-settings.md)、[retire-new-case-form](../issues/2026-11-12-retire-new-case-form.md) | 2026-11-13 |

## 流程纪律对照（3）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-04-adr-thickness-and-guardrails/](2026-12-04-adr-thickness-and-guardrails/README.md) · ADR 厚实化与负向约束护栏：收归 `openspec/rejected/` 四格单权威、退役 `decisions.md`、事前防错 | 如何在不破坏单次阅读上限、也不制造双源维护的前提下，让架构负向约束与淘汰路线具备可读厚度，承接历史 153 条决策与归档 `design.md`，并让 `_backlog` 与 `openspec` 事前暴露并约束禁区？ | 4 份 | [openspec-rejected-and-retire-decisions](../issues/2026-12-04-openspec-rejected-and-retire-decisions.md)（已结） | 2026-12-04 |
| [2026-11-30-openspec-specs-truth-and-governance/](2026-11-30-openspec-specs-truth-and-governance/README.md) · OpenSpec 规格真相、DSH 智能体双面同步与存量重基线 | 如何结合 DSH 插件双面架构与 OpenSpec 2.1.1 原生机制，先建防线管住今后增量（代码+提示词同步、去 bugfix 污染、防噪声），再对存量 327 条 openspec/specs 做受控重基线？ | 2 份 | [control-plane-and-catalog](../issues/2026-11-30-openspec-control-plane-and-catalog.md)、[anti-drift-and-conformance-gates](../issues/2026-11-30-openspec-anti-drift-and-conformance-gates.md)、[controlled-rebaseline](../issues/2026-11-30-openspec-specs-controlled-rebaseline.md)、[agent-surface-dual-track-sync](../issues/2026-11-30-agent-surface-spec-and-dual-track-sync.md)（均已结） | 2026-11-30 |
| [2026-11-13-notes-discipline-borrow/](2026-11-13-notes-discipline-borrow/README.md) · Notes 纪律对照：借到骨架，缺三条维护纪律 | DSH 的 notes 纪律，我们借鉴到哪一层、还缺哪几段、哪些不该照搬？ | 1 份 | [research-thread-closed-depth](../issues/2026-11-14-research-thread-closed-depth.md) | 2026-11-14 |

## 测试证据系统与完成标准（16）

| 题名 | 问题 | 材料 | 历史消费者 | 归档 |
|---|---|---|---|---|
| [2026-12-07-dsh-0-2-2-tooling-round2/](2026-12-07-dsh-0-2-2-tooling-round2/README.md) · DSH 0.2.2 测试、探针、日志与侦测手段第二轮查漏补缺 | 第一轮 DSH 0.2.2 侦测工具与探索式 QA 落地后，为何仍有 24 例 0.2.2 缺陷（BUG-618..BUG-641）逃逸，还有哪些 DSH `0.2.2-rc.5` 原生能力值得第二轮借鉴落地？ | 1 份 | [2026-12-07-dsh-0-2-2-tooling-round2-hardening](../issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md)（已结） | 2026-12-07 |
| [2026-12-07-dsh-0-2-2-tooling-and-observability/](2026-12-07-dsh-0-2-2-tooling-and-observability/README.md) · DSH v0.2.2-rc.5 测试、探针、检测、端到端与日志侦测能力盘点与借鉴评估 | 升级到 `vendor/dsh` `dsh-v0.2.2-rc.5` 后，DSH 侧有哪些测试、探针、静态检测、端到端与运行态侦测手段最值得零新依赖借鉴落地？ | 3 份 | [2026-12-07-dsh-0-2-2-detective-tooling-and-routes](../issues/2026-12-07-dsh-0-2-2-detective-tooling-and-routes.md)（已结） | 2026-12-07 |
| [2026-12-05-ui-ux-regression-prevention/](2026-12-05-ui-ux-regression-prevention/README.md) · UI/UX 变更后高频缺陷复发根因与长期防线体系 | 为什么在 `post-ux-escape-autopsy` 及其 3 张修复卡落地后，UI/UX 变动仍连续引发 Wave 3A/3B（`BUG-548..593`，45 张 P0/P1 UI/UX 缺陷）；如何从架构、真实 TS 契约、横向不变量矩阵与工具链闭环系统性防复发？ | 2 份 | [ui-real-seam-tooling-and-invariant-oracles](../issues/2026-12-05-ui-real-seam-tooling-and-invariant-oracles.md)、[client-viewmodel-and-session-mode-convergence](../issues/2026-12-05-client-viewmodel-and-session-mode-convergence.md)（均已结） | 2026-12-05 |
| [2026-12-05-post-ux-escape-autopsy/](2026-12-05-post-ux-escape-autopsy/README.md) · post-ux-escape-autopsy：UI/UX 大改与探索测试集中暴露 180+ 缺陷的结构盲区深度尸检与高复利止血蓝图 | 为什么在已有 23 道门禁、235 个测试套件、54/54 变异体与五轮预防研究之后，近期 UI/UX 变革与探索测试仍集中暴露 180+ 缺陷（含 13 个 P0）；根因在哪些结构盲区，今后测试与工程建设应如何调整以获得更高长期复利？ | 2 份 | [dsh-real-boundary](../issues/2026-12-05-dsh-real-boundary-and-ui-interaction-guards.md)、[new-file-coverage-cap](../issues/2026-12-05-new-file-coverage-cap-and-dual-track-conformance.md)、[ingest-real-corpus](../issues/2026-12-05-ingest-real-corpus-and-honest-guardrails.md)（均已结） | 2026-12-05 |
| [2026-12-02-prevention-odds/](2026-12-02-prevention-odds/README.md) · 预防的赔率：三条前置投入线，哪一笔能在下一波之前挡住家族复发 | PROB（探针）、测试资产、劳动纪律三条线上，哪些前置投入能用最小成本阻止缺陷家族复发；为什么前四轮五份预防研究之后，12-02 仍一次漏出 20 个？ | 3 份 | [defect-family-loop](../issues/2026-12-02-defect-family-loop.md)（已结） | 2026-12-03 |
| [2026-11-29-test-strategy-harness-and-agent-eval/](2026-11-29-test-strategy-harness-and-agent-eval/README.md) · 测试策略、Harness 抗熵与 DSH 原生 BizSim Agent 评测体系研究 | 对照 RE-01/RE-02/RE-04 与 vendor/dsh 原生能力，在首轮测试治理之后，本仓测试资产、防线闭环与 BizSim 多智能体本体评测还缺什么，如何以最薄的 DSH-native 方案分期落地？ | 2 份 | [escape-ledger-and-baseline-guard](../issues/2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard.md)、[dsh-native-agent-eval-mvp](../issues/2026-11-29-dsh-native-bizsim-agent-eval-mvp.md)、[rule-metabolism-and-backpressure](../issues/2026-11-29-harness-rule-metabolism-and-output-backpressure.md)（均已结） | 2026-11-29 |
| [2026-11-29-test-asset-rationality-and-dsh-native/](2026-11-29-test-asset-rationality-and-dsh-native/README.md) · 测试资产合理性实证审计与 DSH 原生测试基础设施接入 | 逐项质疑并实证试探本仓现有测试资产的合理性：哪些看似慢/重的测试其实不可替代、哪些真正该降级或重构，以及 vendor/dsh 全部 7 件原生测试工具箱中哪些值得直接复用、如何低成本接入？ | 3 份 | [test-coverage-single-pass-and-timer-hygiene](../issues/2026-11-29-test-coverage-single-pass-and-timer-hygiene.md)、[dsh-agent-loop-host-harness-and-mutant-blindspots](../issues/2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots.md)、[dsh-whole-client-test-harness](../issues/2026-11-29-dsh-whole-client-test-harness.md)、[e2e-demotion-and-fixture-cloning](../issues/2026-11-29-e2e-demotion-and-fixture-cloning.md)（均已结） | 2026-11-29 |
| [2026-11-21-e2e-quality/](2026-11-21-e2e-quality/README.md) · 端到端质量评估 — 四轮 E2E 观察：旅程、命令面与发现矩阵 | 预防性单一拥有者改造之后，端到端用户旅程能否比探索测试更有效地暴露近期改动引入的回归？ | 8 份 | [preventive-single-owners](../issues/2026-11-21-preventive-single-owners.md)（已结）；产出 BUG-184..225（均已修归档） | 2026-11-25 |
| [2026-11-23-preventive-coding-and-detection/](2026-11-23-preventive-coding-and-detection/README.md) · 后单一拥有者时代的源头预防编程与非 E2E 找 Bug 手段 | 单一拥有者落地后仍连续暴露 42 个缺陷（BUG-184..225）：代码实践还能怎样源头预防，E2E 之外还有哪些可自动化的找 Bug 手段？ | 5 份 | [domain-linter-and-chaos-matrix](../issues/2026-11-23-domain-linter-and-chaos-matrix.md)（已结）、[result-types-strict-null-and-reachability](../issues/2026-11-23-result-types-strict-null-and-reachability.md)（已结） | 2026-11-25 |
| [2026-11-21-preventive-quality/](2026-11-21-preventive-quality/README.md) · 预防性质量：从无尽探索补洞转向源头约束与跨消费者契约 | 为什么已有治理棘轮与产物文法后仍连续出现百余个探索缺陷？应从 DSH FAQ 29/30 与两兄弟仓借鉴什么，并在本仓哪些生产源头、跨消费者接缝和验证资产上做有界试点？ | 3 份 | [preventive-single-owners](../issues/2026-11-21-preventive-single-owners.md)、[keyless-llm-replay](../issues/2026-11-21-keyless-llm-replay.md) | 2026-11-21 |
| [2026-11-13-dsh-test-strategy/](2026-11-13-dsh-test-strategy/README.md) · DSH 测试策略对照：从"测试资产"到"证据系统" | 我们的测试资产为什么反复返工；DSH 那套"让绿有意义"的证据系统哪些该借、哪些不该抄、怎样分阶段落地？ | 2 份 | [test-evidence-shape](../issues/2026-11-13-test-evidence-shape.md)、[test-asset-naming](../issues/2026-11-13-test-asset-naming.md)、[bug-guard-loop](../issues/2026-11-13-bug-guard-loop.md) | 2026-11-13 |
| [2026-11-13-why-bugs-escape/](2026-11-13-why-bugs-escape/README.md) · 为什么"验收通过"的波次会漏出 22 个 bug：完成标准的替代品化 | 我们怎样在流程里把"完成"从"检查表绿了"改回"有人在真入口看到它工作"？ | 2 份 | [observable-done](../issues/2026-11-13-observable-done.md)、[landing-means-change](../issues/2026-11-13-landing-means-change.md)、[bug-guard-loop](../issues/2026-11-13-bug-guard-loop.md) | 2026-11-13 |
| [2026-11-14-artifact-grammar/](2026-11-14-artifact-grammar/README.md) · 测试资产缺的不是用例，是文法 | 为什么修复波之后仍能在文档/路径/身份边界上找到 bug？ | 3 份 | [artifact-grammar](../issues/2026-11-14-artifact-grammar.md) | 2026-11-14 |
| [2026-11-14-governance-ratchet/](2026-11-14-governance-ratchet/README.md) · 治理棘轮与产物底座：为什么 16 个门禁全绿仍能归档半截子实现 | 为什么 artifact-grammar 在门禁全绿下仍缩水穿透，宪章、流程与 Gate 该怎样换成不贴膏药的真棘轮 | 2 份 | [governance-and-grammar-ratchet](../issues/2026-11-14-governance-and-grammar-ratchet.md) | 2026-11-16 |
| [2026-11-15-subdir-vocabulary/](2026-11-15-subdir-vocabulary/README.md) · 源码树与测试树的分组词汇 | 源码树与测试树应各自拆出哪些子目录、按什么轴切，才能让同一个概念在两棵树里同名，并让「按名字找东西」这条路可被一条守卫检验？ | 2 份 | [lib-group-vocabulary](../issues/2026-11-15-lib-group-vocabulary.md)；下游 [test-tree-carrier-migration](../../issues/2026-11-15-test-tree-carrier-migration.md)（仅阶段 3，已被取代） | 2026-11-16 |
| [2026-11-15-test-tree-carrier-mirror/](2026-11-15-test-tree-carrier-mirror/README.md) · 测试树与源码树如何对应 | 测试子目录应如何与源码 carrier 对应，才能在红灯、模块名或动词名处一次找到证明它的文件？ | 2 份 | [test-tree-carrier-migration](../../issues/2026-11-15-test-tree-carrier-migration.md)（仍活跃：阶段 0–2 待落地） | 2026-11-16 |
| [2026-12-09-kickoff-roadmap-ux/](2026-12-09-kickoff-roadmap-ux/README.md) · 丢进 BP 后不知所措：先交底再动手 | 用户把 BP 丢进去后为什么不知所措？能否不大改现有 UI，只靠「先交底、再动手」的对话脚本加最小的路标/文案对齐，把推演全程变得可预期？ | 3 份 | [kickoff-briefing-and-stage-spine](../issues/2026-12-09-kickoff-briefing-and-stage-spine.md)（已结）、[BUG-710](../../bugs/BUG-710-lead-reads-cli-source-for-decision-json.md)（调查中） | 2026-12-09 |

## 维护

- 新归档只用题名目录形态；本页一题一行，逐文件清单住在题名页。
- 本页是导航，不是权威；结论、证据边界与未完成项住在各材料里。
