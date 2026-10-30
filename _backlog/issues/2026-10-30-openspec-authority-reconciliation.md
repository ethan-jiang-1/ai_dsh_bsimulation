# Issue: OpenSpec 权威分层与当前 spec 合并债务

> 立卡: 2026-10-30 | 状态: 推敲中 | 类型: Task

> 先做 `openspec/changes/archive/STATUS.md` 的历史标签；当前 spec 的文本对账等
> staged landing 收口后，按 capability 边界开 3–5 个小 change。不要在一个
> change 里跨 10 个 capability。

## 问题与期望结果

`openspec/specs` 是当前契约，`openspec/changes/archive` 是历史。多轮演变后，
问题不只在 archive 里有旧思考：**当前 specs 自己也有 merge debt**。后一轮
change 经常只加新条款、不退休旧条款，导致当前契约与代码、另一条 requirement、
或后来的 D-line 互相打架。archive 里则有 10 代 “new runs are vN” 快照，放在
一起必然冲突。

期望结果：

- 当前 `openspec/specs` 对同一行为只有一个 owner，且与 `docs/decisions.md`、
  代码和测试一致；
- archive 明确是 era snapshot，具体哪些 clause 被谁取代一眼可见；
- 决策行能看出 supersession，不再让读者停在旧结论；
- change 模板要求写出“这次退休/引用哪条旧 clause”，防止下一轮继续叠层。

不改运行行为；这是文本对账和标签，不是新功能。

## 当前情况

审计范围：13 个 capability spec、91 个 archived change、D1–D85，以及当前
staged landing。共 22 条高置信度 conflict（另有 4 条 borderline，见下）。

### 最高风险的几条

