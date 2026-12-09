---
status: 已结
opened: 2026-12-09
type: Feature
review: agent
reviewed: 2026-12-09
reviewer: subagent:7ba4686d-aaa5-4881-81c4-18740c336dd8
review_note: Independent read-only reviewer verdict pass-with-fixes; M1-M5 fixed in 11d9b152. AC1: tests/contracts/kickoff-briefing.spec.ts (carrier-level only; live n>=3 trajectories uncollected). AC2: tests/contracts/kickoff-briefing.spec.ts findings-before-card + plain H0 header. AC3: tests/contracts/stage-spine.spec.ts dictionary one-word-one-meaning + kickoff-briefing.spec.ts bans 基座 (narrowed: terms gate untouched). AC4: tests/contracts/stage-spine.spec.ts full phase mapping + cockpit-client-surfaces.spec.ts dock tags. AC5: probes/analyze/surface-audit.ts R-015 resident ceilings unchanged, on-demand ceilings raised and recorded. AC6: git diff has no new slot/route/component/state file, vendor/dsh untouched. AC7: tests/contracts/kickoff-briefing.spec.ts n/5 phase-brief header. Triggers scanned, none fire (T-028 needs a minor release; this is untagged 0.6.1). Not collected: live probe:trajectory n>=3, real-browser observation. No tag, no push.
---

# Issue: 先交底再动手：开场交底话术 + 五段路标对齐

> 来源研究：[2026-12-09-kickoff-roadmap-ux](../research/2026-12-09-kickoff-roadmap-ux/kickoff-roadmap-ux.md)（根因诊断、备选取舍）与
> [live-session-autopsy](../research/2026-12-09-kickoff-roadmap-ux/2026-12-09-live-session-autopsy.md)（一次真实会话前 34 分钟的时间线）。
> 体验原型：`../research/2026-12-09-kickoff-roadmap-ux/ux/index.html`（只用于对比，不是产品样式）。

## 问题与期望结果

用户把 BP 丢进来后「不知所措」：没有开场交底，不知道要分几步、何时轮到自己；先被要求拍板、后才看到依据；
同一概念有三个词（推演依据 / 基准 / 基座），进度有三套说法；内部词（文件名、技能名、哈希、`H0`）在建案前泄漏。
前 21 轮 UI/UX 迭代都在打磨界面，没有一轮处理 Lead 在对话里怎么说话。

期望结果（**不新增面、不改阶段机/门禁/HITL 次数**）：

1. Lead 在第一张决策卡之前，用不超过 12 行讲清：要拍板的问题、先发现了什么、五段路线、哪几步需要用户。
2. 全程只有一套五段说法——确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付（英文 Frame · Basis · Simulate · Review · Decide）。
3. 输入框上方的进度条显示这五段，并永远能回答「现在要不要我」。
4. UI 与 Lead 对 Basis 只用术语表的「推演依据」，不再出现「基准 / 基座」指代它。

## 当前情况

- `scaffold/templates/run/reference/COMMUNICATION.md` 只有 语言/阶段简报/决策卡/异常/收尾；2026-10-28 executive-ux 设计过的「开场」一段落地时丢失。
- `presets/lead/skills/start/SKILL.md` 在 H0 前没有任何措辞约束（`COMMUNICATION` 只在建案后才被读）。
- `LiveStepStrip`（`src/client/contract/primitives.tsx`）按产物文件显示 基准·情景·评估·评审·验证；过程页按 8 阶段状态机。
- 词典 `step.basis` / `phase.basis` / `hitl.basis_authorize` 写「基准」，与 `docs/glossary.md` 的「推演依据」冲突。
- Lead 常驻 patch 5,913 B，R-015 上限 6,200 B。

## 未决问题

研究 §9 的三问用户尚未逐条答复；用户委托 agent 立卡并自主推进，下列取舍按研究推荐默认采用，用户可随时推翻：

- 五段名采用研究 §3 的名字，英文 Frame · Basis · Simulate · Review · Decide。
- A 与 B 同卡两变更：A 先落（零 UI），B 后落。
- 「Lead 翻自家 CLI 源码找 `DECISION.json` 字段」不在本卡，另开 bug 卡调查。
- 模型是否真的照做（A 是提示词）依赖真实运行；本卡只能静态证明载体，**活体 n≥3 轨迹验收为未采集**，见 AC1。

## 下一步

定性为 `待落地` 后：`openspec:new kickoff-briefing-script` → 落地 → 归档前不关卡；再 `openspec:new stage-spine-copy`；两变更归档后关卡。

