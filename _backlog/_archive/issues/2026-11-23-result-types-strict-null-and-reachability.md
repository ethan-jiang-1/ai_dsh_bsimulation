---
status: 已结
opened: 2026-11-23
type: Task
review: agent
reviewed: 2026-11-23
reviewer: subagent:628cbdbe-317c-4982-95aa-d057085fb313
review_note: AC1: ReadResult/readJsonObject in read.mjs (tests/lib/method/read.spec.mjs); AC2: caseFiles.stat G18 propagation and catch closures across src/ and scripts/; AC3: no-silent-error-collapse and no-unchecked-json-deref AST rules (tests/checks/gates/document-only.test.mjs); AC4: STRICT_FILES strictNullChecks ratchet, branded paths, and assertNever (tests/checks/gates/static-shapes.test.mjs); AC5: bidirectional Brief/Process/Cases/RunSettings reachability (tests/lib/cockpit/reachability.spec.mjs); AC6: cross-consumer parity and legacy-homes fixtures (tests/cli/cross-consumer-dirty-home.e2e.mjs); AC7: M30-M36 36/36 KILLED, verify 21/21 PASS, 190 suites / 1659 PASS.
---

# Issue: 显式读取结果、吞错 AST 门禁、核心 strictNullChecks 棘轮与双向可达性

> 来源研究：[2026-11-23-preventive-coding-and-detection](../../research/2026-11-23-preventive-coding-and-detection/README.md)（[尸检与现状](../../research/2026-11-23-preventive-coding-and-detection/2026-11-23-post-single-owner-autopsy.md) + [预防编程实践](../../research/2026-11-23-preventive-coding-and-detection/coding-practices-prevention.md) + [非 E2E 找 Bug](../../research/2026-11-23-preventive-coding-and-detection/bug-finding-methods-beyond-e2e.md) + [自研领域 Linter](../../research/2026-11-23-preventive-coding-and-detection/custom-domain-linter.md)）；前置首发卡：[2026-11-23-domain-linter-and-chaos-matrix](../../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md)（已结）。

## 问题与期望结果

在首发卡解决“案例 I/O 不可绕过 + 兄弟操作骨架 + 混沌 FS 矩阵”之后，后单一拥有者 42 张缺陷中剩余的第二大复发源是**错误归因坍缩（7/42 张：`BUG-186, 194, 195, 197, 204, 206, 211`）**、**校验器↔渲染器/终态语义脱节（`BUG-187, 220, 222`）**与**干净夹具漏掉历史脏现场（`BUG-223`）**：

1. **45 处无鉴别宽 `catch → null/false/[]/{}` 与 8 处裸 `JSON.parse(...).prop` 解引用**：HEAD `8ea6188c` 实测 110 个生产文件内仍有 45 处未检 `error.code`/`GrammarError` 直接返回 `null`/`false`/`[]`/`{}` 的宽 `catch`（含 `src/lib/read.mjs:34-39` 的 `caseFiles.stat` 吞 `GrammarError`、`src/hitl/{answers,egress}.mjs`、`src/lib/{publish,trace,check,navigation,present-receipt}.mjs`、`src/cockpit/{process,projection,cases}.mjs`），以及 8 处 `JSON.parse(...).items`/`.sources`/`.verdict`/`.version` 顶层裸解引用。
2. **类型检查处于宽松档，品牌路径与空值错位不可见**：`checks/gates/static-shapes.mjs` 当前运行 `--strict false --noImplicitAny false`。对 10 个核心边界文件（`paths`/`read`/`write`/`brief-core`/`run-settings`/`case-archive`/`case-export`/`case-ops`/`cockpit/projection`/`cockpit/process`）在 HEAD `8ea6188c` 实测开启 `strictNullChecks: true` 合计仅 45 错（暴露 `brief-core.mjs:71`、`cockpit/projection.mjs`、`cockpit/process.mjs`、`run-settings.mjs` 真实签名与可空访问错位）。
3. **缺校验器↔渲染器双向可达性验证与历史脏现场回归**：测试多从全新空目录起步，尚未校验渲染分支与上游 validator 的双向闭合性，也缺少跨版本升级遗留脏现场夹具。

**期望结果**：用显式判别式 `ReadResult` + 单一 `readJsonObject` + 2 条新增领域 Linter 规则（`no-silent-error-collapse`、`no-unchecked-json-deref`）彻底消灭“损坏/越界被当成缺失”；为核心边界模块建立 `strictNullChecks: true` + 品牌路径类型棘轮；补齐双向可达性矩阵、跨消费者一致差分语料与历史脏现场回归夹具。

## 当前情况

