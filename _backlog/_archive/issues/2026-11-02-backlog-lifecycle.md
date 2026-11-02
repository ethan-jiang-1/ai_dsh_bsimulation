---
status: 已结
opened: 2026-11-02
type: Task
review: agent
reviewed: 2026-11-02
reviewer: agent
review_note: reviewed the three-track/five-gate implementation, the two migrations, the frontmatter/guard/review tests, and the 852-pass test run; no live page/model claim
---

# Issue: 按 D001 的五道门把 `_backlog` 与 `openspec` 收敛成一条工作项生命周期

参考：`/tmp/D001-agent-work-item-lifecycle.md`（五道门、三轨、ready≠authorization、review 分层、卡与载体同变更）。
本仓的下游载体不是 notes，而是 OpenSpec change；因此借结构、换载体，不照搬 Note/RFC 字段。

## 问题与期望结果

现在的 `_backlog` 有三套散文状态（issue `推敲中/已完备/已结`，bug `调查中/修就绪/已落修/已修`，research 无状态），状态写在正文引用行里，靠正则和目录位置推断；`已完备` 既表示"想清楚了"也表示"change 已开"；root 只有"两个账本 + 最少 change"，没有一条从卡片到归档的完整路径；review 没有落地后的独立记录；`openspec/` 没有本地手册，下游规则散在 root、method、config 和 wrapper 代码里。

**期望结果（可观察）**

- 每张卡/研究题名页首部是 frontmatter，`status` 是唯一状态；位置（活跃/归档）与它一致。
- 三轨共享五道门，但保留自己的词：issue `推敲中 → 待落地 → 已结`，bug `调查中 → 修就绪 → 已落修 → 已修`（+ `不修`），research `调研中 → 已定性`；`需要人` 是侧态。
- `待落地`/`修就绪` 不是授权；change 的 `class`/Approval 才是。`openspec:new` 只建 change + link/fix，不推卡。
- review 是守卫不是状态：机械检查不跳，语义按风险，用户按重要性；`review` 记录在卡上，`skipped` 必须写理由且不写成 verified。
- 卡与载体同一次 closeout：`openspec:archive --close --review ...` 一次归档 change + 卡（`已结`/`已修`）。
- 新增 `_backlog/AGENTS.md`（上游状态机）和 `openspec/AGENTS.md`（下游生命周期）；root 只做总线；method 只做桥。
- 门禁能红：缺 frontmatter、非法状态、`待落地` 缺验收/方案/map、`修就绪` 缺根因/判据、`已落修` 缺 fix、终态缺 review、protected skip、live `已结`、卡/change 归档不一致。

## 当前情况

- `_backlog/README.md` 维护三套枚举；`checks/backlog/card.mjs` 的 `parseHeader` 用正则读前 8 行。
- `checks/backlog/move.mjs` 只认识旧枚举；`openspec/new-change.mjs` 要求 `已完备`；`archive-change.mjs` 直接 `--close`，没有 review。
- `checks/gates/openspec.mjs` 的 `checkCardShape` 用 `severity !== null` 猜 bug；research 只检查三行头。
- `openspec/` 没有 AGENTS.md；process 门禁不要求本地手册。
- 两张 live 卡：`2026-11-02-distribution-conformance`（3 个 active change）和 `2026-11-02-projection-404-empty-case`（fix change 已归档）。

## 未决问题（本卡已拍板）

- 不统一三轨状态名：bug `修就绪` 是授权边界，research 归档靠位置。
- 不设 `落地中`、`待审`、`待定性`、`已归档`、`已转化`、`已复核`、`已落地`。
- 不设 `去向` 字段：`## Change map` 就是去向，`0 + none` 的理由前缀区分 direct/deferred/rejected/none。
- 卡不在 proposal 成立时先结：卡跟 change 到 archive，避免"卡已结、change 还活着"。
- method 现在就瘦身：bridge 只到 change 建好，下游生命周期移入 `openspec/AGENTS.md`。
- 模板收进 `checks/backlog/templates/`，`backlog:new` 渲染；pool README 只做字段语义与守卫。
- 文档预算：root ≤140、`_backlog/AGENTS.md` ≤55、`openspec/AGENTS.md` ≤60。

## 下一步

1. 写 `_backlog/AGENTS.md`、`openspec/AGENTS.md`、root workflow、三个 pool README、method 瘦身、docs 同步。
2. 实现 `frontmatter.mjs`、`card.mjs`、templates + `backlog:new`。
3. 改 `move.mjs`、`audit/backlog.mjs`、`gates/openspec.mjs`、`gates/research.mjs`、`gates/process.mjs`、`new-change.mjs`、`archive-change.mjs`。
4. 迁移两张 live 卡；加负测试；跑 `pnpm verify` / `pnpm test` / `pnpm openspec:check`。
5. 用新 closeout 归档本 change 与本卡。

## 方案与取舍

- **借 D001 的五道门与三轨，不借它的 notes 载体**。下游换成 OpenSpec change：proposal 是 RFC 等价物，archive 后的 spec delta + Delivery Record 是 implemented 事实；卡不先结。
- **一条 `## Change map` 代替 `去向`**。0/1/N/carried_by 已经在 map 里，另加字段只会漂移；0-change 的理由前缀承担 direct/deferred/rejected/none。
- **review 记录在卡，不设状态**。状态只回答"已过哪道门"；review 是归档前的守卫，避免 `待审` 与 `需要人` 重叠。
- **三份 AGENTS，不再下沉**。root 总线、`_backlog/AGENTS.md` 上游、`openspec/AGENTS.md` 下游；子目录用 README/STATUS/INDEX，不做第四份手册。
- **模板作为代码 owner**。`checks/backlog/templates/` + `backlog:new` 是形状唯一 owner；pool README 只写字段语义/守卫，避免 README、脚本、gate 三份模板。
- **旧归档不迁移**。parser 保留 legacy header 回退；门禁只强制 live；归档卡是历史，不重写。

## 验收标准

| 行为 | 会变红的证据 |
|---|---|
| 新卡/题名页带 frontmatter，`status` 合法 | `backlog:new` 生成；`checkCardShape` 对缺 frontmatter/非法状态报错 |
| `待落地` 有验收标准、方案与取舍、已决 map | 缺任一 → `checkCardShape` / `backlog:move` 红 |
| `修就绪` 有根因、修好判据 | 缺任一 → 红 |
| `已落修` 有 fix change/direct | 缺 → 红 |
| 终态有 review；protected 必须 user，contract 不能 skipped，skip_specs 可 skipped 但要有 note | `reviewErrors` 负例 |
| `openspec:new` 只 link/fix，不推卡 | wrapper 测试 |
| `--close --review` 一次归档 change + 卡；缺 review 拒绝 | `archive-change` 测试 |
| 卡与 change 归档一致；live `已结`/`已修` 拒绝 | gate 负例 |
| 两份本地手册存在、锚点齐、预算内 | `checkProcess` 负例 |
| 两张 live 卡迁移后 `pnpm verify` / `pnpm test` / `pnpm openspec:check` 全绿 | 实际命令输出 |

## Change map

- change_count: 1
- changes: backlog-lifecycle
- why_this_many: 一个 process/tooling 契约：状态机、两份本地手册、脚本与门禁必须同一次落地，否则旧枚举与新枚举会在门禁里互斥。
- not_split_because: 拆成"文档"和"代码"会让中间态不可验证；拆成两轨会重复改同一批 wrapper 和 gate。
- landing_order: 1/1 backlog-lifecycle

## 落地关联

- change: `backlog-lifecycle` (archived 2026-11-02)
