---
topic: shape-issue-consolidation-audit
intent: 回答 7 张推敲中 issue 的最小合理分组、为什么不能压到 1–2 张，以及合并前必须复查的 v7..v14 兼容雷；只研究，不改 issue/代码
---

# 7 张推敲中 issue → 3 张 spine：最小合理分组与兼容复查

> 基线 `810e8ca3`（2026-12-26）。逐条证据见 [2026-12-26-compat-recheck-ledger.md](2026-12-26-compat-recheck-ledger.md)。
> 本轮只研究：没改任何 issue 卡、没改产品源、没开 change；等 owner 拍板后才 promote。
> 相关：[02 研究](../2026-12-26-deep-modules-and-layout-borrowing/README.md)；05 研究已归档：[shape-data-and-evals-borrowing](../../_archive/research/2026-12-26-shape-data-and-evals-borrowing/README.md)。
> **2026-12-27 更新**：owner 已批准 7→3，旧 7 张卡已 `已结` 归档并合并成 3 张新 issue；三份 design 已写完（见同目录 `2026-12-27-shape-*-design.md`）。仍未开 change。

## 0. 结论（先看这 5 行）

1. **7 → 3**（推荐，也是我判断的最小合理值）：
   - **A `shape-runtime-contracts`** ← `shape-w1a` + `shape-w1b` + `deepen-shell-touch-seam`
   - **B `shape-agent-delivery`** ← `shape-w3a` + `shape-w3b`
   - **C `shape-evidence-harness`** ← `shape-w2` + `shape-w4`
2. **不能压到 1–2 张**：那会把三个互不相干的契约面搅成一个 epic，`Change map` 出现 10+ 个 change（`N > 3` 本来就是 smell），且 issue 的验收标准不再能被一条问题讲清。**issue 合并不等于 change 合并**：change 数由 capability envelope（一个 change ≤2 capability / ≤4 requirement）决定，不因少写几张卡而变少。
3. **复查揪出 3 条不能再带进新 issue 的旧断言**：
   - 「`< v7` 不可达死分支」**不成立**——9 个测试文件、10 处显式把 `run_schema_version` 设成 1–6，其中还包括变异体杀手（M11）；删它=改行为，不是死代码清理。
   - 「`isSupportedSchemaVersion('abc')` 返回 true 是漏洞」**不成立**——`readState → validateState` 已拒非整数版本（`state.ts:438`）；`true` 只是给「无版本 legacy」的既有语义。
   - 「客户端 14 处 `response.json() as T`」**数已漂移**——现在是 **12** 处。
4. **仍然最值得警惕的 4 个点**：workspace 级 `_run-settings.json` 锁不能复用 run 级 `withLock`；`RunProjection`→`ProjectionData` 不是可赋值关系（`breaker` 只在 routes 加）；`deriveCurrent` 删除会撞 4 个测试 + `module-surface` pin；`v7..v14` 读兼容是主查找表，不许随手折叠。
5. **本轮动作 = 0**：7 张卡原样未动，未改代码；上面只是研究结论，等 owner 对「3 张名字 + 吸收谁」点头后再合并 issue。

## 1. 现在的 7 张卡

| 卡 | 一句话 | 主要来源 |
|---|---|---|
| `2026-12-26-shape-w1a-http-dto-settings-and-brief-parser` | Host↔Client DTO、`_run-settings` 单源+锁、`DECISION.json` 边界解析 | 05 Track A（D7/D8） |
| `2026-12-26-shape-w1b-constructive-types-dead-api-and-locks` | 构造式类型、死 API/`<v7` 分支、并发尾项 | 05 Track A |
| `2026-12-26-shape-w2-organic-eval-explain-and-blind-ab` | L3.5 Eval 自然轨、`explain-the-number`、盲审导出、E2E 清理 | 05 Track C |
| `2026-12-26-shape-w3a-bsim-levers-cli-hints-and-surface-split` | `bsim` 投影杠杆、CLI hints、surface 门禁、长文档拆分 | 05 Track B 非受保护 |
| `2026-12-26-shape-w3b-subagent-receipts-journal-and-h1-freeze` | 子代理回执/work 门禁、`bsim journal`、H1 冻结、`EXECUTE.md` | 05 Track B 受保护 |
| `2026-12-26-shape-w4-test-debt-mutants-and-review-binding` | 测试减债、0-mutant 补盲、吞错棘轮、closeout 评审绑定 | 05 Track D+E |
| `2026-12-26-deepen-shell-touch-seam` | 把 shell 触碰判定收成一个 seam | 02 hotspot 候选 1（Strong） |

