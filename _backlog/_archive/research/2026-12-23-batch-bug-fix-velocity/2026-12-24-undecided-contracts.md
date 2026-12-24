---
topic: batch-bug-fix-velocity
intent: 核对 2026-12-24 六项未决方案（收据键、反向补丁证据、closeout 入口、prove-red 批处理、波次收口、拆卡边界）的一手源事实，并给出可验收结论；结论落到 issue，不改产品代码
---

# 时点核对：六项未决契约（2026-12-24）

本轮只读仓内一手源与 git 历史。未运行 `pnpm test` / `pnpm closeout` / `pnpm verify` / `pnpm backlog:prove-red`。

活文档 [batch-bug-fix-velocity.md](batch-bug-fix-velocity.md) 的 2026-12-23 主张以本页为准。[2026-12-23-round6-round7-measurements.md](2026-12-23-round6-round7-measurements.md) 与 [2026-12-23-recurrence-history.md](2026-12-23-recurrence-history.md) 保留当时观察，不回写。

## 1. 收据键

### 当前键

- `codeDigest` 覆盖代码、测试、门禁、工具、探针、快照、工作流、根配置、`packages/bizsim-pack/lib/`、`vendor/dsh` gitlink 与 `process.version`。`docsDigest` 覆盖 `docs/`、`openspec/`、`_backlog/`、`_dist/` 与根 `*.md`。实现在 [`tools/dev/closeout-receipt.ts`](../../../../tools/dev/closeout-receipt.ts) `:7-16`、`:62`、`:228-235`。文件头注释 `:10` 漏写 `_dist`，实现与 [`tests/checks/dev/closeout-receipt.test.ts`](../../../../tests/checks/dev/closeout-receipt.test.ts) `:115-120` 都把 `_dist/安装手册.md` 计入 `docsDigest`。
- 代码键命令只有 `test:client:whole` / `test:page` / `test:evidence` / `test:entry`（`closeout-receipt.ts:64-69`）。`verify*`、`test:docs`、`test:spec`、`test:e2e`、`test:checks`、`test`、`test:coverage`、`doc-maps` 走 `${docsDigest}::${commandKey}`（`:14-16`、`:301-302`）。
- `test:e2e` 不是代码键（`closeout-receipt.test.ts:158-161`）。`test:docs` 不盖 `doc-maps`；只有跑过 `doc-structure.spec.ts` 与 `spec-trace.spec.ts` 的 `test:spec` / `test` / `test:coverage` 才盖（`closeout-receipt.ts:18-21`；测试 `:89-99`）。
- `CI` 或 `--no-cache` 绕过收据；摘要失败则失开去跑检查（`closeout-receipt.ts:18`、`:199-203`）。

### 命令读集

