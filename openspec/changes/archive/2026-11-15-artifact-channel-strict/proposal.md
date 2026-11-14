# Proposal: artifact-channel-strict

## Why

前序归档变更虽引入 `packages/bizsim-pack/src/lib/document.mjs` 与 `docs/design/85-artifact-grammar.md`，但运行期仍存在三道实质漏口：（1）公开解析查询（`registerRows`、`tableRows`、无标题顶层表、`headerValue`）静默吞掉 `G4`/`G8`/`G11`–`G13`/`G15`–`G16`；（2）`G17`–`G20` 在产品代码命中数为 0，缺少共享包含校验与原子/事务写通道；（3）`packages/bizsim-pack/src/lib/gates/panel.mjs` 等多处模块仍残留穿透围栏的结构正则与手写 `.split('|')`，且 `checks/gates/document-only.mjs` 正则损坏且仅扫 `gates/`。

## 可观察断言

- 入口: `pnpm bsim check --run <case> --gate all`、`pnpm bsim publish --run <case>` 与 `pnpm verify:fast`
- 看到: 围栏包裹的 `panel` 文档、跨节头部键、残缺寄存器表均被门禁显式拒绝并报对应 `G*` 规则码；越界路径、symlink 逃逸、跨 workspace receipt 与写回滚显式报 `G17`–`G20`；`document-only` 门禁对整个 `packages/bizsim-pack/src/lib/` 零白名单放行。
- 反例: 若在 `packages/bizsim-pack/src/lib/` 任一非通道模块写入 `.split('|')` 或标题正则，`pnpm verify:fast` 的 `document-only` 门禁立即标红拦截。

## What Changes

- **公开解析入口全面 Fail-closed + 退役 `md.has()`**：`packages/bizsim-pack/src/lib/document.mjs` 与 `packages/bizsim-pack/src/lib/md.mjs` 的全部结构查询（`registerRows`、`tableRows`、无标题顶层表、`sectionTable`、`sectionBody`、`hasSection`、`hasLine`、`topHeaderValue`、`headerValue`、`keyLines`、`labeledLines`）默认对 `G4`/`G8`/`G11`–`G13`/`G15`–`G16` 抛 `GrammarError`；`G14` 在首节前兼容 `- key: value` 与顶格 `key: value`；删除 0 引用的 `md.has()`。
- **兑现 `G17`–`G20` 规则标识与共享写通道**：新建共享写入模块 `write.mjs`（位于 `packages/bizsim-pack/src/lib/`），联合 `packages/bizsim-pack/src/lib/paths.mjs`、`packages/bizsim-pack/src/lib/present-receipt.mjs`、`packages/bizsim-pack/src/lib/publish.mjs`、`packages/bizsim-pack/src/lib/brief-render.mjs` 真实产出 `G17`（路径/run-set/跨 workspace 越界）、`G18`（symlink 逃逸）、`G19`（单文件原子写回滚）、`G20`（多文件事务写回滚）。
- **`src/lib/` 全域去方言与 `document-only` 门禁升级**：清除 `panel.mjs`、`final.mjs`、`pev.mjs`、`decisions.mjs`、`brief-readiness.mjs`、`digest.mjs`、`research.mjs`、`ledger.mjs`、`pack.mjs`、`trace.mjs` 的手写管道切分与穿透围栏正则，收敛写入入口；重写 `checks/gates/document-only.mjs` 覆盖整个 `packages/bizsim-pack/src/lib/`（零白名单），在 `tests/checks/document-only.test.mjs` 补齐逐规则红绿单测。
- 明确不做：真入口 24+ 非法文档语料矩阵、旧判例删除与 12+ 规范变异基线入 `pre-push` 钩子归入 3/3 `gate-grammar-corpus`。

## Capabilities

### New Capabilities

### Modified Capabilities

- `run-gates`: 收紧 `A gate reads document structure, not fenced text`（覆盖顶格头部键 `G14` 与 `panel` 围栏拒绝 `G9`）与 `The artifact grammar is one contract`（所有公开查询对 `G4`/`G8`/`G11`–`G13`/`G15`–`G16` 必抛 `GrammarError`，路径与写入通道产出 `G17`–`G20`）。

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/md.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/present-receipt.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/lib/digest.mjs`, `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `checks/gates/document-only.mjs`, `docs/design/85-artifact-grammar.md`
- Compatibility: 合法 case 文档与 v7–v10 兼容行为保持不变；围栏伪装、重复标题、残缺表格、跨节伪造头部键与越界路径改为显式带 `G*` 规则码拒绝。
- Acceptance: `pnpm test:checks`、`pnpm test:spec`、`pnpm test`、`pnpm test:coverage`、`pnpm openspec:check`、`pnpm verify:fast`、`pnpm test:mutants` 全部 PASS，且探针 P1–P4 全部按规范拦截。

## Decomposition

- source_issue: `2026-11-14-governance-and-grammar-ratchet`
- change_count: 3
- this_change: 2/3
- why_this_many: 治理棘轮（1/3）、运行期单一产物读写通道（2/3）、真入口语料与变异基线（3/3）分属三个独立 owner 与能力边界，在 1/3 新门禁约束下推进 2/3。
- not_split_because: 解析 Fail-closed、`G17`–`G20` 写通道与 `src/lib/` 全域去方言 + `document-only` 门禁互为前提，合在一个切片才能一次达成零白名单。
- landing_order: `closeout-proof-ratchet` → `artifact-channel-strict` → `gate-grammar-corpus`
- carried_issues: none

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.mjs`
- seam: gate
- bounded question: 运行期单一产物通道能否对所有结构查询默认 Fail-closed（`G1`–`G16`）、对路径与写入兑现 `G17`–`G20`，并在整个 `packages/bizsim-pack/src/lib/` 清零野生结构解析？
- adjacent contracts: `CHARTER.md`（§12 单一产物通道）、`docs/design/85-artifact-grammar.md`、`openspec/specs/run-gates/spec.md`
- evidence seam: `tests/lib/gates/artifact-gates.spec.mjs`、`tests/checks/document-only.test.mjs`
- not in scope: 24+ 语料夹具矩阵与 `pre-push` 变异钩子（3/3 `gate-grammar-corpus`）
- triggered policies: `CHARTER.md`, `docs/design/85-artifact-grammar.md`

## Approval

- none: contract-class change under `CHARTER.md` §12

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.mjs`
- discovery entry: `docs/design/85-artifact-grammar.md`
- earliest capture layer: `pnpm verify:fast` (`document-only` gate) + `runGate` (`GrammarError`)
