---
topic: batch-bug-fix-velocity
intent: 应用户 2026-12-23 追问「这个问题并不是最近才发生，它发生了很多次了」：逐波建账批量修 Bug 慢的每一次发生（2026-11-16 起），记录每个失败模式的复发次数、每个已尝试机制的真实结局，只补事实不给方案
---

# 复发史建账：批量修 Bug 慢不是 Round 6/7 的新事

本文只回答一个问题：**同样的慢、同样的返工形状，此前到底发生过多少次、每次当时怎么处理、留下的机制是否真的接住了下一次。** 全部证据可由 `git log` / 文件考古复现（命令见 §8）。

## 1. 一句话定性

- **这是 6 天内对同一主题的第 3 次复盘**：`2026-12-21-round3-closeout-speed-retro`（Round 3 时间账）→ `2026-12-22-closeout-tail-anatomy`（收尾尾部解剖 + Waves 1–4）→ 本卡（Round 6/7）。三次复盘各自量到了同一形状：**实现快、收尾慢，review/返工/重复验证吃掉大头**。
- **per-card 反向补丁税自 2026-11-16 就存在**：全史 `git log` 含 `reverse patch` 字样的提交 **98 次**（最早 `Fix the BUG-092 reverse patch hunk`，2026-11-16 10:01）；更宽口径的「刷新补丁/回写红绿证据」类提交 **102 次**，峰值日为 11-28（27 次）、12-14（24 次）、11-24（23 次）、11-30（19 次）、11-16（17 次）——**比第一波大规模猎虫（12-20 Round 1）早整整一个月**。
- **规模化批量修复在 4 天内跑了 6 波**（Round 1/2/3/4/6/7，编号缺 Round 5，见 §2 脚注），BUG-810..1129 约 320 张卡；每波都在没有新机制的情况下重复支付同一类尾部成本。

## 2. 逐波时间线（每波复发症状一览）

| 波次 | 日期 | 卡数 | 墙钟 / 速度 | 当波复发的症状（本卡正文五根因的别名） |
|---|---|---:|---|---|
| 史前小型猎虫 | 11-22 / 12-02 / 12-07 | 8 / 20 / 12 | — | BUG-199..206、BUG-337..356、BUG-630..641；12-02/12-03 两天内 **7 次**手工修「reverse patch hunk 行数/头」的提交（`a3cf4509`、`8aaa6a39`、`8e495a8d`、`36a9e696`、`0ec9d8c6`、`8e948d88`、`30289565`）——静态补丁对不上的税当时已在逐卡支付 |
| **Round 1** | 12-20 | 47 | 42 commits / 全天 | ①影响面并集污染（3 change 同批，reviewer 记 non-blocking）；②手工挑 hunk 切补丁，`.trim()` 切坏末尾空白 context（BUG-840 `8826a3ea`）；③`verify` 32 gates PASS ≠ `test:spec` 3 红 + `test:e2e` 8 红，归档后才由 reviewer/人工发现；④reviewer 在实现全绿后仍连续打回（新 guard 自带新风险面）；⑤`runtime/round1-bug-report/` 留下一次性脚本考古层（见 §6.4） |
| **Round 2** | 12-21 上午 | 33 | 2h22m（4.3 min/bug，基线） | 同上但规模小；作为 Round 3 对照基线 |
| **Round 3** | 12-21 午夜后 | 46 | 5h31m（7.2 min/bug） | ①3 个 reviewer 全 CHANGES_REQUESTED，评审回环 2h12m（40%）；②**补丁粒度口径 mid-flight 重新争议**（file-level vs hunk-level）→ 46 张卡补丁全部重生成（`d7575a30`、`1cda8f0b`）→ 3 个 reviewer 再复核；③prove-red 至少 2–3 轮（`-t` 对 `--` 开头 title 失效 `23053e39`；`.trim()` 再现，`-U1` 才稳）；④6 个 implementer 并行各跑全量 lane，CPU 争用 flaky；⑤中途改 cluster（4→3 change，改 46 张卡元数据） |
| Prevention Tracks 1–3 | 12-21 晚 | — | 3 changes 归档 | 架构级**预防**（shell fail-closed、单主人收口、submit-time 加固）——砍的是 bug 供给，不是修 bug 速度 |
| **Waves 1–4** | 12-22 上午 | — | 4 commits 归档 | 速度**机制**尝试（receipt 缓存、lane-router、`pnpm closeout`、R-061、batch prove-red `a6fc6644`）——见 §4 结局审计 |
| **Round 4** | 12-22 | 30 | 16:24 扫出 → 23:58 归档（7.5h） | ①`pnpm closeout` 被调用 3 次：**2 次 `ok:false`**（09:19Z 335s、09:23Z 25s）、1 次 ok:true（398s，`receiptHits=0`）；②panel 否卫链微观循环：23:09→23:12 **3 次 fix + 3 次 refresh reverse patch 交替**（`36c222d3`→`591da786`→`31489c0c`→`ad0e3088`→`e279763e`→`d15d26c2`）；③手工回写证据（`917339d7` record **manual** reverse-red evidence）；④归档前再 refresh（`637ba5eb`、`2b080e45`）；⑤独立 review blocker 再修（`1910545a`） |
| **Round 6** | 12-23 01:43→04:03 | 94 | 2h20m | ①5/5 change 全部出现 ≥1 次 `refresh reverse patches`（累计 8 次）；②shell 反引号展开事故 `572db871`；③**receipt 缓存零调用零命中**（`runtime/cache/closeout-receipts/` 仍停在 12-22 的 4 个文件）；④首个 change 尾部最大（C1 42m33s，后续 4 个 6–15m，见 §6.1） |
| **Round 7** | 12-23 09:07→（进行中） | 68 | C1/C2 已归档，C3/C4 未结 | ①C1 尾部 39m35s，`.trimEnd()` 再次切坏 2 份补丁（与 BUG-840/Round 3 同类，第 3 次独立重新发现）；②C1 review blocker（`9fbf809f`）+ `matchesFailure` 锚定修正（`17300b54`）；③**BUG-1066 修 34 分钟**：10:00→10:35 连续 5 个提交试 fixture（`1851de3b`→`7abc128f`→`dc193e04`→`6bf59831`→`799cdafb`）才找到真根因（`010168be`）；④C3 30 卡单批：4 个 review blocker（`88186969`）+ prove-red 4/30 未咬住 → **整批 30 张已落修卡锁死未归档**（本卡写作时仍卡住） |

