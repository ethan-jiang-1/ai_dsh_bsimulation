---
status: 已结
opened: 2026-11-24
type: Task
review: agent
reviewed: 2026-11-24
reviewer: subagent:cfe52573-1f00-418c-9243-f0405d16f883
review_note: AC1: checks/gates/document-only.mjs + tests/checks/gates/document-only.test.mjs + packages/bizsim-pack/src/lib/gates/assessment.mjs; AC2: checks/gates/document-only.mjs + tests/checks/gates/document-only.test.mjs + packages/bizsim-pack/src/lib/gates/sources.mjs; AC3: checks/gates/static-shapes.mjs + packages/bizsim-pack/src/client/react.mjs + tests/checks/gates/static-shapes.test.mjs + node checks/verify/typecheck.mjs; AC4: checks/mutants/run.mjs#M37-M42 (42/42 KILLED) + 345/345 gate tests + subagent cfe52573 PASS
---

# Issue: 预防性检测棘轮收紧（AST 吞错/解引用扩展 + STRICT_FILES 扩表 + 回归 Mutant）

## 问题与期望结果

`BUG-227..BUG-247`（21 张缺陷）全部修复完毕，但其中多类问题原本应由仓库既有静态门禁或负控在提交前拦截，因以下 3 类检测缺口导致在 Wave 1-3 修复前才被人工审计发现：

1. **`no-silent-error-collapse` 检出死角（`checks/gates/document-only.mjs`）**：
   - `catchInspectsOrReports` 只要看到整个 `catch` 块里有一句 `if (error instanceof ...) ...` 或 `error.code` 检查就放行整个块，漏过了前面分支处理特例、末尾却无条件 `return null;` 吞掉 `EACCES`/`EISDIR` 的尾跌落模式（`BUG-242` `manual.mjs`、`BUG-245` `case-ops.mjs`）；
   - `isSentinelReturn` 只识别 `null`/`false`/`undefined`/`[]`/`{}`，漏过了空容器构造 `new Map()` / `new Set()`（例如 `gates/assessment.mjs#sourceLedger`）以及无守卫 `catch` 中把输入/版本回落为默认值（`return text` / `version = 1`，`BUG-237`）。
2. **`no-unchecked-json-deref` 仅覆盖单句属性访问（`checks/gates/document-only.mjs`）**：
   - 只抓 `JSON.parse(...).prop`，放过了 `const data = JSON.parse(...); ... data.prop` 多句先解析后直接解引用的等价写法（`BUG-228`、`BUG-232`、`BUG-236`、`BUG-237`），以及 `readJson` 返回 `null` 或 `new Map()` 后的漏错路径。
3. **`STRICT_FILES` 覆面过窄与客户端 React 误报阻塞（`checks/gates/static-shapes.mjs`）**：
   - `src/client/react.mjs` 声明 `export let React = null;` 未标注类型，导致任何 `src/client/surfaces/*.mjs` 纳入 `STRICT_FILES` 时被无关的 `'React' is possibly 'null'` 阻塞（从而掩盖 `BUG-243` 的真实 nullable 解引用）；同时 `BUG-227..BUG-247` 修复涉及的核心模块（`digest.mjs`、`manual.mjs`、`ledger.mjs`、`session-log.mjs`、`calc.mjs`、`research.mjs`、`hitl/egress.mjs`、`cockpit/cases.mjs`、`actions.mjs`、`settings.mjs`、`process.mjs` 等）尚未全部锁定进 `STRICT_FILES`。
4. **接线负控缺位（`checks/mutants/run.mjs`）**：
   - 新增的高危不变量（`adoptionGuardsOpen` 读取 `.call?.recommendation`、`publishRun` 回执 Containment 先行、`manualDrift` 将 `EACCES`/`EISDIR` 判为 `unreadable`、`computeMetric` 拒绝布尔/`null`/空串强转、`canonicalLedger` 拒绝 `null`）尚无对应的 `checks/mutants/run.mjs` 负控。

