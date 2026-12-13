---
status: 已结
opened: 2026-12-13
type: Task
review: skipped
reviewed: 2026-12-13
review_note: AC1: checks/gates/openspec.ts + probes/analyze/archive.ts 5-run median breakdown; AC2: 0ba9aada/df219942/471351e8/b4228981 (openspec 4438ms->1752ms, verify:fast 30.0s->4.04s, verify --strict-warnings 9.30s); AC3: openspec/rejected/repo.md#r-053 (L0/L1/L2 deterministic cold ledgers without stale result caching); AC4: openspec/changes/archive/INDEX.md, vendor/dsh clean, verify --strict-warnings 31/31 PASS; AC5: openspec/triggers.md T-033 resolved (3790->469 archive files)
---

# Issue: 冻结区重扫成本：archive 目录每次 verify 全量重读

## 问题与期望结果

`openspec/changes/archive`（559 目录 / 2649 文件）与 `_backlog/_archive`（1140 文件）是只读历史，却留在每次校验的工作树里被反复重读。本卡要止住"**归档越多、verify 越慢**"这条单调上涨曲线。

期望结果：冻结区的校验成本与归档数量脱钩。

**范围更正（据实测）**：母卡 `2026-12-13-closing-cost-root-cause` 的根因 1 把 `openspec` gate 的 4.9s 归因于"559 个 archive 目录被遍历 4 遍"。**实测证明这个归因是错的**，真实构成见 §当前情况。本卡按实测重新定范围。

## 当前情况

### 实测：`openspec` gate 3.8–4.9s 的真实构成

2026-12-13，Node 24.23.0，10 核 macOS，逐项计时：

| 组成 | 冷 | 热 | 占比（按 4.9s gate 计） |
|---|---|---|---|
| `openspec --version`（子进程） | 47ms | — | 1% |
| `openspec schema validate bizsim`（子进程） | **2224ms** | — | 45% |
| `openspec validate --all --strict`（子进程） | **1766–2410ms** | — | 36–49% |
| `auditArchive`（559 目录） | 126ms | 32ms | 2.6% |
| `removedRequirementErrors` | 33ms | 21ms | 0.7% |
| `archiveIndexErrors` | 258ms | 149ms | 5.3% |
| `statusAuditErrors` | 41ms | 28ms | 0.8% |
| `checkOpenSpec`（整 gate） | 3829ms | — | — |
| `checkOpenSpec({skipArchiveIndex})` | 3778ms | — | — |

**4 遍 archive 扫描合计仅 458ms（冷）/ 230ms（热），占 gate 的 9%。三个 openspec CLI 子进程占 ≈4.0s（82%）。**

同理，`surface` gate 整 gate 385ms（冷）/ 140ms（热），`docs-links` 整 gate 509ms（冷）/ 284ms（热）—— 两者合计也不足 1s，且其中只有一部分是冻结区读取。

### 结论：原定方案收益被高估

母卡提出的"按 git tree-hash 缓存冻结区"只能省掉那 ~0.46s，**收益不到 10%**，且要引入缓存失效逻辑与负测试的复杂度。实测还显示：

- 缓存的失效判定本身有成本：`git status --porcelain -uall`（两个冻结区）36ms，`git rev-parse HEAD:<dir>` ×2 共 11ms —— 缓存判定的开销（47ms）已接近它要省下的钱（230–458ms），净收益只有 ~200–400ms。
- archive 扫描热态已很快（OS page cache），冷/热差 2 倍说明 I/O 不是稳定瓶颈。

### 决定性发现：CLI 有 ~1.7s 固定启动税，与校验范围无关

各调用 5 次取中位数（同一台机器、同一时刻）：

| 调用 | min | med |
|---|---|---|
| `node -e 0`（裸启动） | 34ms | 38ms |
| `openspec --version` | 41ms | 92ms |
| `openspec validate --specs --strict` | 1727ms | 1742ms |
| `openspec validate --changes --strict` | 1055ms | 1744ms |
| `openspec validate --all --strict` | 1576ms | 1751ms |
| `openspec validate --archived` | 1375ms | 1751ms |
| `openspec schema validate bizsim` | 1723ms | 1747ms |
| `openspec list --specs` | 1246ms | 2249ms |

**任何非平凡命令都是 ~1.75s**，与它是校验 specs、changes、archived 还是 schema 无关；`--version` 与裸 node 启动都只有 ~40ms。所以这 1.7s 是**模块加载/初始化的固定税，不是 archive 扫描**。

推论：