- 前置卡 [`2026-11-23-domain-linter-and-chaos-matrix`](../../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md) 已完成全部 3 个 change 及衍生缺陷 `BUG-226` 并归档结单（`HEAD 8ea6188c`，`21/21 verify`、`187 suites / 1648 PASS`、`29/29 mutants KILLED`）。
- HEAD `8ea6188c` 实测定标：未检 `error.code`/`GrammarError` 直接 `return null/false/[]/{}` 的宽 `catch` 共 45 处；顶层 `JSON.parse(...).prop` 裸解引用共 8 处；对 10 个核心候选文件实跑 `tsc --strictNullChecks --noImplicitAny false`（含传递依赖共 36 文件），核心 10 文件自身合计 45 错（`paths.mjs: 0`、`read.mjs: 0`、`brief-core.mjs: 1`、`case-export.mjs: 3`、`case-archive.mjs: 5`、`case-ops.mjs: 6`、`run-settings.mjs: 6`、`write.mjs: 8`、`cockpit/projection.mjs: 8`、`cockpit/process.mjs: 8`）。

## 未决问题

1. **品牌类型首批范围**：已实测确定将 10 个核心文件一并纳入首批 `STRICT_FILES`（同时保持 `--noImplicitAny false`）；其零报错通过后再视需要外延，不混入全仓匿名参数噪音。
2. **与 Issue 1 边界衔接**：`state.json` 损毁直拒、symlinked `FINAL.md` 与 `runs/` 碰撞已由 Issue 1 收口；本卡 Change 1/3 与 3/3 聚焦剩余 45 处宽 `catch`、8 处裸 `JSON.parse(...).prop`、展示分支可达性与遗留脏现场。
3. **第三波储备边界**：词法状态机重构（`document.mjs`）与 Fuzz 仍留在第三波储备，不并入本卡以保持 `N <= 3` 有界性。

## 下一步

1. 按 `1/3 → 2/3 → 3/3` 串行开单、实施、验证、独立审查并归档：
   `pnpm openspec:new <change> --issue 2026-11-23-result-types-strict-null-and-reachability --count 3 --this-change <n>/3`
2. Change 1/3（`read-result-and-catch-linter`）与 2/3（`strict-null-brand-ratchet`）触及 `seam: gate`/`protocol`，归档前均须独立只读 `subagent:<id>` 盲审；全部 3 个 change 归档时 `--close` 本卡。

## 方案与取舍

采用**单一 Issue + 3 个按 OpenSpec 能力边界切分的有界 Change**（严格满足每 change ≤ 2 个 capability、≤ 4 条 delta requirement 及 [`issues-to-openspec.md`](../../methods/issues-to-openspec.md) `N ≤ 3` 规则）：

1. **`read-result-and-catch-linter`（1/3，能力：`run-protocol` + `run-gates`）**：
   - 在 `packages/bizsim-pack/src/lib/read.mjs` 提供判别式 `ReadResult`（`ok | absent | escaped | corrupt | unreadable`）与单一 `readJsonObject`（拒绝 `null`/`Array`/非对象 JSON）；修复 `caseFiles.stat` 盲吞 `GrammarError`（仅 `ENOENT` 返回 `null`，symlink 逃逸等必须透传）。
   - 逐项审计并收口 HEAD `8ea6188c` 实测的 45 处无鉴别 `catch → null/false/[]/{}` 与 8 处 `JSON.parse(...).prop` 裸解引用（`cockpit/process.mjs`、`cockpit/projection.mjs`、`gates/final.mjs`、`pack.mjs`、`hitl/`、`publish.mjs`、`trace.mjs` 等，可选/缺省处改为显式 `error?.code === 'ENOENT'` 或 `ReadResult`/`readJsonObject`）。
   - 在 `checks/gates/document-only.mjs` 增补两条 TS-AST 规则：`no-silent-error-collapse` 与 `no-unchecked-json-deref`（复用既有 `// bizsim-lint-allow <rule>: <reason>` 行级理由机制），并在 `tests/checks/gates/document-only.test.mjs` 补齐正反红绿单测。
2. **`strict-null-brand-ratchet`（2/3，能力：`run-gates` + `run-protocol`）**：
   - 在 `checks/gates/static-shapes.mjs` 增设第二段严格检查（仅对 `STRICT_FILES` 10 个核心边界文件启用 `strictNullChecks: true`，保持 `--noImplicitAny false`），先红复现 45 个严格空值错后清零锁定。
   - 在 `paths.mjs`/`read.mjs`/`write.mjs`/`case-ops.mjs` 定义 JSDoc `@typedef` 品牌路径与 `ReadResult` 类型、`assertNever` 详尽检查，修复 `brief-core.mjs:71`、`cockpit/{projection,process}.mjs`、`run-settings.mjs` 等签名与可空访问错位，并在 `tests/checks/gates/` 为 `static-shapes` 增加严格空值回退红灯单测。
