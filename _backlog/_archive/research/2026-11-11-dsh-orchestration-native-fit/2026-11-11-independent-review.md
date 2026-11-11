---
topic: dsh-orchestration-native-fit
intent: 记录一次独立复核对主材料四条断言的确认/修正，以及它补出的 G7–G9；防止研究只由作者自证。
---

# 独立复核 — 编排缺口（2026-11-11）

- 复核者：fresh-context subagent（只读；未改文件）。
- 输入：DSH digest、`vendor/dsh` 源码、pack presets/skills/gates、`runtime/harness-home/sessions` 的真实日志。
- 结论：F1、F2、F4 确认；F3 部分确认，主材料的「deadlock」表述被修正为「双 writer 的 CAS 竞态」。补出 G7（派工双 writer）、G8（validator parent 未指定）、G9（allowlist 反向）。

## 1. 四条断言的裁决

| # | 断言 | 裁决 | 关键证据 |
|---|---|---|---|
| F1 | team 成员加入 Lead 组合 | **确认** | `spawn_teammate` 只有 name/description/prompt/context（`tool-agent-team/src/index.ts:193-204`）；请求类型无 preset/persona/toolFilter（`agent-team/src/types.ts:165-172`）；`roster.ts:264-274` 不带 preset；三个 child header `agentPreset:"lead"`、depth 1、26 工具与 Lead 相同、system 开头是 Lead persona |
| F2 | panelist/validator preset 可选 → 独立性只在文本 | **确认** | Lead 行有 `allowedAgentPresets` 无 `agentPreset`（`presets/lead/preset.patch.yml:61-71`）；`resolve()` 省略返回 `undefined`（`preset-selection.ts:89-95`）；`undefined` → `composeFrom(parent)`（`child-agent.ts:200`）；`simulate:27` 钉 validator，`:33-36` 不钉 panelist；`runtime/` 10 个 header 全是 `lead` |
| F3 | `simulate` 顺序会让照文档执行者 deadlock | **部分** | 机制对（`tool-agent-team/src/index.ts:41,45,251`），但 observed run **没有按 skill 的顺序**（create 565/568/571 → spawn 578/583/588 → reassign 598/601/604），且 `seq 605` 返回 `TEAM_TASK_STALE_REVISION`；这是双 writer 竞态，不是 deadlock |
| F4 | gates/tests 只到声明层或文件层 | **确认，且更强** | `trace.mjs:56-58` 只查 Lead preset；`:67-70` 只查工具名存在；`presets.test.mjs` 读 YAML；`panel.mjs:63-85` 字段形状；`pev.mjs:133-136` 的 `validated_by` 是自由文本；`session-log.mjs:286` 读 `team/member` 的 `agentPreset`，但该事件没有这个字段 |

## 2. 复核补出的缺口

- **G7（双 writer）**：skill 让 Lead `reassign`，spawn brief 让 owner `claim`；同一张 task 两个 writer，observed `seq 605` 是症状。主材料 G3 已改写。
- **G8（validator parent）**：`simulate` 没写谁 spawn validator；teammate 继承 `subagent` + allowlist，可在 depth 2 spawn，PEV 证据无法归属 parent。主材料 G5 已补。
- **G9（allowlist 反向）**：`allowedAgentPresets` 列了 team 路径不用的 analyst/critic，真正需要默认的 panelist/validator 反而是可选的。主材料 G2 已补。

## 3. 复核确认的「不是缺口」

- 不用 `workflow` 扇出 panel：`agent()` 只认 `label/phase/schema/provider/model`（`workflow-ptc/src/runtime.ts:33,253-257`），分支继承 Lead 组合；`subagent` ×N 是唯一能拿到 panelist face 的方式。
- 没有中心 Task DAG executor：`bsim` 写状态/跑 gate，不派工；与 DSH 的原生结论一致。
- 不用 ralph/goal 做 PEV：ralph 需要人类显式要求；PEV 是 2 轮父代理策略。
- 保留 `tool-subagent` 与 team 并存是合法的（team spawn 不能带 preset）；但不一定需要保留 base 的 `tool-subagent-control` / `list-agents`：它们与 team 的同名 scoped 工具在 Lead scope 重叠，observed `list_agents` 返回 team roster，但没有任何测试断言优先级。官方 team profile 直接 disable 这些行；本 pack 保留，需一次 precedence 测试。

## 4. 复核的边界

- 只有一次 partial `quick_review` run；零 panelist/validator 会话。
- 工具名遮蔽的优先级未断言，不是已证 broken。
- 复核者没有运行模型，也没有改文件；这是静态 + 历史日志的复核，不是行为探针。
