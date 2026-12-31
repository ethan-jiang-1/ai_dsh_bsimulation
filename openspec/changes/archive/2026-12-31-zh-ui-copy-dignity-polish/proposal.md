# Proposal: zh-ui-copy-dignity-polish

## Why

「原理与案例」5 关引导页（`guide.*`）与因果推演沙盘（`studio.causal.*`）存在商业忌讳词（如 `事前验尸`、`现场解剖`、`死穴`、`杀伤`、`最致命`、`活下来`）及大量自媒体/江湖口语和挑衅措辞（`闯过 5 道硬核关卡`、`拍脑袋`、`锁死底牌`、`糊涂账`、`专门拆台`、`真挑刺`、`不和稀泥`、`折中废话`、`落锤`、`挑衅：销量降 20%`、`翻车`、`吞钱环节`、`人话公式`、`家底`），主词典中也有零星口语与研发黑话（`贴 BP`、`读不了`、`被生产出来`、`未跑`、`重跑血缘`、`确定性算账`）。商业决策产品面向真实经营者，中文界面必须克制、专业、无商业忌讳。

## 可观察断言

- 入口: BizSim 驾驶舱中文界面（「原理与案例」5 关引导页、因果推演沙盘、简报/案件/过程视图）
- 看到: 全界面中文为平实专业的商业决策语态；第 3 关显示「独立反方压力审查（与主对话独立隔离）」；全词典零商业忌讳词与江湖口语
- 反例: 若任意 `ZH` 词典键重新引入 `验尸|解剖|死穴|杀伤|拆台|挑刺|挑衅|翻车|吞钱|和稀泥|废话|糊涂账|拍脑袋|落锤|硬核|底牌|读不了|小老板`，`tests/contracts/cockpit-intake-concierge.spec.ts` 变红

## What Changes

- 清理 `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts` 中 `guide.*` 的商业忌讳词、江湖口语与研发黑话，将第 3 关统一为「独立反方压力审查」。
- 清理 `packages/bizsim-pack/src/client/contract/dictionaries-zh-methods.ts` 中 `studio.causal.*` 与 `studio.whatIfStressLabel` 的挑衅/忌讳/口语措辞。
- 润色 `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts` 中简报、案件、过程、设置与验真条的零星口语与研发黑话。
- 将 `packages/bizsim-pack/specimens/bp-chain-expansion/` 示例问题中的 `450 万家底` 统一为 `450 万可用资金`。
- 扩充 `docs/architecture/cockpit-copy.md` Rule 12，明文禁止商业忌讳词与江湖口语，并在契约测试中对全量 `ZH` 词典加锁。
- 明确不做：不修改 `vendor/dsh/`；不增删词典键；不改动 Rule 10 过程七词（`完成/进行中/返工/阻塞/待走/未走/不适用`）；不改动英文词典语义与计算逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: 扩展驾驶舱中文语态要求，明确覆盖全量 `ZH` 词典禁止商业忌讳词与江湖/挑衅口语。

## Impact

- Owner files:
  - `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`
  - `packages/bizsim-pack/src/client/contract/dictionaries-zh-methods.ts`
  - `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`
  - `packages/bizsim-pack/specimens/bp-chain-expansion/{CURRENT.md,RUN.md,deliverables/FINAL.md,panel/brief.md,scenarios/model.json}`
  - `docs/architecture/cockpit-copy.md`
  - `tests/contracts/{cockpit-intake-concierge.spec.ts,cockpit-client.spec.ts,cockpit-client-store.spec.ts,cockpit-settings-client.spec.ts,dsh-whole-client-assembly.vitest.ts}`
- Compatibility: 零破坏；`zh`/`en` 键集合 1:1 不变，DOM 结构与协议字段不变。
- Acceptance: `pnpm build:pack`、`pnpm test:client:whole`、定向契约测试、`tests/lib/cockpit/specimen.spec.ts`、`pnpm verify:closeout` 全绿，且本地 3132 dev GUI 实测呈现新文案。

## Decomposition

- source_issue: `2026-12-31-zh-ui-copy-dignity-polish`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 单一 `cockpit/workspace-ui` 中文语态净化与防回流门禁，边界清晰、一次交付
- not_split_because: 引导页、因果推演沙盘与驾驶舱词典同属同一套中文 UI 语态契约，拆分会导致同一版本内语态割裂
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`
- seam: ui
- bounded question: 如何彻底消除驾驶舱全部中文 UI 词典中的商业忌讳词、江湖口语与挑衅措辞，并通过契约门禁防止回流？
- adjacent contracts: `docs/architecture/cockpit-copy.md`（Rule 5 键对等、Rule 10 七词、Rule 12 语态）、`tests/lib/cockpit/specimen.spec.ts`（预置案例校验）
- evidence seam: `tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`tests/lib/cockpit/specimen.spec.ts`
- not in scope: `vendor/dsh/`、英文词典、模型提示词/技能模板、计算引擎与样式布局
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/contract/dictionaries-zh*.ts`
- discovery entry: `docs/architecture/cockpit-copy.md`
- earliest capture layer: `tests/contracts/cockpit-intake-concierge.spec.ts`