> 编号脚注：仓库里不存在任何 `round-5` 工件（git log / openspec archive 均无），波次编号从 Round 4 直接跳到 Round 6；Round 4 = BUG-938..967（30 卡，12-22 16:24 `7bae9629` 扫出）。

## 3. 失败模式复发台账（模式 → 首见 → 末见 → 次数）

| # | 失败模式 | 首见 | 末见 | 观测次数（git 可数） |
|---|---|---|---|---|
| M1 | 静态反向补丁 = 第二事实源，代码动 1 行 → 卡片补丁腐烂 → refresh 提交 | 11-16（BUG-092） | 12-23（c2ea0414） | **98** 次 reverse-patch 提交；102 次刷新/证据类提交 |
| M2 | 补丁被 whitespace 处理切坏（`.trim()` / `.trimEnd()` / hunk 行数） | 11-16（BUG-092 hunk 修复） | 12-23（Round 7 C1 `.trimEnd()`） | ≥3 次独立重新发现同一类（BUG-840 `8826a3ea` → Round 3 `-U1` → Round 7 `.trimEnd()`）+ 12-02/12-03 两天 7 次手工修 hunk |
| M3 | review blocker 打回 → 修 → 全量重验 → 复核（回环锁批） | 11-23（`12c97daf`） | 12-23（C3 `88186969`） | ≥17 次「resolve/address review findings/blockers」提交横跨 11-23→12-23；Round 3 评审回环占 40%（2h12m）；Round 7 C3 4 个 blocker 锁死 30 卡整批 |
| M4 | closeout/receipt 机制建成即被绕过或零命中 | 12-22（机制诞生当日即 3 次 ok:false / hits=0） | 12-23（Round 6/7 零调用） | history.jsonl 全史 **6 条**：`receiptHits=0` ×6，`ok:false` ×3；成功 3 条耗时 117s/382s/398s |
| M5 | 「只验不写」迫使一次性脚本/手工回写证据 | 12-20（Round 1 `gen-reverse-patches.mjs` 等） | 12-23（`node tools/backlog/move.ts` 逐卡循环） | `runtime/round1-bug-report/` 5 个一次性脚本 + 47 张手工生成的 per-bug patch；Round 4 `record manual reverse-red evidence`；Round 6 `572db871` shell 反引号事故即发生在手工循环里 |
| M6 | 修一个 bug 生出新 bug / fixture 试错循环 | 12-20（Round 1 rerun 水位修正一次引出 3 种新错误判定） | 12-23（BUG-1066 34m/5 commits） | Round 1（1→3）、Round 3（complexity/dup 返工）、Round 4（否卫链 3 连修）、Round 7（BUG-1066 4 次试 fixture） |
| M7 | 同一波内重复全量验证（无按 tree-hash 的「已验过」记录） | 12-21（Round 3 每个 implementer 全量 lane） | 12-23（Round 6/7 多轮 spec+e2e） | tail-anatomy §3 已量：一次收尾同一棵树被验多遍、纯门禁时间 12–15m；Round 7 C3 Delivery Record 记录 4 个 e2e 失败在收尾期才暴露 |
| M8 | shell/引号类工具链事故（反引号/heredoc/模板转义） | 12-08（`14b8cb90` export-dist 模板反引号） | 12-23（`572db871`） | ≥3 次（12-08、Round 3 heredoc 引号 finding、12-23 卡片反引号展开） |

