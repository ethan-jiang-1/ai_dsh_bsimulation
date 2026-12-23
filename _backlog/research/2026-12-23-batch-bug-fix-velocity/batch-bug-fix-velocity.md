---
topic: batch-bug-fix-velocity
intent: 复盘 Waves 1-4 落地后 Round 6/7 批量修 bug 仍慢（~1/3 速度）的 5 个剩余结构根因，并给出不破 R-050/R-061 底线的 3x 提速架构与拆卡蓝图
---

# 批量修 Bug 效能复盘：为何 Waves 1-4 后仍只有约 1/3 速度

## 1. 与前两轮复盘的承接关系（不重复造轮子）

仓库此前已有两次系统复盘（均已归档，本篇在其之上继续深挖）：

- [2026-12-21-round3-closeout-speed-retro](../../_archive/research/2026-12-21-round3-closeout-speed-retro/README.md)：Round 3（46 bug，5h32m，`~7.2 min/bug`）定位出编排问题（评审回环 + 反复跑全量 lane + 无 timebox）。
- [2026-12-22-closeout-tail-anatomy](../../_archive/research/2026-12-22-closeout-tail-anatomy/README.md)：通过 Waves 1–4 落地了并发锁/工作树隔离、单一路径路由 + 内容寻址收据 `tools/dev/closeout-receipt.ts`、`pnpm closeout` 单入口和 `R-061`。

**核心问题**：既然 Waves 1–4 已经全部归档，为什么在 2026-12-23 的 Round 6（94 bug，2h20m）和 Round 7（前 3 个 change，57 bug）里，**写完代码只占 ~25%，收尾/补丁/评审/验证仍占 ~75%**？

完整原始时间戳与缓存取证见 [2026-12-23-round6-round7-measurements.md](2026-12-23-round6-round7-measurements.md)。

**这不是 Round 6/7 才出现的问题**：同题复盘 6 天内已有 3 次（Round 3 retro → tail-anatomy → 本卡）；per-card 反向补丁税自 2026-11-16 起累计 98 次提交、早于第一波大规模猎虫一个月；已有机制（verify:closeout、reverse-patch 生成器、batch prove-red、receipt 缓存）逐个审计的结局见 [2026-12-23-recurrence-history.md](2026-12-23-recurrence-history.md)（逐波时间线、失败模式复发台账 M1–M8、已试机制结局表）。

## 2. 结论摘要

**OpenSpec 模板本身只贡献了 ~20% 的摩擦；真正的 3x 速度折损来自 5 个未被 Waves 1–4 解决的结构性病根：**

1. **工具链“造了没用”+ `docsDigest` 设计让收据缓存一改文档就全废**（`receiptHits = 0`）
2. **反向补丁静态拷贝到 Markdown 卡片，产生 `O(N × R)` 的刷新税（第二事实源）**
3. **`prove-red --batch` 是伪批处理：同补丁不去重、跨文件不并行、只验不写、退出偶发挂起**
4. **验证与评审的工序顺序错配，且 30 卡大单把返工爆炸半径放大了 3 倍**
5. **跨多个 bug change 的“波次级重复全量验证”与手工 3 处元信息同步**

## 3. 五大根因深度拆解（附源码坐标）

### 根因 A：`closeout` 收据缓存实际上从未被 Round 6/7 命中

