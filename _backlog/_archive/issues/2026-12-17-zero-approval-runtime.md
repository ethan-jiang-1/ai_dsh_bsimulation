---
status: 已结
opened: 2026-12-17
type: Task
review: user
reviewed: 2026-12-17
reviewer: human:bowhead
review_note: Owner reviewed the evidence and instructed archive/close on 2026-12-17; requested early detection in policy. Independent subagent review PASS after fixes. Protected change: owner review. AC1: CHARTER.md §17 and checks/gates/host-boundary.ts; AC2: openspec/policies/zero-approval-runtime.md; AC3: AGENTS.md and docs/engineering/dev-environment.md; AC4: tests/checks/gates/repo-gates.test.ts :: host-boundary gate catches an approval-reliant carrier through the zero-approval scan; AC5: probes/e2e/session.ts and tests/lib/evidence/session-log.spec.ts and runtime/e2e/report.json; AC6: docs/reference/spec-trace.md and openspec/specs/platform/host-boundary/spec.md
---

# Issue: 铁律：启动到运行态全程零授权卡片

## 问题与期望结果

BizSim 驱动的任何一步，只要触发 DSH host 的授权卡片（approval card），就以一张英文弹窗打断用户。开发期屡次撞到（`plugin_manager` 连读操作都要求 `danger-full-access`、workspace 外写、沙箱升级）；产品期更不可接受：pack 已隐藏 `ui-permission` 设置面，用户没有自救入口，卡片即死局——用户会慌、流程会断、信任会损。

期望结果（铁律）：BizSim 驱动的一切路径——开发期启动/重启与 agent 操作、产品安装后的启动激活、产品运行态（Lead 会话、`bsim` CLI、cockpit client、presets/skills/scaffold 指引）——在 DSH 默认文件策略（`workspace-write`、approval=ask）下，**不向用户提交任何授权卡片**。实现机理是结构性收敛：一切读写与命令限定在绑定 workspace 与隔离 home 内；任何"需要越界才能完成"的设计本身就是违例，要改设计，不是要授权。某步会触发审批时，正确动作是停下、改走 workspace 内路径或 wrapper，**永远不是让用户去点同意**。

极端情况阀门（owner 决议 2026-12-17；用户授权代办："我只是要求那个用户体验那块……极端情况还是容许要求用户授权的"）：铁律约束的是**被设计的路径**；不可预见的主机/OS 现实（如沙箱机制不可用、确需特权的修复）允许向用户要授权，但必须——①在**对话里**问、双语、讲清原因与后果，而不是让英文卡片成为第一接触面；②是**被点名的极端情形**，不是"需要就问"的通配；③每次出现都**留痕并代谢**（记录 + 把该路径改回零卡片）；④**永不作为设计步骤**写进任何产品载体。反复出现的"极端情况"是设计缺陷，不是常设通道。

## 当前情况

已有的窄口径与部件：

- [AGENTS.md](../../AGENTS.md) `Zero-approval launch`——只覆盖 dev GUI 启动/重启、只点名 `plugin_manager`；运行态无对应铁律。
- [dev-environment.md](../../docs/engineering/dev-environment.md) 启动协议已固化"会审批的步骤改走 wrapper"，并有权限模式表（`workspace-write` 越界写会 ask）；本机 dev 持久化 `danger-full-access` 是 macOS 嵌套 seatbelt 不可用的 dev-only 工件（P6，非产品证据）。
- 传感器已存在：`packages/bizsim-pack/src/lib/session-log.ts` 统计 permission 事件（`/approval|permission/` → `counts.permissions`）；`src/lib/trace.ts` 摘要打印 `permission events: N`。
- 静态扫描先例：`checks/gates/host-boundary.ts` 已对 pack 代码做 AST 违禁面扫描并进 `pnpm verify`。
- 产品内 HITL 与 host 卡片的区分已有实践：`src/hitl/egress.ts`、`basis_authorize`/`research_approve` 决策链、双语 dictionaries（`hitl.*`）。