**期望结果**：在不引入新依赖、不新建第 22 个门禁的前提下，收紧 `document-only.mjs`、`static-shapes.mjs`、`checks/mutants/run.mjs` 并在产品侧清理任何新规则命中的同类残留，让 `BUG-227..BUG-247` 同族缺陷在提交前自动变红阻断。

## 当前情况

- `BUG-227..BUG-247` 全部 21 卡已修复并通过 `prove-red` RED→GREEN 与归档关闭（`_backlog/bugs/` 已清零）。
- 只读扫描已确认：`gates/assessment.mjs:21-25`（`catch { return new Map(); }`）、`gates/sources.mjs:41-42`（`sources.json` 为 `null` 时静默返回空集）及若干多句 `const data = JSON.parse(...)` 调用尚在活代码中；`src/client/react.mjs` 未标注 `/** @type {any} */`。

## 未决问题

- 本卡修改 `checks/gates/` 与产品门禁文件，归档前须由独立只读 `research` 子代理完成审校并记录 `--reviewer subagent:<id>`。

## 下一步

1. 将本卡推进至 `待落地`，开立 OpenSpec change `preventive-detector-ratchet`。
2. 依次收紧 AST linter、清理活代码同名敞口、扩展 `STRICT_FILES`、补充 `checks/mutants/run.mjs` 负控并全量验绿归档。

## 方案与取舍

采用单个 `issue` + 1 个有界 Change（`preventive-detector-ratchet`）：
- **`document-only.mjs`**：收紧 `no-silent-error-collapse`（覆盖空 `new Map()`/`new Set()`、无守卫 `catch` 的默认值赋值回退、`catch` 末尾无条件 sentinel 跌落）与 `no-unchecked-json-deref`（在单块/函数内跟踪 `const/let x = JSON.parse(...)` 在未经对象守卫前的 `.prop`/`[k]` 解引用），清理活代码同族敞口。
- **`static-shapes.mjs` + `client/react.mjs`**：在 `react.mjs` 标注 `/** @type {any} */ (null)` 消除无关误报后，将经过 `--strictNullChecks` 验证的核心域/客户端模块纳入 `STRICT_FILES`。
- **`checks/mutants/run.mjs` + 门禁单测**：补充覆盖上述规则的正反 AST 单测、strict-shapes 测试与实跑 Mutant 负控（`M37+`）。

## 验收标准

- **AC1（AST 防吞错规则收紧）**：`no-silent-error-collapse` 捕获 `new Map()`/`new Set()`、无条件末尾 `return null` 跌落与无守卫 `catch` 变量默认值回退；`tests/checks/gates/document-only.test.mjs` 含正反单测，且活代码（含 `gates/assessment.mjs`）零违规。
- **AC2（多句 unchecked JSON.parse 检出）**：`no-unchecked-json-deref` 捕获同作用域未经对象守卫的 `const x = JSON.parse(...); x.prop`；活代码同类风险点（含 `gates/sources.mjs` 等）已收口或经显式校验/理由豁免。
- **AC3（`STRICT_FILES` 扩表通过）**：`client/react.mjs` 消除 `React` 假阳性后，新增域与客户端模块加入 `checks/gates/static-shapes.mjs#STRICT_FILES`，`pnpm typecheck` 与 `tests/checks/gates/static-shapes.test.mjs` 全绿。
- **AC4（回归 Mutant 与全门禁）**：`checks/mutants/run.mjs` 新增覆盖上述不变量的 mutant 并全部 `KILLED`；全仓 `pnpm test`、`pnpm test:mutants`、`pnpm verify` 与独立只读子代理审查全过。

## Change map

- change_count: 1
- changes: `preventive-detector-ratchet`
- why_this_many: single detector-hardening change uniting AST rules, sibling cleanups, strictNullChecks expansion, and mutants.
- not_split_because: AST rules, sibling cleanups they immediately flag in `verify`, and mutants verifying them form one coherent ratchet loop.
- landing_order: `preventive-detector-ratchet` (1/1)

## 落地关联

- change: `preventive-detector-ratchet` (archived 2026-11-24)