- `openspec` gate 的 3.5s CLI 成本 = **2 次付费调用 × 1.75s 固定税**（`schema validate bizsim` + `validate --all --strict`），`--version` 几乎免费。
- **CLI 内部并不扫 archive**：`validate --all` 正常态是 `17 passed, 0 failed (17 items)`，即 17 个 spec；archive 不在 `--all` 的枚举内（改名实验里多出的第 18 项正是改名后的 `archive.off` 目录本身被当成 change）。`validate --archived` 同样是 1751ms，未随 archive 规模变化。
- **`--concurrency` 调参无效**：`--concurrency 1` 曾测出 1076ms，但 5 次重复的中位数是 1747ms，与默认 1773ms 无差别 —— 那是噪声。固定税不受并发影响。
- **没有可用的公共 Node API**：`@fission-ai/openspec` 的 `exports["."]` 只导出 `cli/index.js` 与 `core/index.js`；`dist/core/validation/validator.js` **未**从 `core/index.d.ts` 导出（grep 计数 0）。深引用内部路径等于依赖上游内部实现，违反 R-007 的精神，不采用。

**因此本卡的正确治法是消除冗余的 CLI 进程，而不是缓存冻结区**：把 3 次调用里的 2 次付费调用并行化，gate 的 CLI 墙钟从 3.5s 降到 ~1.75s（省 ~1.75s，36%）。

### 附带发现：CLI 把 `archive` 目录名当作 active change 扫描

把 `openspec/changes/archive` 临时改名为 `archive.off` 后，`openspec validate --all --strict` 报：

```
Totals: 17 passed, 1 failed (18 items)
Details: openspec validate archive.off --type change
```

即 CLI **把 archive 目录名本身当作一个待验证的 change**（`--type change`），正常态是 `17 passed, 0 failed (17 items)`。这说明 CLI 的 `--all` 会枚举 `openspec/changes/` 下的每个条目。已完整还原（archive 559 个目录在位，`git status` 干净）。

## 未决问题

1. `openspec schema validate bizsim`（2.2s）与 `validate --all --strict`（1.8–2.4s）能否合并或跳过其一？两者都是子进程启动 + 全量解析，需查 openspec CLI 是否支持单次调用完成两项，或是否存在等价的 Node API。
2. 这两个 CLI 调用是否每次都重解析 `openspec/changes/archive` 的 2649 个文件？若是，则"CLI 内部扫描 archive"才是真正的冻结区成本，只是它发生在子进程里、不在 gate 的 JS 层。
3. 若走缓存路线（§方案与取舍 备选 B），缓存落盘位置必须不新增顶层目录（root registry 是 human decision），候选 `runtime/cache/`（已登记 disposable）。
4. 与 T-033（`openspec/triggers.md:40`，archive rollup）的关系：实测 3,786 文件 / 26MB，未达其 4,000 文件 / 30MB 触发线。

## 下一步

1. 先定 §未决问题 1–2：查 openspec CLI 是否有 Node API 或单次调用覆盖两项校验；用 `--debug`/计时确认 CLI 内部是否扫 archive。**这一步决定本卡是治 CLI 调用还是治冻结区扫描。**
2. 据结论二选一：
   - **A（默认，若 CLI 可合并/走 API）**：合并或改写 CLI 调用，直接削掉 ~2s；本卡以 `change_count: 1` 落地。
   - **B（若 CLI 无法合并且内部确实扫 archive）**：按 tree-hash 缓存 gate 层的 4 遍扫描（净收益 ~200–400ms），并记录"CLI 内部成本不在本卡范围"。
3. 无论哪条，都必须补负测试：改动冻结区内容后，相关断言必须重新生效（缓存不得陈旧）。

## 方案与取舍

### 禁区排查

**R-053**（`openspec/rejected/repo.md:68`）— *Cached local smoke-report reuse / advisory-only per-file coverage / silent baseline relaxation*。
备选 B 的冻结区缓存**不是** R-053 禁的那一类：R-053 禁的是"跨提交复用陈旧的 `pack-install` smoke 报告"（**结果复用**，会掩盖真实 tarball 回归）；备选 B 是**内容寻址的中间结果缓存**——key 为冻结区 git tree-hash，hash 不变则目录内容逐字节相同，缓存不可能陈旧；hash 变则强制重扫。`pack-install` 作为唯一安装证明的地位不动，per-file coverage 硬棘轮不动。

**R-049**（`openspec/rejected/repo.md:36`）— 不按文件/层拆分 change；本卡 `change_count: 1`。

**R-056**（`openspec/rejected/repo.md:92`）— `archive/INDEX.md` 仍只由 `pnpm openspec:index` 生成，不手改。

**R-001** — 不动 `vendor/dsh`；openspec CLI 是 pinned devDependency，不改其源码。

