# Design

## Context

- 宿主把工具 `description`、reasoning 逐字渲染进 `对话`（设计规则，见 `vendor/dsh/packages/client/AGENTS.md`），宿主永不翻译模型文本 ⇒ 语言边界必须由我方提示承载。
- cockpit-copy 规则 9：preset 管规则、reference 管形状；冻结面（lead-short sidecar）与字节预算（agent/orchestration）都在。
- 模型可见 agent 平面。

## Goals / Non-Goals

- Goals：五个 persona 的语言规则点名工具描述/步骤间叙述（Lead 另含思考与前案 locale 源）；`COMMUNICATION.md` §1 携带形状规则；start 技能把解析语言用于第一条命令起。
- Non-Goals：附件文件名显示形态与 transcript 默认档（vendor gap → issue 卡）；不改宿主渲染；不加客户端翻译层。

## Decisions

- 枚举写在既有语言句内（"（含工具调用 description 与步骤间叙述）"），不另起一句——控制字节成本，且和既有契约测试的句式匹配。
- Lead 的前案来源用 `runs/_run-settings.json` 的 locale（start 技能第 3 步已解析它，只是没说"从第一条命令起生效"）。
- 形状规则落在 shipped reference（随每个 run 发牌），preset 只指认语言——与 cockpit-copy 的分工一致。

## Alternatives

- pack 侧 `tool.call.toolview` 键槽接管 read 工具卡改显示文件名：拒绝（本次最小修复面）——重造宿主整行渲染，复制宿主展示事实；已记入 vendor-gap issue 作为备选。
- 只改 start 技能不改 persona：拒绝——失败链起点是注入提示的语言句，子代理与后续 phase 不经 start。

## Risks / Trade-offs

- 模型是否照办属 live 行为：确定性面（结构契约 + 冻结 sidecar）保证模型**收到**该规则；live 合规由真实使用回归。
- 字节：五 persona 各 +~50 bytes、Lead +~130——预算内（surface:record 复核）。

## Migration Plan

- none: 已建案 run 的 reference 副本按 v7 契约保持其冻结形状，漂移仅警告；新 run 获得新模板。

## Open Questions

- none