缺口：

1. 无覆盖"启动 + 运行态"的产品级不变量；现有规则靠人记，故"时不时撞到"。
2. 无以"零 `approval/asked` 卡片"为断言的自动检测；传感器有了，断言没有。
3. 规则散布在 AGENTS 与 dev-environment 两处且口径不同，§8"一条规则不重复载体"的风险在积聚。

## 未决问题

无阻塞性未决。原四个开放点已由 owner 决议（2026-12-17，用户授权代办）：

1. 静态违禁模式清单与豁免表——落地任务，在 change design 定稿，不阻塞本卡。
2. 动态断言宿主——**已决**：只挂 e2e turn probe（`approval/asked` 断言）；release smoke keyless 启动无会话事件，不挂（design 记）。早识别要求已写进 policy。
3. 是否升 blocking `pnpm verify` gate——**已决**：静态 gate 进 verify（文本扫描，便宜）；动态断言留 probe/smoke，观察逃逸率后再议升级。
4. 是否新增 R-NNN——**已决**：不新增，由 policy anti-pattern 承载；半年内若再见重提动议，按 admission 三测升 `rejected/platform.md`。

## 下一步

1. ~~用户审卡~~ → 用户授权 owner 代办（2026-12-17："你是这个项目的owner，你来决定吧"），卡随阀门条款直接进 `待落地`。
2. `pnpm openspec:new zero-approval-runtime --issue 2026-12-17-zero-approval-runtime --domain platform`（host-boundary delta 与 repo 侧 gate/probe 同 change）。
3. 落地顺序：CHARTER 条目 → policy → AGENTS/dev-env 路由 → 静态 gate + negative test → 动态断言（smoke/probe）→ spec delta + spec-trace 行。
4. 审查注意：本卡落地触碰 `CHARTER.md` 且 change 为 `class: protected`，closeout 需 `review: user`（reviewer `human:<name>`），不能只用 subagent review；用户已在对话中审阅证据并要求归档，授权与反馈（早识别、早想变通）记入 review_note/proposal。

## 方案与取舍

落点推敲（单一家庭 + 路由）：

- **CHARTER 新增一条不变量（铁律的家）**，四件套——
  Invariant：上述铁律，含"默认 `workspace-write` 口径""产品内 HITL 不在禁令内""极端情况阀门（点名、对话内双语问、留痕代谢、永不设计化）"三个限定；
  Owner：`openspec/policies/zero-approval-runtime.md`（边界与豁免）+ host-boundary spec（运行态行为面）；
  Detector：静态 gate 进 `pnpm verify` + 动态"`approval/asked` 卡片 = 0"断言；
  Anti-pattern：运行态调 `plugin_manager`；文案指引用户切 `danger-full-access`/`auto-approval`；workspace 外写；以"让用户点同意"作 workaround；反复出现却从不代谢的"极端情况"。
  - 备选"只写 policy 不进 CHARTER"：拒——铁律需要 invariant + detector 地位，CHARTER 才是不变量索引。
  - 备选"只改 AGENTS.md 规则"：拒——无 detector、无 admission，历史证明靠人记必再撞。
  - 备选"塞进 distribution/contract"：拒——交付文档不是不变量载体。
- **`openspec/policies/zero-approval-runtime.md`（边界与豁免层，先例 human-decision-boundaries）**，承载：
  ①什么算 host 授权卡片（ask 类审批事件）；
  ②与产品内 HITL 的边界——`basis_authorize`/`research_approve`/H0-H2/`ask_user_question` 是产品发起、双语、受控的业务决策，不在禁令内（消灭的是 harness 意外弹的英文卡，不是产品的治理式问人）；
  ③极端情况阀门——点名情形、对话内双语问、留痕代谢、永不设计化；
  ④开发期豁免清单（vendor bump、`~/.dsh`、3080——走对话内中文显式问人，且永不出现在产品路径）；
  ⑤dev 持久化 `danger-full-access` 的定位（本机 dev-only P6 工件；产品口径是默认模式零卡片，禁止任何"让用户切模式"的建议）；
  ⑥静态/动态检测定义与豁免表。
