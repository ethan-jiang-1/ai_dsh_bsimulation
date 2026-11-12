---
status: 已结
opened: 2026-11-12
type: Feature
review: user
reviewed: 2026-11-12
reviewer: human:bowhead
review_note: Live H0->create->bind on case-east-china-dc (session_id, workingDirectory, cwdMismatch false); settings page live zh/en; custom pace and post-create immutability not live.
---

# Issue: 推演设置：右栏设置页 + 自动档位 + H0 确认后建案

## 问题与期望结果

今天每次起一个新推演，「这次怎么跑」这件事没有家：

- `run_type` 在 `bsim init` 写死，之后没有命令能改；新推演表单把它藏在「高级」勾选框后面，
  而 `intake` 技能又让 Lead 在 H0「选」它——入口不敢选，H0 假装能选。
- BP 和问题被塞进「新建推演」表单，和「怎么跑」混在一起；用户看到的是一张要填的表，
  不是一次对话。
- H0 卡要问九样东西（run type、问题、五段 frame 摘要、时间窗与风险偏好、输出格式、研究预览、
  BP 摘要、top gaps、候选授权）；其中 `output format` 与全局 `horizon` 问完没有落点。
- 语言是表单里的一个 select；用户多做一个决定，而这个决定其实可以跟随界面。
- frame 里的 `DP-*` 混装案例取舍、跨案例倾向和分析结论；风险姿态只有自由文本，没有下游读者。

期望结果：

1. **BP / 方案 / 问题回到对话**，不进设置。用户在新会话里贴 BP（或拖文件），系统先读，
   再和用户确认要决定什么。
2. **输入框旁一个「设置 · 自动」按钮**，点开**右栏「推演设置」页**（不是弹窗、不是浮层），
   和 `BizSim` / `案件` / `过程` 同一套右栏习惯。
3. 设置页只放三样：**档位**（自动 / 快 / 中速 / 慢 / 自定义）、**证据**、**交付**。
   每个都是「智能默认 + 少量选项 + 自由输入」；档位默认「自动」，由系统读 BP 后判断。
4. **H0 在对话里**：系统给出提炼后的问题 + 「自动 → 中速」的解析与理由；用户「对，开始 / 停」，
   或在输入行说「改快」/写要求。**确认后才创建案件**；点「停」什么都不留下。
5. **数据只落两处**：`run_type`（创建时写 state）、`frame/GOAL.md` 的 `## Run posture`
   （family / evidence / output / source / note）。不加 state 字段，不建 `startup.json`。
6. **界面文案 zh + en 同一套键**，无硬编码中文；**不设语言选择**，交付语言跟随界面。
7. 不做活覆盖、不做跨案例 profile、不做方法目录——都留给后续触发器。

## 当前情况

- 研究线程：[simulation-preferences](../research/2026-11-12-simulation-preferences/README.md)；
  现行草图：[v6 全流程](../research/2026-11-12-simulation-preferences/2026-11-12-flow-v6.svg)；
  输入规则：[输入控件合同](../research/2026-11-12-simulation-preferences/2026-11-12-input-contract.md)。
- **run_type 写一次**：`newState` 在 init 写（`state.mjs:85`），决策类型表没有它
  （`ledger.mjs:49`），`rerun` 只回 `basis` 不改它；表单把它放在 `advanced` 之后
  （`client.js:1765`），默认 `decision_review`（`new-case.mjs:41`）。
- **H0 问九项**：`intake/SKILL.md:27-31`；`output format` 全仓只有这一处出现；
  全局 `horizon` 只有 `SM` 表每行的列。
- **入口字段会丢**：新推演表单的「材料敏感度」只做前端拦截，不进 `createCase` / state
  （`client.js:1648,1676-1680`）；`question` 也有过丢失病史。
- **frame 无 posture、无 digest**：`frame` gate 只查五段标题与 `SM/FC/DP` 表
  （`frame.mjs:60-67`）；`DP-*` 表可选，且不区分取舍/倾向/判断。
- **真实案例已经证明「一套做法」绷不住**：DC 选址（`runs/case-dc-site-east-china-2026`）
  驱动全在 `cost`，公式手写；海泰（`runs/case-haitai-2`）风险姿态是「对人保守、对钱平衡」，
  带推导。两者都把方法差异写进了散文，不可复用、不可校验。
