---
topic: preventive-quality-blueprint
intent: 给出为什么探索补洞不收敛的机制诊断、按“删掉的义务/成本比”排序的 4 个有界候选试点、明确不做项与探索退出契约，供用户拍板立项
---

# 预防蓝图：从“靠探索抓 BUG”转向“删事实副本 + 跨消费者必经契约”

## 一、核心诊断：为什么“抓 BUG 抓个没完没了”

结合 `2026-11-21-foundations-and-borrowing.md` 与 `2026-11-21-bsim-recurrence-audit.md` 的一手证据，本仓在 `2026-11-16..19` 持续滚出 100 张缺陷卡的根因，不是测试不够多（目前已有 170+ 测试文件、21 项仓库门禁、`prove-red` 与 14 个 mutant），而是**四处结构性错位**：

1. **防御锁住了“已出事的样本”，没有锁住“同一事实的全部消费者”**。`document-only` 只扫 `src/lib/` 却放过了 `src/cockpit/`；`paths.mjs` 有 `assertContainedPath` 但 `cockpit/routes.mjs` 手写 `lstatSync`；`ledger.mjs` 有 `DECISION_PHASES` 但 `projection.mjs` 另抄一份；`pack-id.mjs` 与 `checks/terms.mjs` 各抄一份 `shippedFiles`。
2. **正确性放在“每个调用者记住要做什么”，而不是放在“必经公共操作”里**。`args.mjs` 把 flag 校验留给 14 个命令各自记；`client/` 把并发序号/错误保旧留给 4 个 hook 各自写；`case-archive.mjs` 把审计与回滚留给 3 个生命周期函数各自拼。这正是 FAQ 30 `05` §2 点名的义务膨胀。
3. **模型可见载体（`presets`/`skills`/`scaffold`）与机器契约（`state`/`gates`）是两张脱钩的皮，且缺真回放**。`BUG-177..181` 证明即使单测与门禁全绿，发给模型的指令仍可能让 H2 彻底不可达；而 `tests/evidence/recorded-turn.spec.mjs` 只是静态读旧日志，没有像 FAQ 29 要求那样用 `dsh-llm-replay` 真跑今天的代码。
4. **探索测试缺少“冻结范围 + 硬预算 + 类级毕业退出”契约**。当探索轮（如 `2026-11-17-exploratory-tree-move.md`）以“继续找下一批边角”作为推进方式，且每次修复只做“单卡 `prove-red` 回归”而非“抽走调用者义务”时，探索永远不会收敛——每修完一处，相邻兄弟路径立刻提供下一批 20 张卡。

**总原则（直接套用 FAQ 30 `05` 的唯一尺子）**：
> 下一阶段不再以“新增多少门禁/规则文档/测试用例数”衡量进步，而以**删掉了哪份事实副本、删掉了哪项调用者必须记住的义务、以及新增成员/命令/消费者是否自动继承已有性质**衡量进步。同时吸取 `ai_dsh_deep_research` A4 盲评失败的教训：**不寄望靠新增纯散文准入清单来改变行为，优先做代码级单一拥有者 + 自动枚举型跨消费者测试 + 接线负控**。

---

## 二、收敛后的立项结构：2 张 Issue 卡（按确定性边界切分，顺序落地）

反思初稿按“4 个故障面”拆成 4 个分散试点的做法：按本仓 [issues-to-openspec.md](../../methods/issues-to-openspec.md) 的规则，**Issue 承载完整意图，OpenSpec Change 才按能力边界切分（且门禁 `checks/gates/openspec.mjs` 约束单 change 最多 2 个 capability、4 条 delta requirement）**。本仓的 P1/P2/P3/P4A 均已通过 HEAD `50a8749` 探针证透，全属确定性、零外部依赖的“删副本 + 接唯一拥有者 + 补动态矩阵”；真正存在构建/clean-clone 不确定性的只有 P4B（真实 `dsh-llm-replay`）。

因此全部诉求直接收敛为 **2 张 Issue 卡**，落地时严格串行推进：