**R-055**（`openspec/rejected/repo.md:84`）— 备选 B 的缓存落在已登记的 `runtime/cache/`（disposable），不移动既有 slot。

### 取舍

- **默认走 A 而非 B**：实测显示 B 的净收益（~200–400ms）小于其复杂度（缓存键、失效路径、负测试、CI 冷克隆行为）。A 直接削 ~2s，且不引入任何"可能陈旧"的机制。
- **不追求"冻结区出厂"**：把 archive 移出工作树会动 `openspec/AGENTS.md` 归档流程与 `docs/engineering/repo-hygiene.md`，属 human decision；且实测显示 archive 的真实成本远低于母卡预估，出厂的收益不足以支撑这个决定。
- **范围诚实**：本卡**不**声称能让 `openspec` gate 从 4.9s 降到 <1s（那是母卡 AC5 的数字，据实测不成立）；本卡验收改为按实测可达的降幅写。

## 验收标准

- AC1: 记录 `openspec` gate 的**分项实测**（3 个 CLI 调用各自耗时 + 4 遍 archive 扫描各自耗时），可由脚本复现；母卡根因 1 的错误归因据实更正 — **已达成**，见 §当前情况
- AC2: 落地后 `openspec` gate 的 CLI 调用次数与总耗时都有实测降幅（给出前后数字），不是"变快了" — **已达成**，见 §落地结果
- AC3: 若走备选 B，负测试证明改动冻结区内容后断言重新生效（缓存不陈旧）；且净收益 ≥ 缓存判定开销 ×3，否则不得引入 — **不适用**，备选 B 未采用（净收益不足，见 §当前情况）
- AC4: `archive/INDEX.md` 不被手改；`git status` 干净；不新增顶层目录；不动 `vendor/dsh` — **已达成**
- AC5: 明确记录与 T-033 的关系（当前 3,786 文件 / 26MB，未达触发线） — **已达成**，见 §未决问题 4

## 落地结果

按 §方案与取舍 的备选 A 落地：**消除冗余 CLI 进程 + gate 内/间并发**，未引入冻结区缓存。

### 改动

| 文件 | 改动 |
|---|---|
| `checks/gates/openspec.ts` | 新增 `checkOpenSpecAsync`：`schema validate bizsim` 与 `validate --all --strict` 两个只读 CLI 调用并行；其余判定逻辑抽到 `finishOpenSpec`，同步版行为不变 |
| `checks/gates/static-shapes.ts` | 新增 `checkStaticShapesAsync`：3 个互不依赖的 tsc 并行；scripts 工程加 `--incremental --tsBuildInfoFile runtime/cache/…`（`runtime/` 已 gitignore，hygiene 只拒 tracked 的 `*.tsbuildinfo`） |
| `checks/gates/index.ts` | 新增 `runAllGatesConcurrently` + `ASYNC_GATE_LIST` + `SEQUENTIAL_GATES`（`pack → pack-artifact → pack-install` 保持串行）；同步 `runAllGates` 保留 |
| `checks/verify/verify.ts` | 默认走并发 runner，`--sequential` 可切回原路径 |
| `tests/checks/verify/local-gates.test.ts` | 新增 4 个用例：并发/串行结果等价、乱序完成仍按声明序、async gate 崩溃被捕获、skip 与 pack 链顺序 |

### 实测（2026-12-13，Node 24.23.0）

| 项 | 前 | 后 |
|---|---|---|
| `openspec` gate 两次付费 CLI | 4438ms（串行） | **1738ms**（并行，退出码与 `17 passed, 0 failed` 一致） |
| `static-shapes` gate | 5248ms | **1353ms**（warm，ok=true / 0 errors 一致） |
| `verify:fast` 墙钟 | 30.0s | **10.6–12.4s** |
| 完整 `verify`（31 gates） | — | **20.0s** |
| `gatesMs` vs `durationMs` | 15334 vs 15335（纯串行铁证） | **146295 vs 11104**（并发生效） |

### 验证

- `pnpm verify:fast` 29 gates PASS；`pnpm verify` 31 gates PASS
- `pnpm test` 294 文件 / 2747 用例 PASS
- `pnpm test:checks` 96 文件 / 777 用例 PASS
- `git status` 干净；未新增顶层目录；未动 `vendor/dsh`；`archive/INDEX.md` 未手改

### 遗留

`runAllGatesConcurrently` 的并发只对**异步 gate** 生效；同步 gate 仍在单线程串行（`await` 同步函数不让出事件循环）。当前并发来自 `static-shapes`/`openspec` 两个 gate 内部已改异步的部分。进一步把其余 gate 改为子进程隔离可继续压缩，但那是独立的地基改造，留待门禁执行架构卡处理。

