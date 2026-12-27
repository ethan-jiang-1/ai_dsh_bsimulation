---
topic: deep-modules-and-layout-borrowing
intent: 记录 2026-12-26 一次 fresh-context（subagent hotspot-walk-02）的只读热点深模块巡检：按 Hotspot Architecture Scan 协议给 3 个候选，主控复核并修正计数；不授权实现
---

# 2026-12-26 热点深模块只读巡检（fresh context）

> 执行者：fresh-context subagent `hotspot-walk-02`（非 fork，未继承主会话上下文），主控 `lead` 复核。
> 输入：`hotspot-architecture-scan.md` + `INDEX.md` + 本仓 `AGENTS.md` / `code-discipline.md` / `src/README.md` / `overview.md`。
> 范围：2026-12-01 以来 `git log` 的 TS 源文件 churn Top 10 + 一跳邻居（`candidates/hotspot-churn.sh`）。
> 纪律：只读；零代码改动；只交候选；用 02 词表；每个候选过 Deletion Test + Surface Reduction Test；查过 `openspec/rejected/` 与 `openspec/triggers.md`。
> 主控复核：下文关键计数都用 AST 脚本复核过；subagent 原报的「15 个 egress-only」已更正为 **17**（egress 引 18 个，其中 `shellWriteTargets` 另有 3 个生产消费者）。

## 总判断

3 个候选；唯一 Top = **候选 1「Shell 触碰判定 seam」（Strong）**。候选 2、3 是 Worth exploring。没有 Speculative 凑数。

## 候选 1 — Shell 触碰判定 seam（Strong，唯一 Top）

- **Files**: `packages/bizsim-pack/src/lib/shell.ts:60,497,732,1873,2040,2409`（29 个顶层 export）；`src/hitl/egress.ts:8-27,1229-1341,1497`；`src/hitl/role-guard.ts:6,467-469`；`src/host/trace-log.ts:5`；`src/lib/tamper-audit.ts:4`；`tests/hitl/shell-parser-edge-cases.spec.ts:7-16`；`tests/hitl/round8-shell-guard.spec.ts:6`。
- **Problem**: 要回答「这条 Bash 会不会动受保护路径」，必须在 `shell.ts` 与 `egress.ts` 之间跳。`shell.ts` 把 29 个语法原语全部 export（`shellStatements`:60、`shellCodeOnly`:497、`unwrapStatementHead`:732、`shellHeredocParts`:1873、`shellPipelines`:2040、`hasOpaqueShellMetasyntax`:2409……）；`egress.ts:8-27` 从中 import 18 个，17 个在生产侧只有 egress 一个消费者。`shellCommandTouchesProtected` 的整段 traversal 却住在 `egress.ts:1229-1321`（heredoc 与 statement index 的配对跨两文件，`shell.ts:60-66` ↔ `egress.ts:1249-1290`）；`role-guard.ts:467-469` 又经 `egress.ts:1334-1341` 的 `shellCommandMatchesPath` 复用。测试只能直接断言 tokenizer 内部（`shell-parser-edge-cases.spec.ts:7-16` 一次 import 9 个 helper；`round8-shell-guard.spec.ts:6` 直接测 `shellHeredocParts`）。
- **热度**: 2026-12-01 以来 `shell.ts` 22 次、`egress.ts` 32 次改动；两个文件 **16 个 commit 同触**。
- **Solution**: 把「命令按给定路径谓词是否被触碰」设为 shell module 的唯一 seam：由它 own `tokenizer → statement → heredoc/substitution → cwd` 的整段 traversal；egress 只留 `PROTECTED_WRITE_FILES`（`egress.ts:199-307`）和拒绝文案，role-guard 只提供 worker-owned path predicate；其余 egress-only 原语与 `ShellPathMatcher` 收回 Implementation。**不是搬家**：公开面要从 29 个语法 export 收成少数决策 + 一个「按路径谓词问」的 interface。
- **Deletion Test**: 过。删 shell module，egress、role-guard、trace-log 各自要重造语法（`trace-log.ts:5`、`role-guard.ts:6` 各取一个 helper），复杂度散回 N 个调用方——module 要留，错的是内部 seam 被当成 public interface。
- **Surface Reduction Test**: 有条件过。只有把 29 个 export 真正收小才算；若只是把 traversal 换个文件夹、export 原样留——不过，应淘汰。
- **Benefits**: **Locality**（heredoc/substitution 修一处，不再横跨两文件）；**Leverage**（同一 traversal 同时服务 host 写围栏、role 围栏、PEV tamper：`egress.ts:1497`、`role-guard.ts:467-469`、`tamper-audit.ts:4`）；**测试**：`shell-parser-edge-cases.spec.ts:7-16` 的 9 个内部 helper 断言可改走 `shellEgressDecision`（`egress.ts:123`）/ `answersWriteDecision`（`egress.ts:1497`）这样的公开决策。
- **Before / After**:
```text
BEFORE
egress.ts ── import 18 of 29 ──► shell.ts  (tokenize / heredoc / sed / awk … 29 exports)
  egress own walk: shellCommandTouchesProtected (:1229-1321) + policy
role-guard.ts ── shellCommandMatchesPath (egress:1334) ──► same walk
tests ── shellStatements, shellHeredocParts, sedWriteTargets …（内部）

AFTER
egress.ts (protected list + deny text) ─┐
role-guard.ts (worker path predicate) ──┼─► “does this command touch these paths?”
trace-log / tamper-audit ───────────────┘       └ tokenizer + walk 全在里面
tests ── public decisions + one query
```
- **Strength**: **Strong**
- **禁区核对**: `openspec/rejected/run.md:107-113` 的 R-060 只拒绝「继续扩静态 Bash 模拟器」；候选 1 不新增语法、不改 fail-closed，只收口既有 seam，无冲突。`openspec/triggers.md` 无对应挂起项。