| 顺位与卡 | 覆盖复发链与 Change 拆分 | 在生产源头删掉什么义务 | 可执行保障（自动扩张 + 独立 oracle + 负控） | 边界 / 不承诺 |
|---|---|---|---|---|
| **Issue 1（首发）**<br/>[preventive-single-owners](../../_archive/issues/2026-11-21-preventive-single-owners.md)<br/>（3 个 Change 串行：`1/3 → 2/3 → 3/3`） | **Change 1/3 `cli-declarative-boundaries`**（R1；能力：`deployment` + `run-protocol`） | 删除全局手维护 `BOOLEAN_FLAGS` 与 14 个命令中散落的 `flags.*` 强转/`requireText`/路径角色自检；由单一命令规格表驱动解析、arity、类型与路径角色 | 从 `cli.mjs` 注册表自动枚举全部命令与 flag 的动态边界矩阵（无值 flag、布尔后接位置参数、未知 flag、错位路径角色）+ CLI 接线 mutant | 无值 flag 统一按 usage error 拒绝（明示兼容收紧）；不引入第三方 CLI 框架 |
| （同 Issue 1） | **Change 2/3 `carrier-grammar-surface-contracts`**（R2 文法 + R5 + R6-4A + R7；能力：`run-gates` + `distribution`） | 合并 `pack-id.mjs` 与 `checks/terms.mjs` 的双份 `shippedFiles`；修复 `document.mjs` 注释内围栏与行内代码 `` `<!--` `` 交互；从机器权威表派生 `presets/`/`scaffold/` 的阶段可达性、必填节与模板存在性契约，替代事后零散正则 | `pack-id`/`terms`/`pnpm pack --dry-run` 三方动态矩阵（含 dotfile、裸目录、`!` 排除、新增成员）；`document.mjs` 组合文法性质套件；跨载体自动派生契约；`checks/mutants/run.mjs` 新增接线 mutant | 不改 Markdown 作为人类可读载体，不建 JSON 双正本；不新建仓库门禁或总账 |
| （同 Issue 1） | **Change 3/3 `cockpit-single-owner`**（R2 通道 + R3 + R4；能力：`cockpit`） | `document-only` 扩扫 `src/cockpit/`，删除 `projection.mjs`/`process.mjs` 手写 `.split('|')`、原始 `validation_verdict` 正则与私有 `PHASES`/`PHASE_GATES`/`pendingHitl` 副本（**D 策略：共享解码，保留 cockpit 只读不抛错 vs gate fail-closed 各自失败政策**）；`finalRoute` 接 `assertContainedPath(..., { rejectSymlinks: true })`；`src/client/` 抽出单一最新胜出/代际异步资源控制器统一 4 个消费面 | 同一批好/坏文档与父目录 symlink 夹具对照验证 gate 与 cockpit；受控 Promise 交错并发套件覆盖 4 个客户端消费面；`cockpit` 接线 mutant | `pendingHitl` 与 `ledger.mjs` 对齐（`basis` / `reviewed`）属于显式行为修正，通过 `cockpit` delta spec 确认；不引入第三方前端状态库 |
| **Issue 2（次发）**<br/>[keyless-llm-replay](../../_archive/issues/2026-11-21-keyless-llm-replay.md)<br/>（`change_count: pending`，先 ≤1 日尖峰） | **P4B**（R6 静态伪回放；候选能力：`host-boundary`） | 将 `tests/evidence/recorded-turn.spec.mjs` 从“静态读旧 JSONL”升级为经 pinned `vendor/dsh` `dsh-llm-replay` 实际驱动当前 `packages/bizsim-pack` 装配与工具的 Tier-1 `keyless` 回放 | 独立 `workspace.expected/` 世界状态断言 + 故意破坏当前 preset/装配的负控必红 + 零外网请求证明 | 与 Issue 1 解耦：若强依赖重型 `vendor:build` 且破坏 clean-clone 契约，则以 0-change 诚实记录 no-go 边界并降级标注静态测试，不拖累 Issue 1 归档 |

---

## 三、明确否决的做法（防止越治越重）

对照 FAQ 30 `04`/`05` 与两兄弟仓经验，下列五类方案明确**不采用**：