## Change map
- change_count: 0
- changes: none
- carried_by: none
- why_this_many: none: 战术层 CLI/gate 并行化已随 `0ba9aada`/`df219942` 直接验证交付，长期两区归档代谢已分别拆由 [2026-12-13-backlog-archive-metabolism](2026-12-13-backlog-archive-metabolism.md)（`471351e8`）与 [2026-12-13-openspec-archive-metabolism](2026-12-13-openspec-archive-metabolism.md)（`b4228981`）独立闭环，本母卡以 `0-change` 汇总结单。
- not_split_because: 遵循 R-049，本卡不另开 change；战略归档代谢按独立契约边界拆由两张子卡各自闭环。
- landing_order: none: `0ba9aada` -> `df219942` -> `471351e8` -> `b4228981`

## 后续拆分与最终实测闭环（2026-12-13）

经独立研究 [archive-lifecycle-and-metabolism](../research/2026-12-13-archive-lifecycle-and-metabolism/README.md) 调研：本卡的**战术层落地**（消除串行 CLI 税、`0ba9aada`）与**长期战略归档代谢双线**均已全部闭环并实测验收：

1. **Backlog Archive 线**（已结归档）：[2026-12-13-backlog-archive-metabolism](2026-12-13-backlog-archive-metabolism.md)（提交 `471351e8`，change `backlog-archive-metabolism`）
2. **OpenSpec Archive 线**（已结归档）：[2026-12-13-openspec-archive-metabolism](2026-12-13-openspec-archive-metabolism.md)（提交 `b4228981`，change `openspec-archive-metabolism`）

### 最终前后实测对比（ clean `b4228981`，Node `v24.23.0`，10 核 macOS）

| 指标 | 基线（`d19fa58e` 前） | 战术并发行后（`0ba9aada`） | 战略归档代谢闭环后（`b4228981`） |
|---|---|---|---|
| `openspec/changes/archive/` 规模 | 556 目录 / 2,649 文件（`13M`） | 556+ 目录 / 2,649+ 文件 | **50 目录 / 225 跟踪文件（`1.4M`）** |
| `archive/STATUS.md` / `INDEX.md` | `129,498 B` / `167 KiB` | 未缩减 | **`9,517 B` / `17,870 B`**（+ `ledger.json` `77,156 B`） |
| `_backlog/_archive/` 规模 | 1,141 文件（`13M`） | 1,141 文件 | **244 跟踪文件（`3.8M`）**（`ledger.json` `9,831 B` + `escape-stats.json` `18,709 B`） |
| 全仓 `git ls-files`（两归档池占比） | 3,790 归档文件（`~79%`） | — | **1,491** 总文件（两归档池合计 **469**） |
| `pnpm verify:fast` 墙钟 | `30.0s`（全串行） | `10.6–12.4s` | **`4.04s`**（`durationMs=4040`, `gatesMs=15924`） |
| `pnpm verify --strict-warnings`（31 gates） | — | `20.0s` | **`9.30s`**（`durationMs=9304`, `gatesMs=25585`） |
| 关键门禁分项（`openspec` / `surface` / `docs-links`） | `3829–4900ms` / `385ms` / `509ms` | `1738ms`(CLI 并行) / — / — | **`1752ms` / `92ms` / `245ms`**（CLI 固定启动税外 JS 扫描近乎归零） |

## 落地关联

- change: none (tactical `0ba9aada`/`df219942` + child cards `471351e8`/`b4228981` verified complete)
- AC1: `checks/gates/openspec.ts`, `probes/analyze/archive.ts`, §当前情况实测表 (5 次重复中位数分解 3 CLI + 4 扫描并更正母卡根因 1)
- AC2: `checks/gates/openspec.ts`, `checks/gates/static-shapes.ts`, `checks/gates/index.ts`, `0ba9aada`, `471351e8`, `b4228981` (`openspec` `4438ms->1752ms`, `verify:fast` `30.0s->4.04s`, `verify --strict-warnings` `9.30s`)
- AC3: `openspec/rejected/repo.md#r-053` (未采用 R-053 所拒结果复用缓存，战略线改走 L0/L1/L2 确定性冷账本 + Fail-closed GC)
- AC4: `openspec/changes/archive/INDEX.md`, `vendor/dsh` (0 修改, `pnpm verify --strict-warnings` `PASS (31 gates)`, 零新增根目录)
- AC5: `openspec/triggers.md` (`T-033` 已随 `471351e8` 与 `b4228981` 闭环解决, 总归档由 3,790 文件缩至 469 文件)