- **实测事实**：`runtime/reports/closeout/history.jsonl` 最后一条停在 `2026-12-22T15:56:13Z`；其中全部 6 条记录 **`receiptHits` 都是 `0`**（成功耗时 `117s` / `381s` / `398s`）。`runtime/cache/closeout-receipts/` 中仅有 4 个 12-22 的 JSON，**Round 6 全部 5 个 change 与 Round 7 前 3 个 change 一次都没走 `pnpm closeout -- --apply`**。
- **结构原因**：在 [closeout-receipt.ts](../../../tools/dev/closeout-receipt.ts#L59) 中：
  - `DOCS_FIXED_ROOTS = ['docs', 'openspec', '_backlog', '_dist']`
  - 除 `test:client:whole` / `test:page` / `test:evidence` / `test:entry` 外，**`test:spec`（~64s）、`test:e2e`（~98s）、`verify*`、`test:checks` 全部绑在 `fullPassed`（`${docsDigest}::${commandKey}`）上！**
  - 这意味着只要往 `_backlog/bugs/*.md` 写入反向补丁、或者往 `openspec/changes/*/tasks.md` 写入 `Delivery Record` 和评审记录，**哪怕一行代码没变，`docsDigest` 也会变，整轮 `test:spec` 和 `test:e2e` 收据缓存全部击穿**。
  - 这也是为什么 agent 倾向于手工跑 `git commit` + `verify:fast` + `openspec:archive`，绕开了 `closeout`。

### 根因 B：把反向补丁“静态拷贝”进 bug 卡，形成第二事实源（Refresh Tax）

- **实测事实**：
  - Round 6 的 5 个 change **每一个**都出现了 1–3 次 `docs(backlog): refresh reverse patches after review fixes` 提交（累计 8 次刷新提交）；
  - Round 7 Change 1 与 Change 2 也反复因 review 修 1 行代码而重建反向补丁（且使用 `.trimEnd()` 截掉末尾单空格上下文行还会制造 `corrupt patch`）。
- **结构原因**：
  - [prove-red.ts](../../../tools/backlog/prove-red.ts#L244-L259) 和 [card.ts](../../../tools/backlog/card.ts#L678-L692) 要求每张 bug 卡的 `## 红绿证据` 内嵌静态 `diff` 文本块；
  - 只要代码因为 review / `oxlint` / `complexity` / `dup` 改动哪怕 1 行，所有触碰该文件的卡片里的 `diff` 立刻腐烂，必须重算 → 重写卡片 → 重新 commit → 重跑 `prove-red`；
  - **本质**：这是仓内反复批判的“第二事实源”。权威事实源本来就是 Git（`base..end` + `paths`）。

### 根因 C：`prove-red --batch` 是伪批处理（串行 × 不合桶 × 只验不写）

- **源码事实**（[prove-red.ts](../../../tools/backlog/prove-red.ts#L437-L526)）：
  1. **同补丁/同文件不去重**：Round 7 Change 3 里有 3 张卡都回退 `profile-patch.ts`、3 张都回退 `decisions.ts`、2 张都回退 `what-if.ts`、`doctor.ts` 被 3 张卡共用。当前实现仍逐卡执行 30 次 `git apply --check` → `git apply` → `invalidateFile` → `vitest.runTestFiles([target.file])` → `git checkout` → `git clean`。
  2. **不按 test file 并发**：当一个 cluster 同时包含 `.spec.ts` 与 `.e2e.ts` 时仍是单核串行。
  3. **末尾全量重跑 clean baseline**：每张卡跑完前已验一次 clean baseline，末尾还要再跑一遍 `allTitles` 全量基线。
  4. **只读不回写**：`prove-red` 通过后不自动把真实 `RED`/`GREEN` 首行摘要写进卡片 `## 红绿证据`（也不匹配 [archive-change.ts](../../../tools/openspec/archive-change.ts#L134-L143) 的 `extractBugProveRedNote` 格式），迫使 agent 再写一次性脚本或逐张调 `node tools/backlog/move.ts`（30 卡 = 60 次 Node 子进程启动 + 容易引发 shell 反引号展开事故，如 Round 6 `572db871`）。
  5. **句柄未释放风险**：batch 输出完结果后偶发挂起，需要人工强杀。

### 根因 D：工序顺序错配 + 30 卡单批爆炸半径

- **实测事实**：
  - Round 7 Change 3 写完 30 个 bug 代码 + 测试仅用 **14 分钟（~28s/bug）**；
  - Change 1（14 卡）收尾 **39m35s**，Change 2（13 卡）收尾 **38m27s**（其中 `BUG-1066` 反复修测试 fixture 试错占了 **34m**）；
  - Change 3 把 30 张跨域卡绑进一个 change：review 打回 4 个 blocker + `prove-red` 报 4 张未咬住 → **整批 30 张卡的 patch/验证/归档全部锁死重来**。
- **典型错配顺序**：
  - 当前坏顺序：`实现 → 跑全量 spec/e2e → 提交 → 手工贴补丁 → prove-red + review → 打回 → 修代码 → 重跑 build/oxlint/dup/complexity → 重刷补丁 → 重跑 spec/e2e + prove-red`
  - 应有顺序：`实现 → 精准测试 + fast lint/dup/complexity (3s) → 独立 review → 一次修完 blocker → 单次 prove-red（按补丁合桶并自动落证据）→ 单次全量/波次验证（仅 codeDigest 变更才跑）→ 1 条 closeout 自动关完所有 carried 卡`

### 根因 E：OpenSpec 元信息手工 3 处同步 & 缺少“波次级全量收口”

- [new-change.ts](../../../tools/openspec/new-change.ts#L1-L120) 接收了 `--issue` 和 `--carried`，却**不自动**从卡片生成 `design.md` 的 `## Bug cluster` 表格，也**不自动**把 `## 修复关联` 的路径去重填入 `tasks.md` 的 `归属文件`；
- [archive-change.ts](../../../tools/openspec/archive-change.ts#L373-L405) 虽然已经支持一次归档自动关闭所有 carried `已落修` bug 卡，但依赖每张卡已正确填写 `extractBugProveRedNote` 可识别的格式，导致实际操作中常退化成手动循环调用 29 次 `move.ts`；
- [openspec.ts](../../../checks/gates/openspec.ts#L604) 强要求每个碰 `src/`/`scripts/` 的 change 在 `Delivery Record.实际跑了什么` 中同时写出 `test:spec` 与 `test:e2e`，没有针对“连续修 4–5 个文件不相交 change 的 bug-fix wave”提供波次级单次全量收口模式。

## 4. 目标方案：在不降低 R-050 / R-061 质量底线下提速 3x

### 方案总览（按 ROI 排序）

| 优先级 | 改造项 | 解决哪个根因 | 预估收益 | 风险 / 边界 |
|---|---|---|---|---|
| **P0-1** | **拆分 `closeout-receipt.ts` 缓存键**：将“业务/测试/门禁代码”的 `test:spec`、`test:e2e` 与纯 `_backlog/bugs/*.md` / `tasks.md` 进度更新解耦（或单独建 `doc-maps` 轻量收据，避免补丁/评审记录击穿 `test:e2e`） | 根因 A | 单 change 省 **2–4 min**，让 `receiptHits` 从 `0%` 升至 `>80%` | 严守 R-053/R-061：`doc-structure.spec.ts` 与 `spec-trace.spec.ts` 仍按 `docsDigest` 校验；只有无关 Markdown（如 `review_note` / `## 红绿证据`）不击穿 `test:e2e` |
| **P0-2** | **`prove-red --batch` 真批处理升级**：(a) 同补丁签名/同 touched 文件合桶，1 次 `git apply` + 1 次 `testNamePattern="t1\|t2\|t3"`；(b) 支持 `--write-cards` 自动回写 `extractBugProveRedNote` 兼容证据；(c) 显式释放句柄/强制 clean 退出 | 根因 C | 30 卡 `prove-red` 耗时降 **40–60%**，消除手写脚本与挂死 | 保留每卡独立 RED/GREEN 断言（绝不继承主卡结论，严守 R-050） |
| **P0-3** | **消灭反向补丁第二事实源**：允许卡片用 **声明式 Git 引用**（`fix_base` + `fix_head` + `paths`）替代静态内嵌 `diff` 文本；`prove-red` 运行时自动 `git diff -R` 提取并校验 `git apply --check`。仅在归档压缩/需要离线可读时固化 | 根因 B | 彻底消灭 `refresh reverse patches` 提交与 `.trimEnd()` 截断 bug | 兼容旧卡静态 `diff` 块；`reverse-patch.ts` 增加 `--change <id> --write` 作为过渡模式 |
| **P0-4** | **`move.ts --batch` + `new-change.ts` 自动填表**：单进程批量流转卡片；`openspec:new --carried` 自动从卡片生成 `design.md` `Bug cluster` 表和 `tasks.md` `归属文件` | 根因 E | 省掉 60 次 Node spawn 和 3 处手工抄表错误 | 不新增事实源，卡片仍是唯一标题/回归/关联源 |
| **P1-1** | **固化高效工序 & 单 Change 粒度规范（8–15 卡、同测试文件）**：写入 `openspec/methods/bug-fix.md` 与 agent 流程：review 前绝不跑全量 `spec/e2e`；实现期提前跑 `oxlint --config .oxlintrc.staged.json && pnpm dup && complexity` | 根因 D | 返工爆炸半径降 **2–3x**，消除 commit 乒乓 | 无代码风险，文档/流程立竿见影 |
| **P1-2** | **可选：Wave Closeout 模式**：同波次多个文件不相交的 bug change 允许逐个以“受影响精准套件 + `prove-red` + 独立 review”归档，由波次最后一个收口节点统一执行 1 次全量 `test:spec + test:e2e` | 根因 E | 5-change 波次少跑 **4 次** `test:e2e`（省 ~6.5 min） | 需先明确 `checks/gates/openspec.ts` 与 CI/push 门禁的责任契约；单 change 独立合入时仍走全量 |

### 明确不做（红线守恒）

- 不恢复 `fix: direct`（严守 `R-050`）。
- 不允许 carried bug 卡继承主卡的泛化 `review_note`（每卡必须有自己的独立 `prove-red` RED/GREEN 记录）。
- 不取消 `seam: gate|protocol|state` 的独立子代理 review（`reviewer: subagent:<id>`）。
- 不修改 `vendor/dsh/`。

## 5. 预期量化效果

以 Round 7（68 bug）同规模为基准：

| 阶段 | 现状（Round 6/7 实测） | 改造后目标 |
|---|---|---|
| 实现 + 精准测试 + fast 静态检查 | ~35–45 min | ~30 min（无 commit 乒乓） |
| 反向补丁生成 & 刷新 | ~15–25 min（多轮手工刷新） | **~1 min**（声明式引用 / `--change --write`） |
| `prove-red --batch`（多轮返工 + 串行 + 挂死） | ~30–45 min | **~5–8 min**（合桶 + 自动回写 + review 后只跑 1 次） |
| 全量 `test:spec` + `test:e2e` | ~15–25 min（重复跑 4–8 次） | **~3 min**（收据解耦 + 波次单次收口） |
| 归档 & 关 68 张卡 | ~10–15 min（逐卡 `move.ts`） | **~1 min**（`closeout --apply` 自动关 carried 卡） |
| **总计（68 bug）** | **~1h45m–2h35m** | **~40–45 min（提速 ~3x）** |

## 6. 建议拆卡路线（待用户审定后建 issue）

1. **Issue 1（P0，最高 ROI）**：`closeout-receipt` 收据键解耦（防止 `_backlog` / `Delivery Record` 变更击穿 `test:e2e`）+ 强制让 `pnpm closeout` 成为默认收尾路径。
2. **Issue 2（P0）**：`prove-red --batch` 补丁签名合桶 + `--write-cards` 自动回写（对齐 `extractBugProveRedNote`）+ 退出句柄清理 + `move.ts --batch` + `reverse-patch.ts --change --write`。
3. **Issue 3（P0/P1）**：`BUG card` 支持声明式 Git 引用（消除静态反向补丁第二事实源）+ `openspec:new --carried` 自动填充 `Bug cluster` / `归属文件`。
4. **Issue 4（P1，策略可选）**：更新 `openspec/methods/bug-fix.md` 固化“8–15 卡同测试文件 + Review 先于全量验证”工序；评估是否增加 `wave-closeout` 模式放行单 change 精准测试。