7 张都是 `推敲中`；6 张 shape 卡的 `Change map` 还是 `pending`（`changes: none`），shell 卡还没有 Change map。**没有一张已经 `待落地`**——所以现在只是改卡的结构，不需要过 `待落地` 的 guard，也不存在已开 change 要改。

## 2. 推荐的三张 spine

> 名字是建议；"吸收的旧卡"必须全量，不拆旧卡、不丢 bullet。

### A · `shape-runtime-contracts` —— 运行态契约与 seam 的真源

- **吸收**：`shape-w1a` + `shape-w1b` + `deepen-shell-touch-seam`（3 张 → 1 张）。
- **共同问题**：同一个事实有 2–3 份形状，或形状藏在实现里。Host/Client DTO 三份（`RunProjection` / `ProjectionData` / `ProjectionBrief`）、`RunSettings` 三套、`DECISION.json` 是 `unknown` + `[key:string]:unknown`；构造式类型缺位、死 API/死分支还在；shell 的语法原语与「按路径谓词判定触碰」的 traversal 分家在 `shell.ts` / `egress.ts` 两边。
- **为什么能合**：全部落在 host/runtime 这一条真源链（`shared/contracts.ts`、`client/contract/types.ts`、`lib/state.ts`、`lib/brief-core.ts`、`hitl/egress.ts`、`lib/shell.ts`）；都会碰 `v7..v14` 的读取兼容；同一批读者和测试面。它不是"什么都做"，是「运行态的东西只有一份真源」这一个问题。
- **不能顺手合 change**：预计 4–5 个 change（草案，未定名）：cockpit DTO 单源；settings + brief parser；constructive types + 死 API；写路径原子性/并发尾项；shell seam（`conforms-to platform/host-runtime`）。每个 change 都可能超不过「≤2 capability / ≤4 requirement」的 envelope。
- **review**：大多是 `contract`；shell seam 是 `conforms-to`（行为不变）；**无** `protected`。

### B · `shape-agent-delivery` —— agent 看得见、改得到的交付面

- **吸收**：`shape-w3a` + `shape-w3b`（2 张 → 1 张）。
- **共同问题**：agent-facing 的「杠杆」和「护栏」没有同一套硬契约：模型还在手抄 5 项确定性投影（`bsim` levers），CLI 与 typed-tool 的 hints 不对称；另一边子代理回执/`work/` 缺门禁、`journal.md` 没有 `bsim journal` 与写保护、H1 后判据可改、`EXECUTE.md` 还占着仪式位。
- **为什么能合**：都改 `agent/orchestration` / `run/protocol` / `run/gates` 且由同一个角色（Lead / 子代理）消费；`w3b` 的 `protected` 只决定 change 的审批级，不要求另起 issue。
- **change 草案**：`bsim-levers`、`surface-and-doc-slim`、`protocol-receipts`、`journal-and-h1-freeze`（4 个，待设计）。
- **review**：含 `protected` → 整条 issue 关闭时 `review: user` 或 `subagent:<id>`。

### C · `shape-evidence-harness` —— 仓内证据底座

- **吸收**：`shape-w2` + `shape-w4`（2 张 → 1 张）。
- **共同问题**：repo-side 的证据工具本身不够可信：Eval 仍会喂题/有空档、没有自然提问轨和 `explain-the-number`；测试有假 React / 提示词正则债、4 个 0-mutant 盲区、`document-only` 吞错盲区、评审绑定不绑代码内容。
- **为什么能合**：全部是 `skip_specs`/repo tooling（`probes/`、`tests/`、`checks/`、`tools/`），不改变产品行为；同一类验收（probe/test/mutant 计数）。
- **change 草案**：`eval-organic-and-explain`、`eval-blind-ab-and-e2e`、`test-debt-and-mutants`、`document-only-and-review-binding`（4 个，待设计）。