- **同日三案**：`case-haitai-ai-cost` / `case-haitai-lead` / `case-haitai-2` 用同一份 30 KB BP
  连开三个 case，`DP-*` 每次重写 4 / 5 / 6 行——接近 T-010 的触发器。

## 未决问题

1. **已决（D119，2026-11-12）**：创建顺序改成「H0 确认后建」，机制用结构化数据——
   Lead 用 `bsim init` 建案、`bsim session` 记录 `$DSH_SESSION_ID`；客户端在 `cases`
   响应里找到 `state.session_id` 等于本会话、且尚未绑定的 run，再调
   `/bizsim/session/enter`。不新增 state 字段，不解析选项 label。
2. **已决**：设置草稿随**第一条消息的可见前缀**带给 Lead（如「推演设置：自动 / 自动 /
   自动」），不新增存储；change 2 可先用打字验证，change 3 由设置页生成。
3. **posture 的版本边界**：新表只对新 run 生效（schema 11），还是 gate 仅在表存在时校验？
   前者诚实但要多一次 schema bump；后者轻但老 run 不受约束。
4. **证据 / 交付 v1 做到哪**：先做「自动 + 2–3 个选项 + 自定义」的只读摘要行，
   还是完整展开？推荐 v1 完整做，因为设置页已经有位置。
5. **语言**：交付语言 = 创建时的界面 locale；要英文简报就先切界面再建案。
   是否接受这个约束，还是另开一个高级覆盖？

## 下一步

1. `run-posture-contract` 已归档（2026-11-12）。
2. `pnpm openspec:new run-start-at-h0 --issue 2026-11-12-run-settings --this-change 2/3`：
   protected，按 D119 落创建顺序与 session binding。
3. 最后 `run-settings-surface`：右栏设置页与双语。
4. 视觉证据：设置页 zh / en 各一张；H0 卡 zh / en 各一张；真页面截图，不用草图代替。

## 方案与取舍

**S1（采用）· BP 从对话进来 + 右栏设置页 + posture 落 frame**

- BP / 方案 / 问题在对话里；设置是右栏一页；H0 解析「自动」并确认；确认后建案。
- 数据：`run_type` + `frame/GOAL.md` 的 posture 表；不加 state 字段、不建新文件。
- 收益：灵活度（三档 + 自动 + 自定义）在，用户不用做智力题；与 DSH 右栏习惯一致；
  case 可 `export/import`，posture 随 case 走。

**S2 · 保留表单先建，把设置放进表单**

- 否决。BP 是材料，不是设置；「自动」需要读 BP，表单先建时读不到；`run_type` 写死后
  H0 也改不了。

**S3 · DSH settings / profile patch**

- 否决。profile 是部署级，不是「这次怎么跑」；BizSim 没有 Config schema；跨项目会串味。

**S4 · 只给自由文本框**

- 否决。没有默认、没有选项，用户不知道该写什么；违反「智能默认 + 选项 + 自由输入」合同。

**关键取舍**

- **为什么是右栏而不是弹窗/浮层**：DSH 的右栏页签就是设置与结果的家；同一个面切换，
  用户不用记两个地方。cockpit 只读合同也因此不被破坏（设置页是独立页，不是简报的写入面）。
- **为什么确认后才建案**：「自动」要读 BP；建案是人的确认，不是表单提交的副作用；
  「停」必须什么都不留下。
- **为什么不要语言选择**：语言跟随界面，少一个决定；中英是构建要求（zh + en 同键），
  不是用户偏好。
- **为什么不做活覆盖**：case 可移植，同一 case 同一程序（D77）；活默认会让已冻结的 case 漂移。
- **为什么不做跨案例 profile**：T-010 的触发器还没到「用户 ≥3 次重复同一处编辑」的定性；
  本卡先证单案例的「声明 → 冻结 → 消费者」。

## 验收标准

> 每条都要有实跑证据（命令输出 / 真页面截图 / spec 名），不接受「看起来对」。

**A. 启动与 H0**

- A1：新会话里贴 BP，H0 确认前 `<workspace>/runs/` 下没有新 case 目录。
- A2：H0 消息给出提炼后的问题、解析后的档位（「自动 → 中速」）、证据与交付；理由一句话。
- A3：点「对，开始」后创建 case，`state.run_type` 等于解析值；点「停」不创建任何目录。
- A4：自定义输入「两天内要结果」被映射到快/中速并复述；映射不了时给两个最近选项或标缺口。
- A5：创建后档位只读；再说「改快」时，回答是「要换档位请新建案件」，不改 state。

