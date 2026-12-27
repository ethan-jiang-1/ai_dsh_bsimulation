# Design

## Context

- 涉及平面：deterministic software plane（静态 AST 门禁、代码注释/类型契约、工程与治理文档）；不改运行时模型可见提示词。
- 上游研究：`_backlog/_archive/`（待归档时迁移）的 `2026-12-27-ai-era-comment-prose-and-agent-control` 已完成两路独立红蓝对抗、805 文件 AST 正反标定与 800+ 历史逃逸缺陷考古（Plane 1 代码注释逃逸 = 0 起）。
- Checked rejected: `R-001`, `R-030`, `R-047`, `R-048`, `R-049`, `R-050`, `R-052`, `R-053`, `R-061`
- Supersedes: none

## Goals / Non-Goals

- Goals:
  - 清除全部经 AST 与逐行核验的存量错挂 JSDoc（12 处堆叠 + 2 处单块错位）、`brief-core.ts` 撒谎类型/供词、9 处过期注释/私号与 6 处 Plane 3 文档硬事实错误。
  - 将零误报 AST 检查（连续堆叠 JSDoc + 非测试注释封闭令牌/死 `.mjs` 引用）并入既有 `checks/gates/static-shapes.ts`，`GATE_LIST` 保持 32。
  - 在 `tests/contracts/doc-contract.spec.ts` 用真实 `BIZSIM_TYPED_TOOL_NAMES` + `BIZSIM_CASE_ENTRY_TOOL_NAME` 锁住 `docs/architecture/roles-and-pev.md` Lead 工具表。
  - 将长期治理边界内化到 `openspec/rejected/repo.md`（`R-062`）、`openspec/triggers.md`（`T-034`）与 `docs/engineering/code-discipline.md`（只加 `vendor/dsh` 评审技能指针）。
- Non-Goals:
  - 不修改 `vendor/dsh/`；不新增第 33 道门禁；不加自然语言注释正则；不批量清除可经 `ledger.json` 解析的 `(BUG-NNN)`；不扩 `FORBIDDEN_SUPPRESSION` 到零复发的 `checks/`/`tools/`/`probes/`。

## Decisions

1. **AST 堆叠 JSDoc 规则放入 `checks/gates/static-shapes.ts` 而非 `verify-export-jsdoc.ts`**：`verify-export-jsdoc.ts` 专注 `packages/*/src/` 公共导出完整性；`static-shapes.ts` 已有抑制评论与全仓代码形状检查职责，扩展到此不打破模块边界且 `GATE_LIST` 保持 32。
2. **遍历源码根时显式排除 `packages/bizsim-pack/lib` 路径前缀而非目录名 `"lib"`**：因为 `packages/bizsim-pack/src/lib/` 是核心源码目录，按 basename 跳过会形成静默盲区。
3. **封闭注释令牌扫描使用 `ts.getLeadingCommentRanges` + `ts.getTrailingCommentRanges`**：避免手写 `ts.createScanner` 跳过模板字符串时失步；仅在真实 AST 注释节点里匹配 `\breviewer\d+\b`、`\brun\s+\d{9,}\b` 与封闭例外清单外的 `*.mjs`（豁免永久入口 `cli.mjs`、`bin/bsim.mjs` 与 `checks/test/lanes.ts` 的历史发现别名说明）。
4. **`brief-core.ts` 采用零扩散收窄方案**：保持全局 `ProjectionBrief` 兼容，仅把 `adoptionGuardsOpen` 入参类型改实为 `DecisionBrief | Readonly<Record<string, unknown>> | null | undefined`（内部先 `isRecord` 安全收窄后保留全部 `R-030` fail-closed 检查），爆破半径锁死为 1 个文件。
5. **保持 `tscFileArgs` 的 `strictNullChecks` 行原样不变**：`checks/mutants/run.ts` 的 `M33` 断言该行唯一出现，本变更不触碰该函数。
6. **显式调用 `checkStaticShapes(root, { files })` 的既有单测只跑传入文件列表的 `findSuppressionErrors`**：默认无 `files` 的仓库门禁路径同时执行 `findStackedJsdocErrors(root)` 与 `findStaleCommentTokenErrors(root)`，确保既有临时夹具单测兼容，而新导出函数可独立用正反夹具直测。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `findStackedJsdocErrors` | 默认扫 6 根（排除构建产物 `packages/bizsim-pack/lib`），空目录不误绿 | 语法错误文件仍由 TS parser 容错解析不抛出 raw fs 异常 | 无 `import` 的文件顶 `firstNonImport` 双块带空行合法模块头豁免 | 中段/无空行双块 JSDoc、多块叠罗汉均判红；函数重载各自独立节点不误报 | 纯静态无状态，每次调用结果一致 | 修复归位后立刻转绿 |
| `findStaleCommentTokenErrors` | 默认扫 5 非测试根，仅查真实 AST 注释区间 | 字符串/正则字面量内出现令牌不误报 | `cli.mjs`、`bin/bsim.mjs` 及 `checks/test/lanes.ts` 历史发现别名按闭集豁免；`(BUG-NNN)` 永久放行 | 新增 `reviewer\d+`、`run \d{9,}` 或死 `.mjs` 引用立即判红 | 纯静态无状态 | 改写为现在时反事实不变量后立刻转绿 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `findStackedJsdocErrors` / `findStaleCommentTokenErrors` | 使用 `fs.readdirSync(..., { withFileTypes: true })` 且跳过非目录 symlink，不跨出仓根 | 若显式文件不存在则跳过，与既有 `findSuppressionErrors` 一致 |

## Alternatives

- **新增第 33 道独立注释门禁**：否决，违反 `GATE_LIST <= 32` 约束与最小控制原则。
- **自然语言正则检查注释质量（如禁 `used to` / `should` / `must`）**：否决，实证极易误伤运行态词（如 `no longer exists`），违反 `R-050` 与 `R-062`。
- **给 `ProjectionBrief` 加全局 brand 类型**：否决，会扩散到 9+ 处上游/客户端文件，而 `adoptionGuardsOpen` 只有 1 个调用点（`brief-core.ts:111`）。
- Promote to openspec/rejected/: `yes (repo: Free-form prose comment linters, wholesale (BUG-NNN) stripping, or unablated prompt-guardrail pruning)`

## Risks / Trade-offs

- `dom-replay.ts:2077` 的 `reviewer5` 位于 HTML `<script>` 模板字符串内，不在 TS AST 注释节点里；本次会一并手动清理，但刻意不让 `findStaleCommentTokenErrors` 扫字符串字面量以免产生误报。
- `openspec/rejected/repo.md` 新增 `R-062` 后须核实文件仍远低于 35 KB 单域预算（当前约 18 KB）。

## Migration Plan

none（零运行态 schema、profile 或主 spec 身份迁移；仅静态检查与文档纠偏）