- **AGENTS.md 路由化**：`Zero-approval launch` 扩为一行覆盖启动 + 运行态的路由（指向 CHARTER 条目与 dev-environment 锚点），不复制正文；`Isolated dev home` 等相邻规则保持不动（各自事实不同）。
- **dev-environment.md**：启动协议节加一句运行态对应面与阀门的指针。
- **Detector（静态）**：`checks/gates/zero-approval.ts` 扫 pack 载体（代码 + presets/skills/scaffold 文案 + 安装/运行文档）中的"指引触发审批"面；由 `host-boundary` gate 调用（`pnpm verify`）；negative test 在 `tests/checks/gates/`（CHARTER §3：gate 必须能红）。
- **Detector（动态）**：启动 bizsim profile + 脚本化最小运行，读会话 summary 断言 `counts.approvalAsks === 0`（只数 host 审计事件 `approval/asked`，不数 `permission/preset`/`approval/policy` 策略开关）；挂在 `probes/e2e/session.ts` 已有 summarizeSessionLog 的一回合真实运行上，`report.json` 为工件；先 probe 观察，后评估升 blocking。
- **spec**：`openspec/specs/platform/host-boundary/spec.md` 增 requirement（启动 + 运行态零 approval/permission 事件），`docs/reference/spec-trace.md` 加行指向公共检测面。

R/T 排查记录：

- `openspec/rejected/` 各域排查：无 host 授权卡片相邻的 Active R。R-029（未批准的 web 抓取）是产品内研究审批，非 host 卡片，不冲突；repo.md 无相邻。
- `openspec/triggers.md`：T-032（HITL 存储硬化，产品 HITL 方向，互补不冲突）、T-035（trajectory smell：reads outside the case——行为面相邻，可共享会话证据源，非同一决策）、T-030（host ask 超时钳制，产品 ask 面）。均不覆盖本卡主张。
- 是否新增 R-NNN：不（未决 4 已决）。

## 验收标准

- AC1: CHARTER 新不变量条目四件套完整（含阀门限定），Detector 指向真实存在且已接入 verify/release 管线的检查。
- AC2: `openspec/policies/zero-approval-runtime.md` 落位并被 CHARTER §17 与 AGENTS.md 路由索引（无孤儿 policy），含 HITL 边界、极端情况阀门、开发期豁免、dev-fullaccess 定位四节。
- AC3: AGENTS.md 零授权规则覆盖启动 + 运行态且为路由行（无正文复制，dup/doc-contract 过）；dev-environment.md 有运行态与阀门指针。
- AC4: 静态 gate 进 `pnpm verify` 并有 negative test 证明会红（红例在 tests/）。
- AC5: 动态断言（release smoke 和/或 probe）在真实启动 + 最小运行上断言会话 `approvalAsks: 0`（即无 `approval/asked` 卡片事件），并产出报告工件。
- AC6: host-boundary spec 增运行态零授权 requirement，spec-trace 行指向公共检测面（`pnpm openspec:check` 过）。

## Change map

- change_count: 1
- changes: zero-approval-runtime
- why_this_many: 原则声明与检测是同一能力边界——没有检测的原则不可验收，没有原则的检测无主张；拆开会出现"有牙无嘴 / 有嘴无牙"的中间态。
- not_split_because: 上述单一理由；repo 侧 gate 与 platform 侧 spec delta 由同一 change 承载（先例：host-boundary spec 与 `checks/gates/host-boundary.ts` 配对）。
- landing_order: 单 change 一波。

## 落地关联

- change: `zero-approval-runtime` (archived 2026-12-17)