1. **否决新增“第 22 个通用质量门禁”或“全仓缺陷/守卫总账”**：本仓已有 21 项仓库门禁、`CHARTER.md`、`docs/spec-trace.md`、`suite-census.json` 与 `checks/mutants/run.mjs`。新资产直接进入既有 `tests/` 车道和 `checks/mutants/run.mjs`，不造第二套 runner 或台账。
2. **否决靠新增大段散文“准入规则 / 提醒清单”来防复发**：`ai_dsh_deep_research` 的 A4 盲评已给出实证反例——冷上下文的纯散文规则既难稳定触发又难审计。对 `_backlog/methods/bug-fix.md` 或 `docs/testing.md` 只做极少量外科修订（见下节探索退出契约），绝不靠加文档替代代码所有权。
3. **否决引入全仓新 Schema 框架或把 Markdown 产物全改为 JSON 双写**：Markdown 是本仓面向人类决策者的既有载体；优先统一已有 `document.mjs` 通道与跨消费者共享解码（D 路线），不凭空制造第二份正本。
4. **否决把 `keyless` 回放或门禁全绿包装成“模型推演质量已证明”**：严格遵守 FAQ 29 与 `docs/evaluation.md` 的四不等式（`mounts ≠ behaves ≠ installs ≠ approved`），模型推理与决策质量仍归 L3/L4 与独立业务评审。
5. **否决一次性拉通 P1–P4 做大重构**：按 `ai_dsh_company` 与 `ai_dsh_deep_research` 共同验证的节奏，**每次只批准并交付一个有界切片**，验证它确实删掉了义务且在真实 runner 下见过负控变红，再决定是否启动下一片。

---

## 四、把探索测试从“无底洞”收成“有界发现环”

即使 P1–P4 落地，探索性测试仍有价值——但它的角色必须从**“替缺失的契约兜底抓 BUG”**改回**“在预算内检验新假设”**。建议在后续立项时将以下四条写入既有方法入口（不新开流程层）：

1. **先冻结命题与预算，不设“最少找 N 个 BUG”配额**：每轮探索只声明 1–2 个具体风险轴（例如“新增命令的 flag 边界”或“v12 schema 迁移兼容”）与固定时间/样本预算；允许产出为 `confirmed / refuted / unknown`；预算耗尽即收口，不因“感觉还能再找”自动续轮。
2. **每条发现必须做“类级毕业”归因，而不仅是单卡红绿**：修复时除既有 `prove-red` 外，回答 FAQ 30 `05` 的核心问题——**这次把哪份事实副本或哪项调用者义务删掉了？还是只补了一个点位？** 若连续出现同家族第 2 个消费者/入口逃逸，强制先做“单一拥有者 + 动态矩阵”，暂停继续零散刷卡。
3. **收尾核对消费者清单与接线负控**：把 `checks/mutants/run.mjs` 从 2026-11-14 的静态 14 条演进为“每个核心不变量 1 条实现 mutant + 1 条消费者接线 mutant”（例如：删去 `cockpit` 对 `document.mjs` 的调用、删去 `finalRoute` 对 `assertContainedPath` 的调用、删去命令对 `args` schema 的调用）。
4. **探索卡明确退出条件**：当某一风险轴已由 P1/P2/P3/P4 之一完成单一拥有者收敛与负控验证后，停止针对该轴的主动探索轮；**只有在新入口、新消费者、新语法/schema 版本或真实逃逸出现时才重开对应命题**。对于当前已滚动至 1860 行的 [2026-11-17-exploratory-tree-move](../../issues/2026-11-17-exploratory-tree-move.md)，建议在决定首个预防试点后顺势为其收口退出，不再继续无限追加轮次。

---

## 五、立项与顺序执行路线（已定性）

2026-11-21 经用户确认收敛为 **2 张 Issue 卡、顺序落地**：

1. **先落 [2026-11-21-preventive-single-owners](../../_archive/issues/2026-11-21-preventive-single-owners.md)（`待落地`，3 changes 串行）**：
   - `1/3` `cli-declarative-boundaries` → `2/3` `carrier-grammar-surface-contracts` → `3/3` `cockpit-single-owner`，逐个开单、实施、验证、独立盲审并归档；
2. **再落 [2026-11-21-keyless-llm-replay](../../_archive/issues/2026-11-21-keyless-llm-replay.md)（`推敲中`，`change_count: pending`）**：
   - Issue 1 收口后执行 ≤1 日可行性尖峰，按实测结果决断为 1-change 落地或 0-change 降级收口。
3. **探索卡收口**：在 Issue 1 实施期同步明确活跃探索卡 [2026-11-17-exploratory-tree-move](../../issues/2026-11-17-exploratory-tree-move.md) 的退出条件，不再无界续轮。