- `pnpm test:spec` 跑的是 spec 车道：`*.spec.ts`，in-process，不起子进程（[`docs/engineering/testing.md`](../../../../docs/engineering/testing.md) `:14`；[`checks/test/lanes.ts`](../../../../checks/test/lanes.ts) `:37-41`）。当前 `tests/` 下有 180 个 spec 文件，其中 150 个直接 import pack/`src`。Round 7 Change 3 Delivery Record 记的是 `pnpm test:spec` (178/178 passed)（[`tasks.md`](../../../../openspec/changes/archive/2026-12-23-round7-gates-cli-and-unit-truth/tasks.md) `:23`）。少数契约 spec 也读文档：[`tests/contracts/doc-structure.spec.ts`](../../../../tests/contracts/doc-structure.spec.ts) `:87` 读 `docs/reference/spec-trace.md` 与 `openspec/triggers.md`。`tests/**/*.spec.ts` 里的 `_backlog` 出现是文档文本断言，不是读活 `_backlog/bugs` 卡片。
- `pnpm test:e2e` 跑的是 e2e 车道：`*.e2e.ts`，spawn 产品或脚本（`testing.md` `:15`）。当前有 69 个 e2e 文件。[`tests/lib/cockpit/retired-entry-carrier.e2e.ts`](../../../../tests/lib/cockpit/retired-entry-carrier.e2e.ts) `:24-37`、`:54-59` 读 `openspec/specs/cockpit/ui/spec.md`、`docs/architecture/cockpit.md`、`packages/bizsim-pack/src/client/README.md` 与活动 change 的 cockpit/ui delta。该扫描排除 `_backlog/`；Delivery Record 所在的 `tasks.md` 不在这份 e2e 读集。
- `test:docs` 套件清单在 [`checks/test/docs-suites.ts`](../../../../checks/test/docs-suites.ts) `:7-28`，含 `doc-structure.spec.ts`，不含 `spec-trace.spec.ts`。清单里的 [`tests/checks/verify/verify-entry.test.ts`](../../../../tests/checks/verify/verify-entry.test.ts) `:5-6`、`:139-183` 读 `checks/` 与 `tools/`，所以 `test:docs` 也不是纯 `docs/` + `openspec/` 命令。
- `verify` / `verify:fast` 读 `_backlog`。[`checks/gates/process.ts`](../../../../checks/gates/process.ts) 要求 `_backlog/issues|bugs|research`；[`checks/gates/docs-links.ts`](../../../../checks/gates/docs-links.ts) `:221-226` 走活 Markdown；[`checks/gates/openspec.ts`](../../../../checks/gates/openspec.ts) 读活卡与活动 `tasks.md` Delivery Record；[`checks/gates/hygiene.ts`](../../../../checks/gates/hygiene.ts) `:300-314` 读全部跟踪文本，含 `_backlog`。
- 因此：改 `_backlog/bugs/*.md` 的反向补丁或 `review_note`，或改 `tasks.md` Delivery Record，**可以**改变 `verify` 结果；**没有证据**表明它们会改变 `test:spec` 或 `test:e2e` 结果。当前收据仍因整棵 `docsDigest` 让这两条 lane 一起失效。代码改动会改 `codeDigest`，收据文件槽 `<codeDigest>.json` 换掉，所以 `test:spec` / `test:e2e` 今天已经会随代码失效（`closeout-receipt.ts:3`、`:248-249`；测试 `:128-135`）。

### Round 6/7 `receiptHits = 0`

- [`runtime/reports/closeout/history.jsonl`](../../../../runtime/reports/closeout/history.jsonl) 仍是 6 行，全部 `receiptHits: 0`，最后一条 `2026-12-22T15:56:13.537Z`。只有 `applyCloseout` 写这个文件（[`tools/openspec/closeout.ts`](../../../../tools/openspec/closeout.ts) `:82-90`、`:479`）。
- Round 6/7 归档提交在 2026-12-23。各单 Delivery Record 的 `实际跑了什么` 都没有 `pnpm closeout -- --apply`。pack 单多数写了 `pnpm test:spec` / `pnpm test:e2e`；harness 单写了豁免。例：[Round 7 Change 3 tasks.md](../../../../openspec/changes/archive/2026-12-23-round7-gates-cli-and-unit-truth/tasks.md) `:23`。[Round 7 Change 2 tasks.md](../../../../openspec/changes/archive/2026-12-23-round7-host-fences-and-session-lifecycle/tasks.md) `:26` 只在 `未执行的检查` 里提到后来的 “Round 7 closeout sweep”，不是已经调用 closeout。
- 当前缓存有 7 个 JSON：4 个 12-22 命令收据，3 个 12-23 晚间只有 `doc-maps` 戳。这与 `openspec:archive` 走 `runDocMapsGuardWithReceipt`（[`tools/openspec/archive-change.ts`](../../../../tools/openspec/archive-change.ts) `:446-459`）一致，不写 `history.jsonl`。
- 结论：Round 6/7 的零命中，历史原因是 **没有调用** `pnpm closeout -- --apply`。`docsDigest` 把 `_backlog` 写入也键进 `test:spec` / `test:e2e`，是后来真正走 closeout 时的结构问题，不是 12-23 零命中的已发生原因。