**B. 右栏设置页**

- B1：输入框旁「设置 · 自动」按钮存在；点击打开右栏「推演设置」页，**不是弹窗、不是浮层**。
- B2：页内有档位（自动/快/中速/慢/自定义）、证据、交付；默认分别为自动/自动/自动；
  选「自定义」才出现输入框。
- B3：改一个值后按钮文案跟着变（`设置 · 快`）；H0 使用新值。
- B4：页内没有语言选择；交付语言跟随界面（zh 界面 → 中文简报）。
- B5：H0 之后设置页只读；cockpit 简报仍只读，不加写入面。

**C. 数据**

- C1：`frame/GOAL.md` 有 `## Run posture` 四列表；`frame` gate 校验枚举与
  `source: derived` 的 note。
- C2：不加 `state.json` 字段；posture 随 `export/import` 保留；老 run 无 posture 仍绿。
- C3：`CURRENT.md` 有一行 posture 摘要（可派生，不是第二家）。

**D. 中英**

- D1：所有客户端文案在 typed 字典内成对出现（zh + en），zh 外无 CJK 字面量；
  `tests/contracts/cockpit-client.test.mjs` 通过。
- D2：设置页与 H0 卡 zh / en 各一张真页面截图。

**E. 门禁**

- E1：`frame` gate 的红/绿负例（缺表、未知枚举、derived 无 note）；
  posture 解析/digest 的 keyless 测试；cockpit-client 双语测试。
- E2：`pnpm verify:fast`、`pnpm test`、`pnpm openspec:check` 全绿。
- E3：真页面证据：设置页、H0 卡、简报三处；不用草图充当交付证据。

## 验收证据（2026-11-12）

- 设置页真页面：`runtime/reports/ux/settings-live-zh.png`、`.../settings-live-en.png`
  （dev GUI，composer「设置 / Settings」→ 右栏「推演设置 / Run settings」；三组、默认 auto、无语言）。
- **H0 → 建案 → 绑定（live）**：会话 workspace `/private/tmp/bizsim-operator-project`；贴 BP 后
  Lead 加载 `start`，不动既有 `case-operator-1`，H0 给出 `自动 → 中速` 与理由；点
  `确认，按现有信息推演` + `提交` 后创建 `runs/case-east-china-dc`。
  - `run_type: stress_test`；`run_schema_version: 11`；
    `session_id: session-3d592537-a5eb-48e1-be63-fd27307f5f5b`；`phase: simulated`。
  - `bsim trace --json`：`cwd` = 项目 workspace，`workingDirectory` = 该 run，
    `cwdMismatch: false`——客户端绑定成立。
  - `## Run posture`：`operational-feasibility | derived | 交付可行性理由`、
    `bp_only | declared`、`brief | declared`。
- 数据路径：`run settings default to auto and persist a custom pace`（cockpit-cases，10 例通过）；
  `/bizsim/run-settings` 只写 `<workspace>/runs/_run-settings.json`。
- 未 live 验证：自定义档位的映射、创建后不可改档、完整跑到 FINAL/publish。
- 环境说明：本机 `workspace-write` 沙箱起不来，dev GUI 用了
  `dev/overlays/dev-fullaccess.yml`；这是 dev-only overlay，fixture BP，不作为产品证据。

## Change map

- change_count: N
- changes: `run-posture-contract`, `run-start-at-h0`, `run-settings-surface`
- why_this_many: 三个独立落地边界，读代码后拆开：`run-posture-contract` 是 frame 的声明与 gate（run-protocol + cockpit，contract）；`run-start-at-h0` 是创建顺序与 session binding（protected，单独审批）；`run-settings-surface` 是右栏设置页与双语（cockpit）。合同先落，创建顺序后落，设置页最后落。
- not_split_because: 不按文件/层拆。三块的责任不同：合同（什么算合法声明）、顺序（何时建案、谁绑定）、界面（在哪选）。把创建顺序并进合同，会让一个 protected 的架构改动拖住一个可独立验收的合同；把设置页提前，会得到一个没人消费的草稿。
- landing_order: `run-posture-contract` → `run-start-at-h0` → `run-settings-surface`

## 落地关联

- change: `run-posture-contract` (archived 2026-11-12)
- change: `run-start-at-h0` (archived 2026-11-12)
- change: `run-settings-surface` (archived 2026-11-12)
