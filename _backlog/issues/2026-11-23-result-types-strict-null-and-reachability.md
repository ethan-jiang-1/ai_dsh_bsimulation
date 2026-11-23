---
status: 推敲中
opened: 2026-11-23
type: Task
---

# Issue: 显式读取结果、34 处吞错收口、核心 strictNullChecks 棘轮与双向可达性

> 来源研究：[2026-11-23-preventive-coding-and-detection](../research/2026-11-23-preventive-coding-and-detection/README.md)（[尸检与现状](../research/2026-11-23-preventive-coding-and-detection/2026-11-23-post-single-owner-autopsy.md) + [预防编程实践](../research/2026-11-23-preventive-coding-and-detection/coding-practices-prevention.md) + [非 E2E 找 Bug](../research/2026-11-23-preventive-coding-and-detection/bug-finding-methods-beyond-e2e.md) + [自研领域 Linter](../research/2026-11-23-preventive-coding-and-detection/custom-domain-linter.md)）；前置首发卡：[2026-11-23-domain-linter-and-chaos-matrix](../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md)（已结，本卡待结合其实测数据进行定稿推进）。

## 问题与期望结果

在首发卡解决“案例 I/O 不可绕过 + 兄弟操作骨架 + 混沌 FS 矩阵”之后，后单一拥有者 42 张缺陷中剩余的第二大复发源是**错误归因坍缩（7/42 张：`BUG-186, 194, 195, 197, 204, 206, 211`）**、**校验器↔渲染器/终态语义脱节（`BUG-187, 220, 222`）**与**干净夹具漏掉历史脏现场（`BUG-223`）**：

1. **34 处 `catch → null/false` 与 52 处裸 `JSON.parse`**：HEAD `2199c714` 只读审计定位到全仓 34 处把异常直接折叠成 `null`/`false`/`undefined` 的宽 `catch`（含 `src/lib/read.mjs:37` 的 `caseFiles.stat` 吞 `GrammarError`、`src/hitl/answers.mjs`、`src/hitl/egress.mjs`、`src/lib/publish.mjs`、`src/lib/trace.mjs`、`src/cockpit/process.mjs:300`、`src/cockpit/projection.mjs:37`），以及多处 `JSON.parse(...).items` 顶层 `null` 裸解引用。
2. **类型检查处于宽松档，品牌路径与空值错位不可见**：`checks/gates/static-shapes.mjs` 当前运行 `--strict false --noImplicitAny false`。对 7 个核心文件实测证明：开启 `strictNullChecks: true` 仅报 41 错且当场暴露 `brief-core.mjs:71` 参数签名漂移，投入产出极高；而开启 `noImplicitAny` 则暴涨至 445 错噪音过高。
3. **缺校验器↔渲染器双向可达性验证与历史脏现场回归**：测试总从全新空目录开始，既未反向校验“UI/渲染器支持的每个状态分支能否通过上游 validator（防 BUG-220）”，也未拿历史旧版本留下的持久化状态/旧会话测试当前代码（防 BUG-223）。

**期望结果**：用显式判别式 `ReadResult` + 单一 `readJsonObject` + 2 条新增领域 Linter 规则（`no-silent-error-collapse`、`no-unchecked-json-deref`）彻底消灭“损坏/越界被当成缺失”；为核心边界模块建立 `strictNullChecks` + 品牌路径类型棘轮；补齐双向可达性矩阵、跨消费者一致差分语料与历史脏现场回归夹具。

## 当前情况

- 已完成 HEAD `2199c714` 的 34 处吞错定位、52 处 `JSON.parse` 统计与 7 个核心文件 `tsc --strictNullChecks` 实测（41 错）。
- 本卡按“先落首发卡验效、再启第二波”原则保持 `推敲中`，暂不锁定 `Change map` 与具体规格 delta。

## 未决问题

1. **首发卡实测反馈**：[2026-11-23-domain-linter-and-chaos-matrix](../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md) 3 个 change（及衍生的 `BUG-226`）已全部归档关闭；其混沌矩阵已覆盖 `state.json` 损毁直拒，剩余 34 处隐蔽吞错（如 `read.mjs:stat`、`cockpit/process.mjs`、`hitl/`）与 `STRICT_FILES` 核心范围仍归本卡定稿。
2. **品牌类型覆盖面**：`STRICT_FILES` 首批锁定 7 个核心文件（`paths`/`read`/`write`/`brief-core`/`run-settings`/`case-archive`/`case-export`）还是同步纳入 `case-ops`/`cockpit/projection`/`process`？待启动本卡时按实际报错量定标。
3. **第三波储备是否顺带并入**：若首发卡后文法或状态机交互仍有新逃逸，再评估是否把 `document.mjs` 状态机化/Fuzz 并入本卡或另立第三卡。

## 下一步

1. 基于前置首发卡 [2026-11-23-domain-linter-and-chaos-matrix](../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md) 归档实测，按实际清单敲定本卡 `AC1..ACn` 与 `## Change map`（候选 3 个 change），再推进至 `待落地`。

## 方案与取舍

候选方向（待前置卡收口后定稿）：

1. **显式读取结果与吞错收口**：统一 `ReadResult`（`ok | absent | escaped | corrupt | unreadable`）与 `readJsonObject`，逐一审计收口 34 处 `catch → null/false`（修掉 `read.mjs:37` `caseFiles.stat` 吞 `GrammarError` 等真隐患），并在 `checks/gates/document-only.mjs` 增补 `no-silent-error-collapse` 与 `no-unchecked-json-deref` 两条 AST 规则。
2. **核心模块 `strictNullChecks` 棘轮与品牌路径类型**：在 `checks/gates/static-shapes.mjs` 增加 `STRICT_FILES` 第二组严格检查（开启 `strictNullChecks: true`，保持 `noImplicitAny: false` 避开 445 错噪音），为 `paths.mjs`/`read.mjs`/`write.mjs` 定义 JSDoc `@typedef` 品牌路径类型与 `assertNever` 详尽检查，修复 `brief-core.mjs:71` 签名漂移。
3. **双向可达性、跨消费者差分与脏现场快照**：
   - 枚举 Brief / Process / Cases 全部展示分支与终态（`ask.noRecommendation`、`closed`、`row.error`、`settings-unreadable`、`no-run` 等），断言上游 validator 放行且下游命中目标渲染分支；
   - 跨消费者差分测试：同一批 30 个好/坏/越界案例喂给 CLI、Cockpit、Host、Pack，断言核心状态判断一致；
   - `tests/fixtures/legacy-homes/` 跟踪极轻量文本快照（v7–v11 案例、schema-1 `setup.json`、升级前遗留非 transient blank viewer session、死 PID `.claim` 残留），防止跨版本升级回归。

**明确不做**：不全仓迁移 `.ts`；不开启全文件 `noImplicitAny`；不引入运行期 Schema 库（Zod/Ajv）。

## 验收标准

- 待前置卡归档后定稿为可观测的 `AC1..ACn`（含 34 处清单逐项清零/显式理由豁免、`STRICT_FILES` 0 错误、双向可达性与脏现场快照全绿、接线 mutant 全杀）。

## Change map

- change_count: pending
- changes: none
- why_this_many: 前置卡 `2026-11-23-domain-linter-and-chaos-matrix` 尚未落地；待其混沌矩阵与领域 Linter 实测验效后，再按能力边界切分 2–3 个有界 change（候选：`read-result-and-catch-linter`、`strict-null-brand-ratchet`、`reachability-and-dirty-home`）。
- not_split_because: pending
- landing_order: pending