## 4. 已经试过的机制及其结局（防止下一次重复走同一条路）

| 机制 | 落地 | 设计目标 | 实际结局（实测） |
|---|---|---|---|
| `assertDocMapsGreen` 归档前全库 suite | 11-25 `073527ee` | 防归档后树红 | 成为共享工作树下归档被**别人的 WIP** 挡下的来源之一（tail-anatomy §4 事件 1） |
| verify 30s→4s / gate 并行 / pre-push 收窄 / 归档代谢 | 12-13 六子卡 | 收尾成本与仓库规模脱钩 | verify:fast 30.0s→4.04s 达成；但**单 change 收尾 wall-clock 未被度量**，尾部照旧 |
| `verify:closeout` | 12-20 `fdc8dce2` | verify 绿 ≠ 测试绿 | 变成 5m04s 固定成本；12-22 又补 `test:checks` 一条 lane（`c48d575e`，「加一道」模式） |
| reverse-patch 生成器 | 12-21 08:54 `d3b3d272` | 不再手工挑 hunk | 仅单卡 stdout 模式；嵌入卡片、`--change --write`、批量均缺 → M1 税原样保留 |
| batch prove-red | 12-22 06:19 `a6fc6644` | Round 3 逐卡 prove-red 痛点 | 伪批处理：不去重、不并行、不回写、偶发挂起（12-23 实测复核，见本卡正文根因 C） |
| `pnpm closeout` + 内容寻址 receipt（Waves 2/3） | 12-22 10:46/10:56 | 单入口 + 缓存命中 | `docsDigest` 键设计使 `test:spec`/`test:e2e` 绑在文档摘要上 → 全史 6 次调用 hits 全 0；Round 6/7 干脆绕开 |
| `--write-cards` 式自动回写 | 从未落地 | — | 每波仍在手工/脚本回写（M5） |
| Prevention Tracks 1–3 | 12-21 晚 | 架构级防 bug | 方向不同层：次日 Round 6 仍扫出 94、Round 7 仍扫出 68——**bug 供给未在 4 天尺度上兑现下降**（防线起效需要更长观测窗，此处只记录数字） |
| 12-13 六连修模式本身 | 11-25→12-22 | 各次症状 | tail-anatomy §1 结论原句：「每次都是发现新漏→加一道检查/一条 lane→closeout 更贵。没有一次删掉步骤或缩短闭环；也没有任何指标在度量收尾 wall-clock」 |

## 5. 纸面上早已写下的警告（当时知道，但没有变成机制）

- **12-13 收尾成本根因卡**（`2026-12-13-closing-cost-root-cause` §为什么"解决了好几次还是有问题"）：「历次修复都在流程内部修流程：加守卫测试、升缓存 key、加 gate、归档卡。四条根因都没被触碰，所以每轮修复只是把下一个同类故障推后。」——12 天后 Round 6/7 的五根因与之完全同构。
- **Round 1 retro §5.7**（12-20）已经点名「修复证明的机械摩擦」：并集影响面、手工切 reverse diff、`.trim()` 切坏 patch——并给出「标准工具 + 嵌入前 `git apply --check`」的候选。次日 Round 3 该摩擦照付（46 卡重生成），再两日后 Round 6/7 照付（8 次 refresh）。
- **tail-anatomy H4**（12-22）：「协议棘轮——每次修都加 gate/字段/文档；没有 sunset、没有收尾预算」；H6：「没有连续的收尾度量——修了六次，没有一次前后对比 closeout 时长」。
- **本卡正文根因 D** 描述的工序错配（实现→全量→提交→贴补丁→打回→重跑）在 Round 1 retro §三.1 与 §四.6 里已有几乎逐字的流程建议，同样停在文字层（`a6fc6644` 提交信息自称「bug-fix.md 收口契约——**是文字，不是机制**」，tail-anatomy §1 表格原注）。

## 6. 本时点补充观察（正文五根因之外的新事实）

