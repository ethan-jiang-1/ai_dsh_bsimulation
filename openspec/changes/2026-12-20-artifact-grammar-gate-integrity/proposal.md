# Proposal: 2026-12-20-artifact-grammar-gate-integrity

## Why

Round 1 的 C6 候选簇证明：BizSim 写入的 Markdown 账本与简报必须能被自己的 parser 读回，但有 7 个缺陷让 writer、parser 与 gate 各自失约：`cell()` 留下孤儿 `\r`、未转义 `<!--` 与跨列反引号；`writeBrief` 写出后直接 `checkBrief` 失败（7 列被反引号吞成 1 列、两条 gap 的 `CAC:` 前缀被当成重复 header key）；孤立反引号让 `<!--` 漏报且放行注释内标题，`headerOf` 越过 section 边界，G8 结果依赖同名标题顺序；`runGate` 在读取损坏 `RUN_RECORD.md`/`pev/a` 时会抛异常或将宿主路径/errno 当错误返回；brief gate 只看自声明 `brief_digest`，不重算渲染正文，`structure` 在 reviewed 阶段跳过 `CURRENT.md` 的 Gate 行；`asText` / 表查找会被 `{toString:null}` 与 `Object.prototype` key 撞崩；重复/缺 `metric_id` 的 scenario 条目还能通过门禁并进入 Studio。共同规则是：**BizSim 产出的每一份 artifact 与每一个读取/审查它的 gate 必须共享同一套 fail-closed grammar；writer 负责可往返的转义，gate 负责重新推导并安全查表。**

## 可观察断言

- 入口: `appendDecision`/`appendFeedback`→`decisionRows`/`pendingBlockRequest`；`writeBrief`→`checkBrief`；`parseDocument`/`sectionBody`/`headerValue`；`runGate`；`brief`/`final`/`structure`/`panel`/`scenario` gates；`computeWhatIfMetric`/`buildWhatIfStudioModel`。
- 看到: 危险字符被写为可读回的安全文本；G21/G16/G8 在两种顺序下同样拒绝；损坏目录/文件不给逃逸异常、绝对路径或 errno；伪造 brief 正文与 reviewed Gate 行均失败；prototype/null-toString 输入得到结构化失败；重复/缺失 metric id 被 gate 和 Studio 拒绝。
- 反例: 还原 `cell` 的旧转义、旧 `inlineCodeEnd`/`headerValue`、旧 `runGate` 版本读取、brief/final 的 self-declared digest 比较、Gate 行 expected `null`、无 `Object.hasOwn` 的查表、scenario entries 的 Map 覆盖，对应命名回归先红。

## What Changes

- **Writer/parser round-trip**：`ledger.cell` / `brief-render.cell` 统一折叠 CR/LF、转义 `|`/反斜杠/反引号/HTML comment delimiters；`renderGaps` 转义开头形似 `<key>:` 的 gap 文本；parser 的 `inlineCodeEnd`/`commentClose`/`stripComments` 识别转义 backtick，未闭合反引号不遮蔽注释；document header 到第一个 section 截止，G16 在 section body 找到请求 key 时拒绝，G8 给同名歧义 sibling 都标 `flatAmbiguous`。
- **Gate truth and totality**：`runGate` 包住 version 读取并返回结构化失败，`runSchemaVersion` 遇到损坏 `RUN_RECORD.md` 不再抛；`caseFiles.list/dirents` 把 raw `ENOTDIR` 归一为 artifact-relative 文本；`evaluateGate` 仍用既有失败通道。brief/final gate 用 `renderBriefText(brief,digest)` 重算 region body 并比对 `region.body`；`structure` 在 reviewed 按 `review_route`/`candidate_disposition` 推导期望 Gate 文本；`asText` 对坏 `toString` 安全回退；所有 formula/domain/label 查表改 `Object.hasOwn`；panel 增加缺失 `- Run:` 与重复 lens 拒绝；scenario `checkDerivedV6` 拒绝无/重复 `metric_id`，Studio 过滤重复 id 的条目。
- **Regression repair**：保留 BUG-821 的 canonical target，同时 `appendContained` 以调用的 lexical leaf path 打开文件，维持 O_NOFOLLOW 对 in-case symlink leaf 的拒绝（新增测试暴露后修复）。
- 明确不做：不新增状态字段/schema，不改变合法 artifact 的既有 gate 约束，不包含 A/B/C 的 parser/cockpit/projection 契约。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/value.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `tests/lib/gates/round1-artifact-grammar-gates.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/lib/README.md`, `tests/lib/run/round1-untrusted-input-containment.spec.ts`
- Compatibility: 合法数据、合法文档与 gate 判定保持。旧 writer 生成的非规范 brief region（例如未转义单反引号的 change 单元、裸 `CAC:` gap）digest 仍对但正文已经不可能仅凭 digest 证明是自身渲染；这类旧 body 需要执行一次 `bsim brief --write` 重新渲染，属明确迁移动作，不改变 DECISION.json 或状态。
- Acceptance: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7 条命名回归，以及既有 gates/grammar/brief/calc 套件。

## Decomposition

- source_issue: `BUG-837-ledger-cell-escape-roundtrip-break`
- change_count: 1
- this_change: none
- carried_issues: `BUG-838-write-brief-output-fails-check-brief`, `BUG-845-run-gate-uncaught-exception-and-path-leak`, `BUG-846-markdown-lone-backtick-g21-g16-g8-bypass`, `BUG-847-brief-digest-forgery-and-reviewed-gate-skip`, `BUG-848-prototype-lookup-gate-crash-panel-dup`, `BUG-849-scenario-gate-duplicate-metric-studio`
- why_this_many: One C6 contract: authored artifacts and all gates over them share one fail-closed grammar and one re-derived truth; the seven symptoms are the writer, parser, digest gate, and lookup edges of that same grammar.
- not_split_because: splitting by file would duplicate the same `document.ts` grammar and make writer-created artifacts fail the gate that reads them; one regression file exercises the complete round-trip chain.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.ts`
- seam: gate
- bounded question: Does every writer-produced artifact round-trip through the same fail-closed grammar, and does every gate re-derive instead of trusting self-declared/prototype values?
- adjacent contracts: `run/gates`, `artifacts/decision-brief`, `artifacts/scenarios`
- evidence seam: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts`
- not in scope: parser bounding containment (B), cockpit projection truth (C), evidence/export protocol (E)
- triggered policies: `openspec/rejected/run.md`, `openspec/rejected/artifacts.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.ts`
- discovery entry: `openspec/specs/run/gates/spec.md`
- earliest capture layer: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts`