**覆盖检查**：7 张旧卡各自整张进且只进一张新卡——W1A→A，W1B→A，S→A；W3A→B，W3B→B；W2→C，W4→C。没有 bullet 掉队，也没有卡被劈成两半。

## 3. 为什么 3 是"尽量少"，而不是 1 或 2

- **issue 的语义是"一个被澄清的问题"**（`_backlog/issues/README.md`）；不是 epic。
- **1 张**：`change_count` 会到 10 左右。方法自己说 `N > 3` 是 smell；`why_this_many` 只能写"所有事情都不相关"。验收标准会变成 20 条大杂烩，谁也无法 review。
- **2 张**（产品 vs 证据）：可行但丢掉了 product 里三个本来分开的契约面（数据真源 / agent 交付 / shell seam）；三者的失败模式、review 面与消费人都不同。**3 张是能保住「一张 issue 讲一个能证伪的问题」的最小值**。N 已超过 3，但比 1–2 的 5+ 更接近 repo 的既有先例（`2026-12-26-02-numeric-truth-spine-v13` 就是 1 张带 3 个 change）。
- **issue 减少 ≠ change 减少**：`openspec/methods/issues-to-openspec.md` 的 envelope：一个 change ≤**2** capability / ≤4 requirement / ≤6 block。`w1a` 一项就横跨 2-3 个 capability；`w3b` 是 `protected`。合并 issue 不会减少 change，不会少一份 proposal/design/tasks。
- 如果你要**硬压到 1 张**：可以，但那只是一张 epic 卡，我会在 `why_this_many` 里写 pending/拒绝；这不是我建议的路径。

## 4. 复查：三条不能再带进新 issue 的断言

### 4.1 「`< v7` 不可达死分支」——不是死分支，是带测试的旧行为

- 9 个测试文件、10 处仍显式把 `run_schema_version` 设成 1–6（`grep` 见 ledger §2.1）。其中：
  - `tests/lib/gates/iteration-binding.e2e.ts:127` 明说 "a v3 run does not apply the v4 PEV source binding"，还注明 **M11 变异体杀手**；
  - `tests/lib/gates/did-settlement.e2e.ts:125` "legacy register keeps the old claim-only rule"；
  - `tests/lib/gates/scenario.spec.ts:266`、`tests/lib/cockpit/projection-v9.spec.ts:154`、`tests/lib/run/review-route.spec.ts:21`、`tests/hitl/egress.spec.ts:274`、`tests/contracts/defensive-coverage.spec.ts:112`、`tests/lib/case/compat.e2e.ts:46,130`、`tests/lib/run/lock-internals.spec.ts:391`。
- 代码里至少 14 行、10 个文件的 `<7` 版本阈值（另有 `phase-gates.ts` 的 5 个 `GATE_MIN_SCHEMA` 值 1/2/3）。不是"没人走"的分支。
- **建议**：把「删 `<v7` 分支」从这一轮范围**拿掉**（或单独立一个需 owner 拍板的 `run/legacy` 问题）。这不是死代码清理，是 dropping 旧版本行为；要重写 9 个测试（含变异体杀手）并补 spec 的 REMOVED 迁移。**不要**在新 issue 的 AC 里默认它。

### 4.2 「`isSupportedSchemaVersion(unknown)` 非数字放行是漏洞」——不可达，且语义是故意的

- `readState` 第 339 行走 `validateState`；`validateState`（`state.ts:438`）拒掉非 number / 非整数 / <1 的 `run_schema_version`。
- `isSupportedSchemaVersion` 唯一调用点是 `assertAgentPackCompat`（`state.ts:176`）；它的 `unknown` 签名是防御式收窄，源头是 validated state。
- 注释写明 "or unversioned legacy"：没有版本号的 legacy（`effectiveStateSchemaVersion` → `recordSchemaVersionOf` 可为 `null`）应当放行。**不改**。

### 4.3 「客户端 14 处 `response.json() as T`」——现在是 12 处

