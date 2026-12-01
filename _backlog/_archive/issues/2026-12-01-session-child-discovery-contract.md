---
status: 已结
opened: 2026-12-01
type: Task
review: agent
reviewed: 2026-12-02
reviewer: subagent:147947c8-18ca-4c74-b411-4df19231e723
review_note: Independent review subagent:147947c8-18ca-4c74-b411-4df19231e723 (REJECT once on the lost working-directory scope; fixed and APPROVE on re-review, plus its non-blocking trace-bound nit). AC1: tests/lib/evidence/session-log-cost.spec.mjs :: a child outside the parent catalogue is not discovered; a catalogued child outside the parent bucket is discovered by id; an external-only catalogue does not fall back to the bucket; a parent outside this home discovers nothing. AC2: ~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion — bsim trace --json 0.25s (case-only home, 9 children) / 0.27s (5,000 decoys, 9 children) / 0.07-0.10s (4.3 GB daily home, parent absent, none). AC3: tests/lib/evidence/session-log.spec.mjs :: listChildSubagents and process projection discover bare-UUID DSH subagent sessions; tests/lib/evidence/trace.spec.mjs :: trace child discovery ignores a matching child outside the parent catalogue. pnpm test:spec 924/924; touched suites 104/104; verify:fast PASS; mutants 54/54.
---

# Issue: 无本地父会话时，子代理发现是否还要全库回退

## 问题与期望结果

`listChildSubagents` 在本地找不到父会话目录时，会枚举**整个** `sessions` 根并对每个候选
读取日志（`readSubagentMeta` → `forEachSessionHeadEvent`）。在开发机的日常 home 上，一次
projection 因此要解压几百 MB 的会话历史：`bsim trace --json` 在同一个已关闭小案件上，
`DSH_HOME` 指向有历史的 home 时 1m26s、指向空目录时 0.063s（见 BUG-335）。

期望：一个 projection 的代价应由"这个案件"决定，而不是"这台机器的历史"。

## 当前情况

- 已落地的严格改进（不改契约）：每个候选只读**头部**事件（`forEachSessionHeadEvent`，
  默认 256 KiB 或前若干帧），不再整份解压；现有 21 条 session-log 断言全绿。
- 剩下的成本来自**候选数量**本身：只要保留"父会话不在本 home 也能发现子会话"的回退，
  候选数就与本机历史成正比。给候选数硬封顶会**静默漏掉**合法子会话——那是改契约，
  不是修 bug，所以没有这样做。
- 第二段改进只省了解压：`readHeadBytes` 把每个候选的读取压到 1 MiB 头部；`bsim trace --json`
  在 `~/.dsh`（4.3 GB，1,497 个候选）上从 1m58s 降到 3.1s，但仍是 1,497 × 1 MiB，
  即仍然随 home 历史线性增长。

## 未决问题

答复（2026-12-01，实测 + 源码调查）：

1. **回退是否还有真实消费者？** 在本机 ~/.dsh（4.3 GB）上逐个子会话 `.zst` 头统计：
   4,658 个 bare-UUID 子会话中，3,828 个与可解析父会话同 bucket，**0 个**跨 bucket，
   **0 个**父会话在整个 home 中缺失，829 个是旧世代 `session.jsonl.zstd`（adapter 本来就不读），
   1 个没有 `parentSession`。也就是说，"父会话被清理而子会话保留"在这台真实机器上没有实例。
   更关键的是主要触发场景：`state.session_id` 属于**另一个 home** 时，全库扫描对这个父 id
   必然一个子会话都匹配不到——代价是实打实的，收益为零。
   同 bucket 不变量有源码依据：子会话的 cwd 继承父会话（`vendor/dsh/packages/subagent/subagent/src/child-agent.ts`），
   而 DSH 的 bucket 由 cwd 决定（`vendor/dsh/packages/session/session-persistence-jsonl/src/format.ts` 的
   `projectDir`/`projectKey`）。
