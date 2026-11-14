# Design: artifact-channel-strict

## Context

`2026-11-14-governance-ratchet` 的四个实测探针（P1–P4）证明：
1. `parseDocument()` 返回原始 AST 而不抛错，但 `tableRows()` / `registerRows()` 直接遍历 `section.tables` 与 `documentTables` 且不检查 `doc.issues`、`section.ambiguous`、`section.tableIssues` 或顶层表 `documentTableIssues`，导致 6 处寄存器读取静默吞掉 `G4`/`G8`/`G11`/`G12`/`G13`；
2. `headerValue()` 使用全篇扫描 `keyOf()`，既吞掉 `G15` 大小写重复键，又越过首个 `##` 标题读取正文键（违背 `G16`）；同时 `VALIDATE.md` 与 `PANEL.md` 存在首节前顶格 `key: value` 写法；
3. `G17`–`G20` 在 `docs/design/85-artifact-grammar.md` 与 `openspec/specs/run-gates/spec.md` 中已有契约，但在运行期代码里出现 0 次；
4. `gates/panel.mjs`、`gates/final.mjs`、`gates/pev.mjs`、`decisions.mjs`、`brief-readiness.mjs`、`digest.mjs`、`research.mjs`、`ledger.mjs`、`pack.mjs`、`trace.mjs` 仍残留手写结构解析，且 `checks/gates/document-only.mjs` 正则损坏、只扫 `gates/`。

## Goals / Non-Goals

- **Goals**：
  - 让所有公开结构查询函数默认 Fail-closed（`G4`/`G8`/`G11`–`G13`/`G15`–`G16` 全抛 `GrammarError`）；
  - 在 `G14` 正式纳入首节前顶格 `key: value`，统一收口 `headerValue` 与 `topHeaderValue`，删除 `md.has()`；
  - 建立共享写入与路径包含层 `write.mjs`，联合 `paths.mjs` / `present-receipt.mjs` / `publish.mjs` / `brief-render.mjs` 真实产出 `G17`–`G20` 规则码；
  - 清零整个 `packages/bizsim-pack/src/lib/` 的野生结构解析，升级 `checks/gates/document-only.mjs` 全域零白名单守门。
- **Non-Goals**：
  - 不引入第三方 Markdown AST 依赖；
  - 不在本 change 扩充 24+ 语料夹具（归 3/3 `gate-grammar-corpus`）。

## Decisions

1. **查询层 100% Fail-closed，`parseDocument` 保留诊断 AST**：
   - `parseDocument` 对顶层无标题表同样执行 `G11`（列宽）、`G12`（分隔行）、`G13`（多表）校验并记录 `documentTableIssues`，且不在 `section.tables` / `documentTables` 混入残缺表；
   - `tableRows`、`registerRows`、`keyLines`、`labeledLines`、`unfencedText`、`findSection`、`tableOf`、`hasSection`、`hasLine`、`sectionBody`、`sectionTable`、`topHeaderValue`、`headerValue` 全部前置校验 `doc.issues`（`G4`）；`tableRows`/`registerRows` 同时校验 `documentTableIssues`、各节 `ambiguous`（`G8`）与 `tableIssues`（`G11`–`G13`）；
   - `G14` 顶层元数据键兼容列表项 `- key: value` / `* key: value` 与首节前顶格 `key: value`（`^[A-Za-z_][A-Za-z0-9_-]*\s*:\s*\S.*$`，围栏外）；`headerValue` 与 `topHeaderValue` 统一走首节前头部作用域：遇重复键抛 `G15`；若头部无该键而某节正文内出现同名键行，抛 `G16`（精准拦截跨节伪造头部字段）。
   - 提供 `labeledLines(doc)` 与 `unfencedText(doc)` 供 `gates/panel.mjs` 读取带空格标签行（如 `- Decision question: ...`），彻底消除 `panel.mjs` 手写正则。

