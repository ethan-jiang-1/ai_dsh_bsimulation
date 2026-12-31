---
status: 已结
opened: 2026-12-31
type: Task
review: agent
reviewed: 2026-12-31
reviewer: agent:dual-axis-reviewer
review_note: AC1: packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts + dictionaries-zh-methods.ts + dictionaries-zh.ts (1025 keys 1:1, 0 taboos); AC2: docs/architecture/cockpit-copy.md Rule 12 + tests/contracts/cockpit-intake-concierge.spec.ts; AC3: pnpm verify:closeout + tests/contracts/dsh-whole-client-assembly.vitest.ts + tests/lib/cockpit/specimen.spec.ts + tools/dev/gui.sh
---

# Issue: 清理界面中文商业忌讳与口语化措辞

## 问题与期望结果

「原理与案例」5 关引导页（`guide.*`）与因果推演沙盘（`studio.causal.*`）存在明显商业忌讳词（如 `事前验尸`、`现场解剖`、`死穴`、`杀伤`、`最致命`、`活下来`）以及大量自媒体/江湖口语和挑衅措辞（如 `闯过 5 道硬核关卡`、`拍脑袋`、`锁死底牌`、`糊涂账`、`专门拆台`、`真挑刺`、`不和稀泥`、`折中废话`、`模拟落锤`、`挑衅：销量降 20%`、`翻车`、`吞钱环节`、`人话公式`、`家底`），简报/案件/过程词典中亦有零星口语与研发黑话（`贴 BP`、`读不了`、`被生产出来`、`未跑`、`重跑血缘`、`确定性算账`）。

期望结果：将前端中文词典全面净化为克制、平实、专业的商业决策语态，同步升级 `docs/architecture/cockpit-copy.md` Rule 12 与契约测试禁用正则门禁，永久防止商业忌讳与口语化措辞回流。

## 当前情况

- `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`：`guide.*` 集中出现 `事前验尸`、`现场解剖`、`死穴`、`杀伤`、`拆台`、`挑刺`、`糊涂账`、`拍脑袋`、`和稀泥`、`折中废话`、`落锤`、`硬核`、`底牌`、`家底` 等措辞。
- `packages/bizsim-pack/src/client/contract/dictionaries-zh-methods.ts`：出现 `挑衅：销量降 20%`、`活下来`、`翻车`、`吞钱环节`、`人话公式`、`红队挑刺`、`三色底牌`。
- `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`：出现 `贴 BP`、`读不了`、`被生产出来`、`评审未跑`、`重跑血缘`、`确定性算账`、`空着不会保存`、`仍打不开`。
- `packages/bizsim-pack/specimens/bp-chain-expansion/`：示例问题含 `450 万家底`。

## 未决问题

无（用户已审阅 P0–P2 对照清单并确认推进落地）。

## 下一步

通过单次 OpenSpec change `zh-ui-copy-dignity-polish` 完成全部中文词典净化、文档条款补强、契约测试与禁用词门禁加固，构建并重启本地隔离 dev GUI 供验收。

## 方案与取舍

- 排查 `openspec/rejected/cockpit.md` 与 `docs/architecture/cockpit-copy.md`：未命中任何禁区；严格遵守 `zh`/`en` 键集合 1:1 对齐、零中文泄漏到非 `zh` 词典、保留 Rule 10 过程七词（`完成/进行中/返工/阻塞/待走/未走/不适用`）与必要英文协议标识符（`BizSim`/`What-If`/`BP`/`FINAL`/`DECISION.json`）。
- 第 3 关中文标题采用「独立反方压力审查」，既准确传达独立对抗审查与引擎压力测试，又彻底消除商业忌讳。
- 仅更新面向用户的中文 UI 文案与 `bp-chain-expansion` 展示文案（`450 万可用资金`），不改动算法逻辑与 `vendor/dsh/`。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/workspace-ui`
- 入口: BizSim 驾驶舱中文界面（`原理与案例` 5 关引导页、`因果推演沙盘`、决策简报、案件与过程视图）
- 看到: 全界面中文为克制专业的商业决策语态；第 3 关显示「独立反方压力审查（与主对话独立隔离）」；零商业忌讳词与江湖口语
- 反例: 若任意 `ZH` 词典键重新出现 `验尸|解剖|死穴|杀伤|拆台|挑刺|挑衅|翻车|吞钱|和稀泥|废话|糊涂账|拍脑袋|落锤|硬核|底牌|读不了|小老板` 等词，`cockpit-intake-concierge.spec.ts` 变红
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-client-store.spec.ts`、`tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/cockpit-charts-whatif.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`tests/lib/cockpit/specimen.spec.ts`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不新增或删除词典键（保持 `zh`/`en` 1:1）；不改动 Rule 10 过程状态七词；不改动英文 `dictionaries-en*.ts` 的既有语义

## Change map

- change_count: 1
- changes: zh-ui-copy-dignity-polish
- why_this_many: 单一 `cockpit/workspace-ui` 中文语态净化与防回流门禁，边界清晰、一次交付
- not_split_because: 引导页、因果推演沙盘与驾驶舱词典同属同一套中文 UI 语态契约，拆分会导致同一版本内语态割裂

## 验收标准

- AC1: `ZH` 全量词典（含 `ZH_INTAKE`、`ZH_METHODS`、`ZH`）中零商业忌讳词与江湖/挑衅口语，且 `zh`/`en` 键集合保持 1:1 完整。
- AC2: `docs/architecture/cockpit-copy.md` Rule 12 明确记录商业忌讳与口语禁令，`cockpit-intake-concierge.spec.ts` 对全量 `ZH` 强制校验。
- AC3: 全部契约测试、全客户端装配测试、`specimen.spec.ts` 与 `verify:closeout` 全绿，重启本地隔离 dev GUI 后实测页面呈现新文案。

## 落地关联

- change: `zh-ui-copy-dignity-polish` (archived 2026-12-31)