1. **首个 change 支付全波最大尾部**：Round 6 C1 尾部 42m33s、Round 7 C1 39m35s，而同波后续 change 只要 6–15m（Round 6 C5 仅 6m12s）。两波的 C1 都承担了「把管线热起来」的固定成本；尾部慢不只是工具问题，也是**波内排序/并行结构问题**。
2. **否卫链微观循环（Round 4，23:09→23:12）**：3 次 panel 否定卫 fix 与 3 次 refresh reverse patch **逐对交替提交**，6 分钟内完成「改 1 行代码→刷 1 张卡」×3。这是 M1 税的最小可见单元，比 Round 6 的 8 次 refresh 更赤裸。
3. **BUG-1066 形状**（34m/5 commits）：真正的根因（`isHostResetSession` 判定）在**第 5 个提交**才出现，前 4 个都在改 fixture。这类「修 bug 先修 fixture 试错」在 Round 1（v4 arguments fixture 假绿）已有同形先例；它发生的成本归在收尾窗口里，但病根在**测试资产层**（fixture 未用真实生产形状），与本卡五根因正交。
4. **runtime/ 考古层**：`runtime/round1-bug-report/reverse-patches/` 有 **47 张** BUG-810..856 的 per-bug patch 文件，由一次性 `gen-reverse-patches.mjs`（12-20 00:56）生成；同目录还有 `fill-host-guard-evidence.mjs`、`mark-cluster-host-guard.mjs`、`file-round1-bugs.mjs` 及 5 组 `*-reverse*.diff`。**Round 1 当时就手工造过「批量生成补丁」的轮子，但没有产品化**——两天后的官方 `reverse-patch.ts` 只做了单卡 stdout，批量/回写能力至今缺位（M5 的物证）。
5. **批次大小与爆炸半径的对照样本已经齐了**：12–16 卡的 change 尾部 6–15m 可正常闭环；30 卡的 C3 被 4 个 blocker + 4 个 prove-red 未咬住整批锁死（30 张已落修卡至今未归档）。同一波内两种粒度的结果差异就是数据。
6. **每波 docs(backlog) 提交密度**：Round 6 窗口（2h20m）内 docs/backlog 类提交 10 次，Round 4 窗口（7.5h）9 次——流程簿记提交约占每波提交数的三分之一到一半，与 12-13 量到的全仓「44% 提交只碰流程目录」同构。

## 7. 本时点未结状态快照（2026-12-23 11:04 CST）

- 活 bug 卡 42 张：**30 张 `已落修`**（Round 7 C3，已被 review/prove-red 锁在收尾）、**11 张 `修就绪`**（Round 7 C4 = BUG-1103..1113，tasks 仅脚手架未动工）、1 张 `调查中`（模板字样，无实际未结项）。
- `openspec/changes/` 活目录 2 个：`round7-gates-cli-and-unit-truth`（C3）、`round7-cockpit-and-client-truth`（C4）。
- `runtime/reports/closeout/history.jsonl` 仍停在 6 条（最后一条 12-22T15:56Z = Round 4）；`runtime/cache/closeout-receipts/` 4 个文件全部 12-22 生成。
- C3 最新两个提交：`88186969`（10:59:42 修 4 个 blocker）→ `c2ea0414`（10:59:56 刷 8 张卡补丁）——**「修 blocker→刷补丁」在归档前最后一分钟仍在发生**，M1 税的现场直播。

## 8. 数据来源与复现命令

```sh
# M1/M2 提交计数与首末见
git log --pretty=format:"%ai|%s" | grep -icE "reverse.?patch"        # 98
git log --pretty=format:"%ai|%s" | grep -iE "reverse.?patch" | tail -3
# 刷新/证据类提交峰值日
git log --pretty=format:"%ai|%s" | grep -icE "refresh.*(patch|evidence)|red-green evidence|reverse-red"
# M3 review 回环
git log --pretty=format:"%ai %s" | grep -iE "resolve.*(blocker|finding)|address review findings"
# M4 closeout 遥测
cat runtime/reports/closeout/history.jsonl   # 6 条, receiptHits 全 0
ls runtime/cache/closeout-receipts/          # 4 个 12-22 文件
# M5 考古层
ls runtime/round1-bug-report/ runtime/round1-bug-report/reverse-patches/ | wc -l
# BUG-1066 fixture 试错链
git log --pretty=format:"%ai %h %s" --since=2026-12-23T09:58 --until=2026-12-23T10:40
# Round 4 否卫链微观循环
git log --pretty=format:"%ai %h %s" --since=2026-12-22T23:05 --until=2026-12-22T23:15
# 活卡状态
grep -h "^status:" _backlog/bugs/*.md | sort | uniq -c   # 30 已落修 / 11 修就绪 / 1 调查中
```

边界：本文只建账、不给方案；所有「已试机制」的定性以各机制落地 commit / 归档卡 / 既有 retro 为准，未重跑任何测试或门禁。波次速度数字沿用本卡 measurements 与两份已归档 retro，未重新测量。