### 可验收结论

后来若拆键，验收条件是：

1. 每条命令的键覆盖它实际读到的字节。
2. `verify*` 仍键入 `_backlog` 卡片与活动 `tasks.md`。
3. `test:spec` 仍键入代码/测试字节，并键入它读的 `docs/` + `openspec/` 字节。未读的 `_backlog` 卡片正文、反向补丁、Delivery Record 可以不进 spec 键。
4. `test:docs` 键入它的 `DOC_SUITES` 实际读到的字节，包括那些套件读到的 `docs/`、`openspec/`、`checks/`、`tools/`。
5. `doc-maps` 键入它读的 `docs/` + `openspec/` 字节。
6. `test:e2e` 仍键入代码字节，并键入它读的 `docs/` + `openspec/` 字节；未读的 `_backlog` 卡片正文、反向补丁、Delivery Record 可以不进 e2e 键。
7. `test:e2e` 不能改成代码键；`test:spec` 不能改成文档键。
8. 收据仍是字节摘要；`CI` / `--no-cache` 仍绕过；`pack-install` 不跨提交复用（R-053）；`doc-maps` 盖章来源不变（R-061）。

不可接受：把 `test:e2e` 改成代码键；把 `test:spec` 改成只键 `docs/` + `openspec/`；从 `verify*` 键里拿掉 `_backlog` / `tasks.md`；跨提交复用陈旧 `pack-install` 报告；在 `CI` / `--no-cache` 下命中收据；让 `verify*` 或 `test:docs` 盖 `doc-maps`。

## 2. 反向补丁证据契约

### 当前活卡契约

- 活 `已落修` / 活 `已修` 必须有 `## 红绿证据` 里的围栏 reverse `diff`、`先红` / `后绿` / `变异`、永久回归、系统路径。读取在 [`tools/backlog/card.ts`](../../../../tools/backlog/card.ts) `:636-655`：只剥首尾换行，不 `trim()` / `trimEnd()`。校验在 `:681-710`。
- [`checks/gates/openspec.ts`](../../../../checks/gates/openspec.ts) `:1818-1821` 只对未归档且状态为 `已落修` / `已修` 的卡跑 `redGreenErrors`。归档卡跳过这道门。
- [`tools/backlog/prove-red.ts`](../../../../tools/backlog/prove-red.ts) 从这道围栏取补丁，在 HEAD 的丢弃工作树里 `git apply`，不读 git 引用，不写卡。
- [`tools/backlog/reverse-patch.ts`](../../../../tools/backlog/reverse-patch.ts) `:5-13`、`:106-134` 只打 stdout，没有 `--write`。
- R-050（[`openspec/rejected/repo.md`](../../../../openspec/rejected/repo.md) `:44-49`）要求每张卡走 fix change，并有逐卡 `prove-red` RED→GREEN；冻结归档不可改写。它没有规定反向补丁必须是静态围栏副本。

### Git 引用能否满足 R-050

能，前提是读卡器仍能为每张卡产出 RED 再 GREEN，并且归档仍冻结。今天的活卡门、`prove-red`、归档关卡都还不认只有 `fix_base` / `fix_head` / `paths` 的卡。

归档后若还要 L0 重放 `prove-red`，冻结卡仍必须带着当时能 `git apply --check` 的反向补丁，或带着可达的 git 对象。`prove-red` 总是对当前 HEAD apply，不对 `fix_head` apply。后来改同一文件可以让冻结补丁失效；回写归档卡会碰 R-050。

### 刷新税与 `.trimEnd()`