3. **`reachability-and-dirty-home`（3/3，`skip_specs: true` / `--no-spec`，纯测试/夹具与接线负控变更）**：
   - 建立轻量遗留脏现场夹具目录 `tests/fixtures/legacy-homes/`（含 v7–v10 遗留案例、schema-1 `setup.json`、旧版非 transient blank viewer session、死 PID `.claim` 残留等）。
   - 落地**校验器↔渲染器双向可达性矩阵**（穷举 Brief/Process/Cases/RunSettings 各展示分支与终态，验证合法态通过上游 validator 且故障态精确命中下游分支）与**跨消费者一致性差分矩阵**（CLI/Cockpit/Host/Gates 对同一批好/坏/越界与脏现场语料判定一致）。
   - 在 `checks/mutants/run.mjs` 新增覆盖 `ReadResult`/`caseFiles.stat` G18 透传、`no-silent-error-collapse`/`no-unchecked-json-deref`、`STRICT_FILES` 与可达性/脏现场的接线 mutant，确认全部 `KILLED`（本 change 严禁修改 `packages/bizsim-pack/src/`；若矩阵发现真实缺陷须按 `_backlog/methods/bug-fix.md` 另开 BUG 卡独立闭环）。

**明确不做**：不全仓迁移 `.ts`；不开启全文件 `noImplicitAny`；不引入运行期 Schema 库（Zod/Ajv）；不把 `document.mjs` 状态机化/文法 Fuzz 并入本卡（留第三波储备）。

## 验收标准

- **AC1（`ReadResult` 与 `readJsonObject` 单一读核）**：`packages/bizsim-pack/src/lib/read.mjs` 导出判别式 `ReadResult`（`ok | absent | escaped | corrupt | unreadable`）与 `readJsonObject`（拒绝顶层 `null`/数组/非对象 JSON）；全仓消除 `JSON.parse(...).prop` 顶层裸解引用崩溃。
- **AC2（宽 `catch` 逐项收口与 `caseFiles.stat` 透传 G18）**：`caseFiles.stat` 仅将 `ENOENT` 视作缺失并返回 `null`，`GrammarError`（如 G17/G18 symlink 越界）显式抛出；HEAD 实测的 45 处无鉴别吞错逐一收口并通过静态检查。
- **AC3（`document-only` AST 新规则红绿验证）**：`checks/gates/document-only.mjs` 新增 `no-silent-error-collapse` 与 `no-unchecked-json-deref` 并接入默认门禁，正反红绿用例在 `tests/checks/gates/document-only.test.mjs` 通过且 `pnpm verify` 0 错误。
- **AC4（`STRICT_FILES` `strictNullChecks` 棘轮与品牌类型）**：`checks/gates/static-shapes.mjs` 对 10 个核心边界文件强制运行 `strictNullChecks: true` 且 0 错误；`brief-core.mjs:71` 及同类可空签名漂移修复完成；具备 `@typedef` 品牌类型与 `assertNever` 详尽检查。
- **AC5（校验器 ↔ 渲染器双向可达性矩阵）**：自动化 spec 测试覆盖 Brief/Process/Cases/RunSettings 目标展示分支与终态，验证合法渲染输入不被上游 validator 误拒，且每个退化/错误分支对应真实的降级渲染输出。
- **AC6（跨消费者一致差分与遗留脏现场回归）**：`tests/fixtures/legacy-homes/` 遗留夹具纳入 `pnpm test`，CLI、Cockpit、Host、Gates 跨消费者对统一语料与历史脏现场判定一致（不把损坏/越界/旧版状态折叠为虚假正常）。
- **AC7（接线 mutant 与全量门禁）**：`checks/mutants/run.mjs` 新增对应 wiring mutant 并全数 `KILLED`；全部 3 个 change 依次通过 `pnpm verify`、`pnpm test`、`pnpm openspec:check` 与独立只读 subagent 盲审后归档关闭本卡。

## Change map

- change_count: 3
- changes: `read-result-and-catch-linter`, `strict-null-brand-ratchet`, `reachability-and-dirty-home`
- why_this_many: 按 OpenSpec 能力边界与 `skip_specs` 隔离原则切分为 3 个递进且独立可审的有界切片：1) `run-protocol` + `run-gates`（显式读取结果与吞错 AST Linter）；2) `run-gates` + `run-protocol`（核心模块 `strictNullChecks` 棘轮与品牌路径类型）；3) `skip_specs: true`（仅触及测试、遗留脏现场夹具与 wiring mutant 的双向可达性/差分矩阵，不触碰 `packages/bizsim-pack/src/`）。
- not_split_because: `ReadResult`/`readJsonObject` 与收口 45 处宽 `catch`、8 处裸 JSON 解引用同属“显式错误区分不吞错”同一契约，合在 1/3；`STRICT_FILES` 棘轮与对应的核心 JSDoc/可空修复同属“静态可空与品牌边界”契约，合在 2/3；可达性/跨消费者差分/脏现场夹具共享同一套测试语料与运行矩阵，合在 3/3。
- landing_order: `read-result-and-catch-linter` (1/3) → `strict-null-brand-ratchet` (2/3) → `reachability-and-dirty-home` (3/3)

## 落地关联

- change: `read-result-and-catch-linter` (archived 2026-11-23)
- change: `strict-null-brand-ratchet` (archived 2026-11-23)
- change: `reachability-and-dirty-home` (archived 2026-11-23)