| # | 位置 | 互相打架的两句话 | 当前事实 |
|---|---|---|---|
| 6 | [deployment/spec.md:136](../../openspec/specs/deployment/spec.md#L136) | 默认案根 `<home>/cases` | D67 与代码是 `<home>/../BizSim/cases`（同文件 :261 已写对） |
| 7/8 | [deployment/spec.md:129](../../openspec/specs/deployment/spec.md#L129)、[run-protocol/spec.md:615](../../openspec/specs/run-protocol/spec.md#L615) | explicit → `BSIM_CASES` → `./runs` | D71 与代码是四步，含 setup record（deployment :356 已写对） |
| 1 | [run-gates/spec.md:232](../../openspec/specs/run-gates/spec.md#L232) | “New runs SHALL use v9” | `RUN_SCHEMA_VERSION = 10` |
| 4 | [run-gates/spec.md:149](../../openspec/specs/run-gates/spec.md#L149) | 要求 “BizSim Lead persona” | [run-protocol/spec.md:850](../../openspec/specs/run-protocol/spec.md#L850) 说不得要求 prompt prose；代码不查 persona |
| 8 | [run-gates/spec.md:246](../../openspec/specs/run-gates/spec.md#L246) | 只在 identity match 时 pass | 代码允许 `pack_accept` 后继续；run-protocol :729 已写对 |
| 2/3 | [cockpit/spec.md:5](../../openspec/specs/cockpit/spec.md#L5) | 一个 right-sidebar tab | 实际四个 tab；同文件 :46 仍写 “one tab type” |
| 9/10 | [simulation-basis/spec.md:12](../../openspec/specs/simulation-basis/spec.md#L12)、[:62](../../openspec/specs/simulation-basis/spec.md#L62) | 每个 run 都要有 Basis；init 种下 `SRC-1` | v8+ init 只建空目录，Basis 在 `basis` phase 写（D37） |
| 12 | [host-boundary/spec.md:48](../../openspec/specs/host-boundary/spec.md#L48) | 标题说 bundle 默认中文 | 正文说 bundle 不得设 locale；D65 说 dedicated setup 负责 |
| 16 | [decision-brief/spec.md:91](../../openspec/specs/decision-brief/spec.md#L91) | FINAL 从 reviewed 起可用 | 同文件 :11 已写；:91 的 “not only at closed” 是 D12 历史 |
| 5 | [deployment/spec.md:12](../../openspec/specs/deployment/spec.md#L12) | setup 要求显式 home | 同文件 :221 与代码有 explicit → `BSIM_HOME` → `DSH_HOME` → `~/.dsh` |

### 22 条对账清单

1. `run-gates:232` — v9-as-current → v10。
2. `cockpit:5-6` — purpose 的 “one tab” → 四 tab + Decision view。
3. `cockpit:46` — “register one right-sidebar tab type” → 限定 cockpit tab，或
   改成每个 tab 各注册。
4. `run-gates:149` — 删除 “BizSim Lead persona”；trace owner 归 `run-protocol`。
5. `deployment:12` — “require an explicit home” 与 :221 的 precedence 二选一；
   保留 precedence。
6. `deployment:133-136` — 默认案根改为 `<home>/../BizSim/cases`。
7. `deployment:128-130` — 删除三步骤 resolver；owner 是 :353 的
   “Case-root discovery consults the setup record”。
8. `run-protocol:615` — 同上，改为四步或引用 deployment。
9. `simulation-basis:12-18` — “Every run SHALL contain Basis” 改为 “from
   `basis` phase”；init scenario 改为 basis phase 写文件。
10. `simulation-basis:62,74-77` — `init` 不写 `sources.json`；改为 ledger 首次
    写入时种 `SRC-1`，删除 v2-init scenario。
11. `simulation-basis:100,115,194` — 删除 “until I5” / “I5 owns readiness”；
    写明 assessment 已要求 `evidence_ready`。
12. `host-boundary:48` — 标题改为 “A dedicated `bsim setup` defaults the GUI to
    Chinese”。
13. `legacy-runs:4` — “so `run-protocol` states only the current protocol” 为假；
    run-protocol 仍有 v2+/v3+/v4+/v9 floor clauses。
14. `legacy-runs:32-34` — “The reference move” 是过去重构，不是可观察契约；
    改成 “A v7 case keeps its root shims”。
15. `legacy-runs:49` 与 `:139-141` — 同一条 19-file 规则写两遍；保留一条。
16. `decision-brief:91` — 删除 “not only at closed”，:11 已是唯一 owner。
17. `expert-panel:25` — “init scaffold” 不存在；改成 “an unfilled
    `panel/brief.md`”。
18. `run-gates:168` vs `run-protocol:669-727` — publish evidence 全文重复；
    保留 run-protocol 的详细契约，run-gates 只留 gate pass/fail。
19. `deployment:43-64` vs `distribution:79-96` — doctor readiness 重复；doctor
    归 deployment，distribution 只留 install/uninstall。
20. `simulation-basis:81,196` vs `run-protocol:570` — restricted web guard
    重复；guard 归 run-protocol，sources 只留 sensitivity 值。
21. `deployment:199` — tarball 示例 `0.1.0` 已旧；用 `<version>` 或当前 0.1.6。
22. `run-protocol:153` vs `:476` — 153 说 init 写入提交的问题或 placeholder，
    476 说 init 只写 pending、H0 替换；以 153 为准，删除 476 的旧说法。

### Borderline（不列入 22，但顺手对账）

- `cockpit:65` 只举了两个 chip 标签（`BizSim`、`案件`），实际还有 `过程`、
  `新建推演`；规则不假，例子不全。
- `distribution:61-62` 说 smoke “SHALL NOT bind a port”，实际 smoke 会起临时
  port 验证激活；应改成 “no product port”。
- `decision-brief:218` 的 marker 文案与 `pack.mjs` 的实际输出是 paraphrase。
- `run-gates:38-41` 只列了部分 `PHASE_GATES`；没有 “only”，但 Purpose 声称
  这条 requirement 拥有 gate set。

### archive 侧

- 91 个 change：13 个 process-only、约 15 个部分过期、10 组是当前行为的唯一
  解释（不能移动；其中 create-route 是一对记录）。
- 10 个 change 各自写着 “new runs are vN”（v1..v10）；这是 era fact，不是
  当前规则。
- 已新增 `openspec/changes/archive/STATUS.md`，并给 11 个高风险 proposal 加了
  supersession banner；INDEX 头部指向 STATUS。
- 已给 D29/D31/D36/D42/D59/D68/D72 加 supersession 注记，D75 加措辞修正注记，
  并补 D69/D76 的 archive 链接。

## 未决问题

- 3–5 个 reconciliation change 的具体切法：按 capability pair 切，还是按
  “case root / schema & gates / UI & locale / Basis & history” 切？
- 是否要把 13 个 process-only 和 4 个已吸收的 archive 移到
  `_backlog/_archive/`？当前建议只贴标签，不移动。
- 当前 staged landing 已收口（`9a2c51a` 落地、`3f522ec` 贴标签）；可以开始切
  reconciliation change。

## 方案与取舍

- **只贴标签，不修 specs（已选的第一步）**：历史可读、当前契约不动；缺点是
  specs 仍带 merge debt。
- **标签 + 分小 change 对账（建议的第二步）**：每个 change ≤2 capability /
  4 requirement，保持仓库自己的 review envelope；缺点是 3–5 个 change 的
  协调成本。
- **一次大 change 全修**：违反 2/4 envelope，review 不可控；不采用。
- **把旧 archive 移出 openspec**：会破坏 D-line 链接和 `openspec archive`
  约定；只在确认“不再需要 provenance”时做。

## 验收标准

- `openspec/specs` 中同一行为只有一个 owner；22 条 conflict 全部消除或明确
  标注为 legacy boundary。
- `docs/spec-trace.md` 每个 requirement 仍恰好一行；被删除/合并的 requirement
  行同步删除/改名。
- `openspec/changes/archive/STATUS.md` 存在，INDEX/README 指向它；高风险
  proposal 的 banner 与 STATUS 表一致。
- `pnpm openspec:check`、`pnpm verify` 通过；相关 `pnpm test` 不因文本对账
  变红。
- 没有运行行为变化；没有新增 gate、state 字段或第二个 authority。

## Change map

- change_count: pending
- changes: none
- why_this_many: 22 条是文本对账，不是行为变更；等当前 landing 收口后按 capability 边界切 3–5 个小 change（每个 ≤2 capability / 4 requirement），不制造一个跨 10 capability 的大 change。
- not_split_because: 统一目标是把当前 spec 与已落代码对齐，不新增行为；分组只为满足审阅上限和 owner 边界。
- landing_order: 当前 landing 收口 -> deployment/run-protocol（case root + resolver）-> run-gates（v9/trace/pack/publish）-> cockpit/host-boundary（tabs/locale）-> simulation-basis/legacy/expert-panel/decision-brief（Basis/I5/history）-> template guard.

## 落地关联

- change: pending (尚未开 change；先等当前 staged landing 收口)
- archive-status: `openspec/changes/archive/STATUS.md` (2026-10-30)
- decision-ledger: D29/D31/D36/D42/D59/D68/D72/D75 annotated 2026-10-30