- Round 6 有 8 次 refresh 提交，覆盖 5 个 change：`0c9f0c67`、`268e30ff`、`fa31ad0b`、`88e7dad8`、`941ccf0f`、`157759c1`、`5422ffdd`、`faf94426`。
- Round 7 Change 3：`c2ea0414` 10:59:56，提交说明写 refresh 8 patches，`git show --stat` 是 30 张卡。这是 Change 3 第一次把 `已落修` 与补丁写上卡。
- Round 7 Change 4：`db2d01bf` 11:08:24 refresh 5 patches。
- Round 7 Change 1 / Change 2：卡片补丁第一次出现在归档提交 `eb005a81` / `4094cfb0`。归档前样本卡仍是 `修就绪` / `调查中`，没有独立 refresh 提交。
- `git log -S trimEnd -- tools/backlog/card.ts tools/backlog/prove-red.ts` 为空。当前读取器已经只剥换行。研究笔记里的「Round 7 C1 `.trimEnd()` 切坏 2 份补丁」没有对应的 12-23 git 提交。

### 可验收结论

后来可以保留静态围栏；也可以让活卡用 git 引用当反向补丁来源，只要 `prove-red` 仍逐卡打出 RED 再 GREEN。归档时要么冻结围栏，要么冻结引用并保住对象可达。

不可接受：去掉逐卡 `prove-red`；一个 cluster 共用一条 RED/GREEN；`fix: direct`；回写已归档卡去刷新腐补丁。

## 3. closeout 入口

- 当前文档同时允许 `pnpm closeout -- --apply` 与 `pnpm openspec:archive <change> --issue <card> --close --review ...`（[`docs/engineering/dev-loop.md`](../../../../docs/engineering/dev-loop.md) `:170`；[`openspec/methods/bug-fix.md`](../../../../openspec/methods/bug-fix.md) `:151-155`）。
- [`_backlog/bugs/README.md`](../../../../_backlog/bugs/README.md) `:93-97` 仍写逐张 carried 卡重复 archive 并带各自 `--note`。实现已经能一次关掉带有逐卡 RED/GREEN 的 carried 卡（`archive-change.ts:373-399`）。
- `pnpm closeout -- --apply` 调用同一条 archive 路径，`close: true`，不传 `carriedNotes`（`closeout.ts:436-446`）。carried 卡只能从自己的 `review_note` 或 `变异` 行取证。
- `extractBugProveRedNote` 要求文本同时含 `backlog:prove-red`、`RED`、`GREEN`（`archive-change.ts:126-142`）。缺证据时卡进 `skippedCarried`，archive / closeout **不因此失败**（`archive-change.ts:385-388`；`closeout.ts` 不检查 `skippedCarried`；[`tests/checks/openspec/closeout.test.ts`](../../../../tests/checks/openspec/closeout.test.ts) `:331-338`）。
- Round 7 Change 3：`768282a1^` 上 30 张活卡的 `变异` 行全部没有 RED/GREEN，也没有 `review_note`。当时的 `变异` 只写 `pnpm backlog:prove-red <card>`（反向补丁见下），`extractBugProveRedNote` 会返回 null。`768282a1` 归档 change，并把 26 张卡改成 `已修`，这 26 张的 `review_note` 写上了 RED/GREEN。BUG-1090/1091/1097/1102 留在活区 `已落修`；同一提交把这 4 张的 `变异` 行补上了 RED/GREEN，但仍无 `review_note`。提交结果里的 `变异` 行不能当成归档当时读到的输入。`7d8754f1` 7 秒后用 `review_note` 把这 4 张归档。
- 因此：当时若走 `closeout --apply`，只要这 4 张卡的笔记仍缺 RED/GREEN，它们也会被 skip，不会自动关掉。归档提交之后，这 4 张的 `变异` 行已经有 RED/GREEN，再跑一次 close 可以从 `变异` 行取证。
- `pnpm openspec:archive` 只跑 `runDocMapsGuardWithReceipt`，然后调同一条 `closeout()`（`archive-change.ts:492-503`）。它不跑 lane-router 的 `verify*` / `test:spec` / `test:e2e`，也不写 `history.jsonl`。`closeout --apply` 才跑路由验证、收据与历史（`closeout.ts:359-446`、`:467-479`）。两条入口都不重跑 `prove-red`，只信卡上的笔记。
- 这 4 张遗留卡在父提交与归档提交都是 `family: none`。同一批里 BUG-1078/1079/1095 也以 `family: none` 关掉。`768282a1` 当时还没有后来的 `tools/backlog/defect-class.ts`。遗留原因是归档当时缺逐卡 RED/GREEN 笔记，不是 `family: none`。