## 方案与取舍

选 **A（Lead 话术载体）+ B（进度条与词典对齐）**，两件事各自有可观察断言，因此是两个变更（独立能力、可独立落地）。

禁区核对（`pnpm openspec:rejected --domain agent|cockpit`）与挂起条件（`openspec/triggers.md`）：

- R-015：persona 只加一句指针，正文进 `start` 技能与 `COMMUNICATION.md`，常驻 patch 保持 ≤ 6,200 B。
- R-017：不合并 H1/H2、不改卡的数量与顺序——只把次数**预告**出来。
- R-014/R-016：不动 worker 工具面，不给 `ask_user_question` 加 timeout。
- R-038/R-042：不接管输入框、不写死中英文案；B 走词典且 zh/en 成对。
- R-018：不翻译结构化标题/ID；不手写影子命令清单。
- T-012/T-014（每回合刷新罗盘/案件地图）未触发：本方案不需要新增常驻注入。

已评估并放弃（详见研究 §4）：
- C DSH 原生 plan mode：自动进入需宿主新行为，`ui-plan` 已禁用，且与 H0 卡形成两次审批，决定必须经 `bsim decide`。
- D 新「路线图卡」组件：建案前无投影可读，需要新数据通道/状态，违背「不加面、单一写者」。
- E 再做 UI v9：证据显示问题在脚本不在界面。

`protected` 判定：不触及状态语义、人类决策、FINAL 溯源、身份/摘要版本、vendor 边界——两变更均为 `contract`。
A 触及 `protocol` seam（Lead skill + 沟通协议），关卡需 `review: user` 或独立 `reviewer: subagent:<id>`。

## 验收标准

- AC1 开场交底（载体级）：`start` 技能与 `COMMUNICATION.md` 规定「第一张卡之前的开场交底」固定形状（≤12 行、五段、标注需要用户的步骤），并把 H0 前禁用词清单（`CURRENT.md`、技能名、`schema`、哈希、`fixture`、`H0/H1/H2`、`PEV`、`gate`、「基座」）写入；由 keyless 契约测试断言，中英同形。**活体 n≥3 真实运行的轨迹通过率：未采集**，需要已登录模型，不由本卡声称。
- AC2 先依据后拍板：`start` 技能要求有快速发现时先展示、再弹 H0 卡；卡头用人话（确认问题/推演深度/证据范围），不写 `H0`；由契约测试断言载体文字。
- AC3 一词一义：客户端词典契约测试断言 Basis 词条（`step.basis`、`phase.basis`、`hitl.basis_authorize`）zh 用「依据」、不用「基准」，且 zh/en 成对；载体契约测试（变更 A）断言 `start` 技能禁用「基座」。`terms` 门禁与 `checks/gates/` 不改（门禁只扫 Markdown，改它会触及 gate seam；「基准」在决策台里另有「基准情景」的正当含义，不能按字面全禁）。
- AC4 进度条：keyless spec 覆盖「`run.phase` × 过程步骤状态 → 五段」全表，快速复核把「专家会审」标不适用；并覆盖「有待决 HITL → 人话标签」「无待决 → 推演中 · 暂不需要你」。
- AC5 预算：R-015 字节预算（lead ≤ 6,200 B、总 ≤ 16,500 B、skill 目录 ≤ 2,200 B）保持，现有预算测试绿。
- AC6 不加面：diff 不含新 slot 注册、新路由、新组件文件、新状态文件；`vendor/dsh` 零改动。
- AC7 阶段简报抬头：`COMMUNICATION.md` §2 抬头为「第 n/5 步 · <五段名>完成」，英文同形，既有五行阶段简报契约测试保持绿。

## Change map
- change_count: 2
- changes: kickoff-briefing-script, stage-spine-copy
- why_this_many: 两条独立能力契约——`agent/orchestration`（Lead 话术/技能载体）与 `cockpit/ui`（进度条映射与词典），各有自己的 delta 与验收，B 不依赖 A 即可落地并验证。
- not_split_because: 不按文件/层拆；A 内的 start 技能、COMMUNICATION、preset 指针同属一条「开场交底」行为；B 内的五段映射、待决提示、词典同属一条「路标」行为。
- landing_order: kickoff-briefing-script → stage-spine-copy

## 落地关联

- change: `kickoff-briefing-script` (archived 2026-12-09)
- change: `stage-spine-copy` (archived 2026-12-09)
