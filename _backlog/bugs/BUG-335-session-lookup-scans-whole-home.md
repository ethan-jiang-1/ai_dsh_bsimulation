---
status: 调查中
opened: 2026-12-01
severity: P1
fix: none
---

# BUG-335: 会话查找在父会话缺失时扫遍整个 home，并把每个日志完整解压

## 症状

`bsim check --gate pev`（以及任何走 `describeSessionLookup` / `listChildSubagents`
的路径）在一个**不属于当前 home** 的 `state.session_id` 上，会把 `DSH_HOME/sessions`
下的每个候选日志**整份读取并解压**：

- 2026-12-01 实测：在 `DSH_HOME=<home>`（日常 home）下，单次 gold 路径的
  `bsim check` 用了 **2 分钟以上 CPU**（`time` 实测 user 1m17s / sys 18s），
  期间读入
  `<home>/sessions/--Users-bowhead-OpenSpec--/session-*.jsonl.zstd`
  （单个 4.2MB、2MB、0.6MB …，数量随历史增长）。
- CPU profile（`--cpu-prof`，82120 样本）自耗前四：
  `feed`（`packages/bizsim-pack/src/lib/session-log.mjs`）38.1%、
  `zlib processChunkSync` 22.8%、`buffer slice` 15.8%、GC 11.9%。
  —— 即"逐个候选整份解压 + 逐行 split/JSON.parse"，**没有任何按字节或候选数的上限**。
- 直接后果：eval 自检（BUG-334）表现为"卡死无结论"；对用户则是
  `bsim publish` / `check` 在有较多历史会话的机器上耗时随历史线性增长，看起来像挂死。

契约面：`session-log.mjs` 的 `listChildSubagents` 注释自称
"List bounded direct child subagent sessions … without scanning `~/.dsh` when
isolated"，但它只在 `parentDir` **解析成功**时避开全扫；`parentDir` 为空时落到
`scanSessionCandidates(sessionsDir)` 全量枚举 + `readSubagentMeta` 整份解压。
`hasSessionLog` 也有同类取舍。

### 用户可见入口的实测（2026-12-01）

`bsim trace --json` 在一个**很小的已关闭案件**上，耗时完全由环境里的 `DSH_HOME`
决定（同一目录、同一 shell、同一命令）：

| `DSH_HOME` | 耗时 | user CPU |
|---|---|---|
| `<home>`（日常 home，历史较多） | **1m26s** | 63s |
| 指向一个空的临时目录 | **0.063s** | 0.04s |

约 **1,368×** 差异，且两次输出内容同形（JSON 可解析）。说明耗时不是案件本身，
而是把 home 里的会话库扫了一遍——正是 `bsim trace`（`trace.mjs` →
`resolveSessionLog` / 子代理列举）与 `check --gate pev` 共用的那条路径。

## 根因

`readSubagentMeta` → `forEachSessionEvent(log, …)` 会把文件**整体读入并逐帧解压**，
而 `listChildSubagents` 在父会话不在本 home 时对**所有**候选调用它：

- 每帧 `feed()` 做 `(carry+text).split('\n')` + 每个事件 `JSON.parse`，直到"凑够 32 个事件"；
- 但"32 个事件"是**事件数**上限，不是**字节数**上限：一个 4MB 日志照样整份解压；
- 候选数也没有上限（`scanSessionCandidates` 返回全部）。

于是成本 ≈ 候选数 × 平均日志字节数。开发机历史越多，`bsim` 越慢，最终表现为挂死。

证伪观察：在 `DSH_HOME` 指向一个**含大量会话**的 home、且 `state.session_id`
不属于它时，若单次 `check --gate pev` 的耗时与 home 内日志总字节数无关，本条根因不成立。

## 复现

```sh
cd <repo>

# 1) 指向日常 home（含较多会话），并准备一个 session_id 不属于它的 run
export DSH_HOME=<home>
du -sh "$DSH_HOME/sessions"

# 2) 触发会话查找（任选其一）
time node packages/bizsim-pack/scripts/bsim/cli.mjs check <runDir> --gate pev
# 或：node probes/eval/run.mjs -- --self-check   # 修复前 5 分钟无结论

# 3) 观察它读了什么：在 node 里包一层 fs.readFileSync 打印 >512KB 的路径
#    可看到 $DSH_HOME/sessions/<group>/session-*/session.v4.jsonl.zstd 逐个被整份读入
```

对照：`DSH_HOME` 指向空目录时同一命令**毫秒级**返回（BUG-334 的隔离修复即利用这一点）。

## 本该红的检查

现有检查没有任何一条**成本面**断言：`tests/lib/**` 里对 `listChildSubagents`
的用例只断言"列出哪些 child"，从不断言"当父会话不在本 home 时读了几个文件/多少字节"。
缺失面：**执行面**（有界性 / 早停），不是逻辑或类型。

## 进展（2026-12-01）

已落地**不改契约**的严格改进：`readSubagentMeta` 改为只读候选日志的头部
（`forEachSessionHeadEvent`，256 KiB / 前若干帧），不再整份解压；现有 21 条 session-log
断言保持绿色。**未**做候选数封顶，因为那会静默漏掉合法子会话——那是改契约。

剩下的成本（候选数量与本机历史成正比）需要产品答复：见
`_backlog/issues/2026-12-01-session-child-discovery-contract.md`。在答复之前本条停在
`调查中`，不声称已修。

## 修复编组

- 编组: solo
- 不并组: BUG-334（探针侧隔离已单修；本条是产品侧的有界性契约）

## 修好判据

- 永久回归: 在 `tests/lib/` 下新增 session-lookup-cost.spec.mjs ::
  「a missing parent session does not decompress unrelated logs」
  （注入一个含 N 个假会话、每个若干 MB 的临时 sessions 根，并统计 `forEachSessionEvent`
  被调用的字节数；父会话缺失时，读取字节数必须有明确上限——例如直接返回空列表，
  或只读每个候选的头部若干字节。）
- 必须保持绿色: `listChildSubagents` 的正常父子列举、`hasSessionLog`、
  `describeSessionLookup` 的 `unsupported` 报告、现有 session-log 相关 spec，
  以及 eval 的 19 个切片。

## 红绿证据

<!-- 已落修时补。 -->

## 修复关联

<!-- 已落修时补：至少一个系统路径 + fix change。 -->