### 可验收结论

当前契约允许两个入口。`openspec:archive` 可以在不跑 closeout 收据的情况下归档 change；这是今天的合法路径，不是门禁缺口。把 `closeout --apply` 改成唯一入口，是文档与流程变更，不是今天的门禁。若后来要让 closeout 成为默认路径，验收条件是：仍走 lane-router；仍逐卡 RED/GREEN；`skippedCarried` 不能被当成全部关完；不继承主卡 note；change 归档后仍活着的 carried `已落修` 卡必须被看见。

## 4. `prove-red --batch`

- 批处理已经共享 1 个丢弃工作树和 1 个 Vitest 实例（`prove-red.ts:433-437`；[`tests/checks/backlog/prove-red.test.ts`](../../../../tests/checks/backlog/prove-red.test.ts) `:232-243`）。
- 每张卡仍串行：`git apply --check` → `git apply` → 跑该卡标题 → reset（`prove-red.ts:480-505`）。没有按补丁签名合桶，也没有按测试文件并发。
- 开头跑一次 clean baseline，末尾再跑一次（`:476-478`、`:508-515`）。
- 不回写卡片。CLI 只打印 RED/GREEN（`:578-604`）。
- Round 7 Change 3 在 `7d8754f1` 的 30 张卡里有 **26** 份不同补丁。完全相同的只有：BUG-1075/1076/1077；BUG-1095/1096；BUG-1128/1129。`doctor.ts` 被 BUG-1080 / 1087 / 1088 碰到，但三份补丁不同，不能共用一次 apply。
- 「退出偶发挂起」：源码有 Vitest 把 `process.exitCode` 设成 1 后由批处理改回 0 的注释（`:596-598`）。本轮没有运行 `prove-red`，也没有找到挂起的 git 证据。这条仍是未核实假设。
- [`tools/backlog/move.ts`](../../../../tools/backlog/move.ts) 没有 `--batch`。

### 可验收结论

真批处理可以做的是：相同补丁签名合桶；可选按测试文件并发；`--write-cards` 写出 `extractBugProveRedNote` 认得的逐卡 RED/GREEN。验收时每张卡仍必须自己红、自己绿。同文件不同补丁不能合并 apply。

不可接受：用主卡或 cluster 结果代替逐卡 RED/GREEN。

## 5. 波次收口

- 今天没有 wave-closeout 模式。`wave` 在 [`openspec/methods/bug-fix.md`](../../../../openspec/methods/bug-fix.md) `:67-77` 是缺陷类的猎虫/开卡分组。
- 碰 `packages/bizsim-pack/src` 或 `scripts` 的已完成 change，Delivery Record 必须正面写出 `test:spec` 与 `test:e2e`，或 `pnpm test` / `pnpm verify:closeout`（`openspec.ts:561-609`）。
- pack closeout 路由是 `verify --strict-warnings` + `test:spec` + `test:e2e`（[`tools/dev/lane-router.ts`](../../../../tools/dev/lane-router.ts) `:254-256`、`:279-284`）。
- Round 6/7 的 pack change 都在各自 Delivery Record 里记了 `test:spec` 与 `test:e2e`。harness change 记了豁免。
- Round 1 复发史记录过 `verify` 绿、`test:spec` / `test:e2e` 红。`pnpm verify` 不跑测试 lane（`dev-loop.md:46`）。

### 可验收结论

在**当前**门禁下，不能让同波次的单个 pack change 跳过已记录的 `test:spec` + `test:e2e`。若后来要做波次收口，必须改 `closeoutLaneEvidenceErrors`、testing/dev-loop 文档与 lane-router；仍保留逐卡 `prove-red`；仍走分层 closeout，不回到本地 `verify && test:coverage`；单 change 独立合入仍走今天的全量 lane。