`rg "response\.json\(\)\s*as" packages/bizsim-pack/src` 现为 12（client 8 个文件）；行号见 ledger §2.3。新 issue 的 AC 要按 12 写，或直接不写死数字。

## 5. 复查后仍然高风险的 4 件事（promote 前要写进 design）

1. **`writeRunSettings` 的锁不能复用 `withLock(runDir)`**：它写的是 workspace 级 `runs/_run-settings.json`；`withLock` 的锁文件在单个 run 内。只有一个 caller（`cockpit/routes.ts:898`），但并发 `locale` 同步/手动保存确会读-改-写。要新 workspace-level lock 或把路径策略定清；还要考虑它现有 sync `Atomics.wait` 阻塞事件循环（最长 2s）的问题。
2. **`RunProjection` → `ProjectionData` 不是可赋值关系**：`ProjectionData.breaker` 只在 routes 的 spread 出现（`routes.ts:424-425`），不在 `RunProjection`；`brief` 的 `DecisionBrief | null` 与 `ProjectionBrief | null` 也无链接。统一方向必须是「一份声明 + 可结构满足」，不是新增一个 converter。
3. **`deriveCurrent` 的删除面**：源内零生产 caller，但 **4 个测试文件**（`state.e2e.ts`、`state-sequence-invariants.spec.ts`、`phase-graph.spec.ts`、`module-surface.spec.ts`）要用它，且 `module-surface` 面 pin 包含它。删它会改 pin，须一起改；不能当"零影响"。
4. **`v7..v14` 的读兼容是主查找表**：`SUPPORTED_SCHEMA_MIN = 7` / `RUN_SCHEMA_VERSION = 14`；W1A 的 `ValidatedBrief`、W1B 的类型收口都只能读旧案，不迁移、不改写（R-028）。任何 "统一 parser" 必须以现有 v7..v14 样本回放为前置。

## 6. 复查通过的抽样（原报告的关键事实仍成立）

- DTO 漂移：`ProcessGateEntry.last: string`（`client/contract/types.ts:268`）vs host `string | null`（`cockpit/process.ts:45`）；`StudioBasisItem.route` 缺；`confidence` 空值类型。仍成立。
- `writeRunSettings` 无锁；`RunSettingsDto` 0 调用者；`_run-settings.json` 三套形状；仍成立。
- `DecisionBrief` 叶子 `unknown` + 索引签名；`ArtifactSink` 只活在 `cockpit/projection.ts`（3 处）；`MAX_SAFE_INTEGER` 只 3 个文件；`invalidatePresentEvidence` 0 调用；`deriveCurrent` 4 个测试文件。仍成立。
- shell seam 的 29 export / egress import 18 / egress-only 17 / 16 共同 commit 全部经 AST 核对（02 research 里已记）。
- 2026-12-26 的 05 研究说的 `response.json()` 14 已是上一轮数字，正确是 12（§4.3）。

## 7. 我建议的 promote 顺序（等你拍板）

1. Owner 点头 3 个名字与「吸收谁」。
2. 把 7 张 `推敲中` 卡改成 3 张：新 issue 里写 `## 吸收` 列全旧卡文件 + 原 bullet 摘要；旧卡按重复合并关闭（0-change、`review: skipped` + review_note 指向新卡）。**或者**先在旧卡上打 `> 合并到 …` 再保留；选哪种我等你定。
3. 对每张新 issue 的 `Change map` 逐个定 change（名字 / capability / class / order）；在那之前 `change_count: pending`。`w3b` 的 `protected` change 必须先有 human approval 才 `待落地`。
4. 先做 **A** 的第一个 change（最小且最高 ROI：DTO 单源或 settings 锁），还是一个 active change 的节奏。

## 8. 还没做/没证实的

- 没改 issue、没改代码；**没有跑 `pnpm test`**（本轮只是文档），`pnpm openspec:check` / `pnpm verify:fast` 在提交前跑。
- 没有逐条 reread 6 张旧卡的每一条源证据（05 的台账仍是它的证据）；只重点复核了会被合并/被修改触发的兼容雷与数值。
- 没做 Design It Twice；shell seam 的 interface 仍未选。
- 没有找 Owner 之外的「谁同意合并」——这点必须你拍板。