2. **若保留：用哪种上界？** 三条候选里，"只在父会话所属 group 内查"只在父会话存在时可用，
   解决不了缺父回退；"mtime 取最近 N 个"仍要 stat 全库、且 N 个仍可能漏报；
   "头部自述 parentSession 才读取"就是现在的做法，省不了候选数。
   真正把代价变成 O(案件) 的权威事实是**父会话自己的日志**：DSH 为每个 local 子会话在父日志里
   追加一条 `subagent/catalog`（`vendor/dsh/packages/subagent/subagent/src/catalog.ts` 的
   `establishCatalogChild`，由 `manager.ts` 在创建时调用），带 `childId`/`mode`/`label`。
   父日志就是"这个案件"的边界，按它发现子会话不需要枚举 home。
3. **若取消回退？** 取消的是"父会话不在本 home 时枚举全库"这一步；产品上：
   - 父会话存在且有 catalog：只读父日志 + catalog 指名的子会话目录。子会话即便不在同 bucket
     也能发现（按 id 定位，不依赖目录命名）。
   - 父会话存在但没有 catalog（旧日志/旧世代）：退回父会话所在 bucket，保持现有发现能力。
   - 父会话不在本 home：不再枚举全库，不发现子会话。`bsim trace` 仍可用冻结摘要
     （`## A closed run keeps a frozen trace summary`）；process 投影仍会显示
     `state.subagents` 里记录过的条目并标 `available: false`。

## 下一步

- 以"父会话日志 + catalog"为唯一起点重写候选选择：`listChildSubagents` 与
  `childSessionsForRun` 共用同一条规则；删除 `scanSessionCandidates` 全库回退。
- 同步 `tests/lib/evidence/session-log.spec.mjs` 的 bare-UUID 用例、`session-log-cost.spec.mjs`
  的头部读取用例，并新增"跨 bucket 的 catalog 子会话被列出 / 未入 catalog 的诱饵不被列出 /
  父会话缺失时零发现"的回归。
- 在 `openspec/specs/run/evidence/spec.md` 落一条 requirement，并登记 spec-trace。

## 方案与取舍

- 保留 + 上界（mtime/group）：代价可控，但任何上界都可能漏报，且仍随某个维度的历史增长。
- 取消回退（纯取消）：代价从 O(历史) 降到 O(bucket)，简单，但仍与项目自身会话历史线性相关；
  且放弃"父会话存在时跨 bucket 的子会话"。
- **选定：以父会话 catalog 为起点 + bucket 仅作无 catalog 时的旧日志回退**。代价由父日志
  （即案件本身）加它指名的子会话决定；跨 bucket 的子会话仍能被发现；旧日志不丢能力；
  父会话缺失时的全库回退取消——那正是本卡要回答的那一步。
- 不做：给候选数封顶（会静默漏报）、按 mtime 猜（不完整）、把 catalog 尚未写入的崩溃窗口
  当成契约（catalog 是父会话在子会话创建成功后追加的；崩溃窗口按"父会话未声明"处理，
  与现有 header 扫描的漏报面相同）。

## 验收标准

- AC1: 子会话发现只从父会话日志的 `subagent/catalog` 出发（无 catalog 时退回父会话 bucket）：
  不在 catalog、位于另一 bucket 的子会话不被列出；在 catalog、位于另一 bucket 的子会话被列出；
  父会话不在本 home 时不枚举候选、不发现子会话。
- AC2: 同一案件在只含本案父/子会话的临时 home 上，与同一 home 再塞入 5,000 个诱饵会话后，
  `bsim trace --json` 的耗时差在秒级以内且 `childSessions` 一致；父会话不在本 home
  （`DSH_HOME=~/.dsh`，4.3 GB）时直接返回，不随历史增长。
- AC3: 契约与 `tests/lib/evidence/session-log.spec.mjs` 的发现用例一致，并有一条具名永久回归
  钉住"全库回退已取消"。

## Change map

- change_count: 1
- changes: bounded-child-discovery
- why_this_many: one contract — the candidate set of a child discovery is the parent session, not the home.
- not_split_because: both read paths (`listChildSubagents`, `childSessionsForRun`) must apply the same bound; landing one without the other leaves the measured cost and a second rule.
- landing_order: 1/1

## 落地关联

- change: `bounded-child-discovery` (archived 2026-12-02)