收口边界是：波次只是猎虫分组；change 是归档与 lane 记录单位；卡是 `prove-red` 与关卡单位。change 归档成功不等于 carried 卡全部关掉。Round 7 Change 3 的 4 张遗留卡就是这条边界的实例。

## 6. 拆卡边界

- 文档边界是 **一个合约族**，不是卡数，也不是同一测试文件（`bug-fix.md:50-58`）。反模式是把一个合约族拆成一卡一 change，或把两个合约族塞进一个 change（`:201-202`）。R-049 禁止按文件/层/任务拆 change。
- **8–15 卡 / 同测试文件** 只出现在 12-23 研究提案里。
- Round 6/7 已落地的 cluster 有超出 8–15 的：Round 6 Change 2 = 16，Change 3 = 18，Change 4 = 31；Round 7 Change 3 = 30。
- Round 6 Change 4：`b5975d68` 03:30:13 → `953f22d7` 03:44:57 = 14m44s。
- Round 7 Change 3：`27953d8b` 10:50:54 → `768282a1` 11:03:31 = 12m37s；4 张遗留卡到 `7d8754f1` 11:03:38。中间是 7 文件的 review/prove-red 修复 `88186969`，以及补丁写卡 `c2ea0414`。
- Round 7 Change 1 / 2 的实现→归档是 39m35s / 38m27s。Change 2 的 34 分钟主要是 BUG-1066 fixture 试错，不是 30 卡爆炸半径。
- 「写完 30 个 bug 仅 14 分钟」是墙钟推断：Change 2 归档 `4094cfb0` 10:36:32 到 Change 3 首次修复 `27953d8b` 10:50:54 = 14m22s。git 没有独立的编码开始时间。
- `openspec:new` 只自动填 `proposal.md` 的 `source_issue` / `carried_issues`（[`tools/openspec/new-change.ts`](../../../../tools/openspec/new-change.ts) `:186-196`）。`design.md` / `tasks.md` 仍是空模板。`归属文件` 由 `pnpm closeout -- --sync-record` 推导。

### 可验收结论

8–15 只能作为过程启发，而且仍必须按合约族拆。硬性 8–15 上限若拆开一个合约族，或为了凑数把两个族塞进一单，与现行 bug-fix 规则冲突。同测试文件不是当前拆分条件。

自动填 `## Bug cluster` 与 `归属文件` 可以做，卡片仍是标题/回归/关联的源。这与 R-061 禁止手抄机器可导出字段一致。

## 7. 对 12-23 活文档主张的校正

| 12-23 主张 | 12-24 核对 |
|---|---|
| Round 6/7 `receiptHits=0` 是因为 `docsDigest` 击穿收据 | 历史原因是没有调用 `closeout --apply`。键过宽是后来真正使用时的问题 |
| Round 7 C1/C2 反复重建反向补丁，且 `.trimEnd()` 切坏 2 份 | C1/C2 没有 refresh 提交；`.trimEnd()` 没有 12-23 git 证据 |
| `prove-red --batch` 是伪批处理 | 已共享工作树与 Vitest；仍逐卡串行、不合桶、不回写。挂起未核实 |
| 30 卡大单把返工爆炸半径放大 3 倍，整批锁死重来 | 后来 git 是定向返工；Change 3 实现→归档 12m37s，短于 C1/C2。Round 6 的 31 卡单 14m44s |
| 缺少波次级全量收口是当前缺陷 | 当前门禁要求每个 pack change 自己记录 spec+e2e。波次收口是后来才能改的契约 |
| 改造后 68 bug 约 40–45 min、提速 3x | 未测量。本轮不把 3x 当成已证实结果 |

## 8. 本轮不做的事

- 不改产品代码、门禁、方法文档。
- 不把研究标成 `已定性`：还没有用户审阅。
- 产出卡见 [2026-12-24-batch-bug-fix-closeout-contracts](../../issues/2026-12-24-batch-bug-fix-closeout-contracts.md)。