2. **共享路径包含与原子/事务写通道（`G17`–`G20`）**：
   - `RULE` 扩展至 `G1`–`G20`（`CONTAINMENT: 'G17'`, `SYMLINK: 'G18'`, `ATOMIC: 'G19'`, `TRANSACTION: 'G20'`）；
   - `paths.mjs`：新增 `assertContainedPath(rootDir, targetPath)`，先检查从 `rootDir` 到目标路径的各级已存在目录/文件段是否通过符号链接逃逸出 `canonicalPath(rootDir)`（违者抛 `GrammarError('G18', ...)`），再按规范化路径段校验包含性（违者抛 `GrammarError('G17', ...)`）；`assertCaseTarget` 与 `assertCaseRoot` 错误消息统一带出 `G17:`；
   - `write.mjs`：提供 `writeAtomic(rootDir, relOrAbsFile, content, options)`（先调 `assertContainedPath`，临时文件写入 + `rename` 原子替换，失败清理临时文件并抛带 `G19` 的 `GrammarError`）、`writeTransaction(rootDir, plans, deps)`（多文件暂存与原子提交，任一步失败回滚原内容、清理临时文件并抛带 `G20` 的 `GrammarError`）、`appendContained(rootDir, relOrAbsFile, content, options)`（带 `G17`/`G18` 校验的受控追加写）；
   - `present-receipt.mjs` 与 `publish.mjs`：`makePresentReceipt` 越界抛 `G17`/`G18`；`publishRun` 当 `logs/present.jsonl` 存在同 `session_id` 的越界/跨 workspace receipt 行且无合法匹配时，显式报出 `G17` 拒绝（兑现 `openspec/specs/run-gates/spec.md` 第 453–456 行场景）。

3. **`src/lib/` 全域去方言与 `document-only` 零白名单**：
   - 迁移 `gates/panel.mjs`、`gates/final.mjs`、`gates/pev.mjs`、`decisions.mjs`、`brief-readiness.mjs`（草稿期捕获 `GrammarError` 返回 `'draft'`）、`digest.mjs`（用 `scanFences` + `splitRow` 替代 `.split('|')`）、`research.mjs`（用 `parseDocument`/`findSection`/`tableOf`/`splitRow` + `writeAtomic`）、`ledger.mjs`（用 `decisionRows` + `appendContained`/`writeAtomic`）、`pack.mjs`（用 `topHeaderValue`）、`trace.mjs`（用 `tableRows(parseDocument(...))`）；
   - `checks/gates/document-only.mjs` 扫描整个 `packages/bizsim-pack/src/lib/`（仅豁免通道实现文件 `document.mjs`、`md.mjs`、`write.mjs`、`paths.mjs`、`read.mjs`、`state.mjs` 的底层词法原语），修复损坏正则，拦截手写管道切分、标题正则、键值正则、`validation_verdict:` 裸正则与残留 `has(`，实现 `ALLOW = {}` 零白名单。

## Alternatives

- 保留 `headerValue` 全篇扫描供兼容 — 否决：全仓模板与夹具无一将头部键置于 `##` 之后，保留全篇扫描只会继续纵容 `G15`/`G16` 穿透（Probe P3）。
- `document-only` 只修正则仍只扫 `gates/` — 否决：`decisions.mjs`、`brief-readiness.mjs`、`digest.mjs`、`research.mjs` 同属运行期产物通道，不扫全域仍会滋生第二套方言。

## Risks / Trade-offs

- **风险**：草稿态辅助函数（如 `briefStatus`、`pack`、`decisions.pevAttempts`）遇到半写坏文档若未捕获 `GrammarError` 可能意外中断状态查询 → **缓释**：门禁（`gates/*`）直抛 `GrammarError` 由 `check.mjs` 转为门禁失败；只读派生状态摘要（`brief-readiness.mjs`、`pack.mjs`、`decisions.mjs:pevAttempts`、`trace.mjs`）显式捕获 `GrammarError` 降级为 `'draft'` / `'unreadable'`，既不静默采信坏结构，也不炸毁 `bsim status`。