## 候选 2 — Cockpit 投影 wire interface（Worth exploring）

- **Files**: `src/cockpit/projection.ts:95-180`（`RunProjection` 26 字段）、`src/shared/contracts.ts:248-287,377-451`（`ProjectionBrief`、`ProjectionData` 30 字段）、`src/lib/brief-core.ts:30-75`、`src/cockpit/routes.ts:420-425`、`src/client/contract/store.ts:272-273`、`tests/contracts/cockpit-surface-parity.spec.ts:132-331`。
- **Problem**: 同一个 projection 读模型有三份形状声明：producer 的 `RunProjection`、客户端 `ProjectionData`、brief 的 `ProjectionBrief`；`breaker` 不在 `RunProjection` 里，而由 routes 临时 spread 进 HTTP payload（`routes.ts:424-425`，只在 `contracts.ts:446` 声明）。客户端只有 `response.json() as ProjectionData`（`store.ts:272-273`）。parity 测试要手写 `toClientBrief` / `toClientProjection` / `toClientProcess` / `toClientStudio` 四个 mapper（`cockpit-surface-parity.spec.ts:132,242,299,331`）。
- **Solution**: wire interface 只声明一次（放既有 zero-node 的 `shared/contracts.ts`），producer 的返回与 routes 的 `breaker` 增补都结构满足它；由它派生客户端变体，删手写 mapper。**Deletion Test**: 过（删掉重复那份声明，复杂度不散回调用方）；**Surface Reduction**: 有条件过——必须变成一份权威 interface 且删 mapper，只加 converter 不过。
- **Benefits**: 一个投影字段从 3 处声明（producer / contracts / mapper）收成 1；client 的 `ProjectionData` 引用共享同一份；`buildProjection` 可以直喂客户端 surface，漏字段由编译器报错而不是静默丢。
- **Strength**: Worth exploring。

## 候选 3 — Session→case 访问解析（Worth exploring）

- **Files**: `src/host/workspace.ts:147,547,714,1056,1079,1132,1152,1195`；`src/hitl/role-guard.ts:27-31,533-558,670-671`；`src/host/typed-tools.ts:10-19,233,249,251,298,741`。
- **Problem**: 「这个 session 的 case 是什么」有 7 个公开答案（`resolveRunForSession`、`resolveSessionRun`、`effectiveWorkingDirOf`、`sessionDirectoryOf`、`fenceScopeOf`、`activeLeadCaseDirOf`、`resolveCaseEntryRun`），各带不同的 view/reset/single-run 策略；`role-guard.ts:558,671` 还重复写了 cwd fallback。最近的 view/reset/legacy-cwd 修复（`010168be`、`1851de3b`）都要改这条解析路径。
- **Solution**: 一个「session→case 访问上下文」module：一次解析 session identity、workspace、cwd、run、view/reset 标记、owner 资格；把「显示哪个 case / Lead 可写哪个 case / 围栏覆盖哪些 case」做成具名查询，显式保留读/写/围栏的策略差异（不许悄悄放宽权限）。**Deletion Test** 过；**Surface Reduction** 有条件过（7 入口收成 1 上下文 + 少数查询，不是塞进新文件夹）。
- **Benefits**: view/reset/owner/legacy-cwd 规则改一处；typed-tools、role-guard、routes/session enter、session-link 共享同一份解析；测试可搭一次 session 场景、分别断言读/写/围栏。
- **Strength**: Worth exploring。

## 唯一 Top 推荐

**候选 1**。它在两个最大热点（`egress` 32、`shell` 22 次；16 个共同 commit）的交界处，结构证据最强（18/29 export 被 egress 消费，17 个只有它消费），并且只有它明确把公开面从 29 个语法原语收成少数决策。候选 2/3 值得另开设计但不如它直接。

## 未做

- 没有写接口代码、没有改生产源、没有立卡；没有以候选 1 做 Design It Twice——那是 owner 拍板后的下一步。
- 没有量 `shared/contracts` 的字段级证据之外的性能/行为影响。
