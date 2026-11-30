# Proposal: model-copy-follows-delivery-language

## Why

2026-11-30 的真实 zh 评估里，`对话` 页出现的是英文工具描述（"List workspace root contents"、"Search filesystem for haitai BP content"）、英文思考、宿主哈希路径附件行与"失败/退出码 1"——业务读者看到的主体是工程面。宿主把模型文本**逐字**渲染进对话流（`vendor/dsh/packages/client/AGENTS.md` "Keep user/model/wire data … verbatim"），宿主永远不会翻译模型文案；中文的工具描述只能来自模型。我方 persona 只有一句"面向用户的文字"，没有点名工具描述/思考/步骤间叙述三个面；宿主 bash 工具 schema 自身是英文描述，进一步把模型推向英文。源卡：`_backlog/bugs/BUG-328-harness-actions-in-business-chat.md`。

## 可观察断言

- 入口: zh 的 Lead 会话 `对话` 页（模型产出的工具卡文案随每步注入）。
- 看到: 五个 persona 的语言规则点名"含工具调用 description（与步骤间叙述）"，Lead 额外点名思考与前案 locale 源；`COMMUNICATION.md` §1 携带对应形状规则（命令/路径保持原样）。
- 反例: 删掉 persona 的枚举 → `tests/contracts/executive-language.spec.mjs :: model-produced surfaces follow the case delivery language in every persona prompt` 红。

## What Changes

- `presets/*/preset.patch.yml`（五个）：语言规则枚举模型产出面；Lead 加前案 locale 源（`runs/_run-settings.json`）。
- `scaffold/templates/run/reference/COMMUNICATION.md` §1 新增 2b：工具描述/思考/步骤间叙述用交付语言，命令与路径保持原样（形状归 reference，规则归 preset——cockpit-copy 规则 9）。
- `presets/lead/skills/start/SKILL.md`：解析出的语言自第一条命令起就管工具描述与步骤叙述。
- deltas：`agent/orchestration` MODIFIED（枚举澄清 + 前案 locale 源）。
- 明确不做：附件"只显示文件名"的形态与 transcript 默认档 = 宿主渲染，转 `_backlog/issues/` vendor-gap 卡；不动 `轨迹`/技术明细的原样呈现。

## Capabilities

### New Capabilities
- none
### Modified Capabilities
- `agent/orchestration`: 交付语言边界点名模型产出的对话面（工具描述/思考/步骤间叙述）与前案 locale 源。

## Impact

- Owner files: `packages/bizsim-pack/presets/*/preset.patch.yml` (5), `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/contracts/executive-language.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: 命令/路径/标识符照旧原样（轨迹面不变）；语言解析优先级不变，仅补建案前来源；字节预算内（lead ≈5850/6200，totals ≈16100/16500）。
- Acceptance: 新用例先红后绿；`pnpm backlog:prove-red BUG-328-…` 红→绿；`pnpm test:spec` 绿。

## Decomposition

- source_issue: `BUG-328-harness-actions-in-business-chat`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — the delivery-language boundary covers every model-produced conversation surface; 1 card, one landing
- not_split_because: persona 规则、reference 形状、技能一句话是同一条提示变更的三面
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- seam: skill
- bounded question: "面向用户的文字"的边界包不包工具描述、思考与步骤间叙述？包（宿主逐字渲染 ⇒ 它们就是用户看到的正文）。
- adjacent contracts: byte ceilings；"Phase summaries and human checkpoints follow structured interaction cards"（简报形状归 COMMUNICATION）；宿主逐字渲染（boundary 依赖它保留轨迹原样面）。
- evidence seam: `tests/contracts/executive-language.spec.mjs`
- not in scope: 附件文件名形态、transcript 默认档（vendor）；BUG-325 提问路由。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- discovery entry: BUG-328 卡 → fix change；zh Lead 会话 `对话` 页
- earliest capture layer: `pnpm test:spec` 的 executive-language（spec 车道，preset 结构契约 + 冻结面由 replay 钉住）
