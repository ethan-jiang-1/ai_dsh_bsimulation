# Tasks: artifact-channel-strict

## 1. Strict Artifact Grammar & Shared Write Channel

- [ ] 1.1 先写失败测试（`tests/lib/core/document.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs`、`tests/checks/document-only.test.mjs`）：覆盖探针 P1–P4、`registerRows`/`tableRows`/顶层表/`headerValue`/`topHeaderValue` 对 `G4`/`G8`/`G11`–`G13`/`G15`–`G16` 必抛 `GrammarError`、`G17`–`G20` 路径/symlink/receipt/原子与事务回滚规则码、以及 `document-only` 全域扫描规则
- [ ] 1.2 升级 `packages/bizsim-pack/src/lib/document.mjs`、`packages/bizsim-pack/src/lib/md.mjs` 与 `docs/design/85-artifact-grammar.md`：实现全查询 Fail-closed、顶层表 `G11`–`G13`、首节前顶格 `key: value`（`G14`）、跨节头部键拦截（`G16`）、`labeledLines`/`unfencedText`，删除 `md.has()`
- [ ] 1.3 新建共享写入层 `write.mjs` 并联动 `packages/bizsim-pack/src/lib/paths.mjs`、`packages/bizsim-pack/src/lib/present-receipt.mjs`、`packages/bizsim-pack/src/lib/publish.mjs`、`packages/bizsim-pack/src/lib/brief-render.mjs`，兑现 `G17`–`G20` 规则标识；同步更新 `packages/bizsim-pack/src/README.md` 与 `checks/quality/coverage-baseline.json`
- [ ] 1.4 清理 `packages/bizsim-pack/src/lib/` 全域野生结构解析与裸写（`gates/panel.mjs`、`gates/final.mjs`、`gates/pev.mjs`、`decisions.mjs`、`brief-readiness.mjs`、`digest.mjs`、`research.mjs`、`ledger.mjs`、`pack.mjs`、`trace.mjs`），升级 `checks/gates/document-only.mjs` 扫描整个 `packages/bizsim-pack/src/lib/` 达成零白名单，并写入 `docs/decisions.md`

## 2. Sighting

- [ ] 2.1 Real entry: 重跑探针 P1–P4 确认全部拦截；运行 `pnpm test`、`pnpm test:coverage`、`pnpm openspec:check`、`pnpm verify:fast` 与干净树 `pnpm test:mutants` 全部 PASS，并经独立验证子代理对抗复核通过
- [ ] 2.2 Falsifier: 在 `packages/bizsim-pack/src/lib/decisions.mjs` 临时注入 `.split('|')`，运行 `pnpm verify:fast` 观察 `document-only` 门禁必红报错后恢复

## Delivery Record

- 外部行为: 所有公开产物结构查询对 `G4`/`G8`/`G11`–`G13`/`G15`–`G16` 默认抛 `GrammarError`（`panel` 围栏伪装、跨节头部键、残缺寄存器表全部拦截）；路径越界、symlink 逃逸、跨 workspace receipt、单/多文件写失败均产出 `G17`–`G20`；`document-only` 门禁零白名单覆盖整个 `packages/bizsim-pack/src/lib/`。
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/md.mjs`, `checks/gates/document-only.mjs`, `docs/design/85-artifact-grammar.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: Not collected
- 证据坐标: Not collected
- 先红检查: Not collected
- 未执行的检查: `pack-artifact` 与 `pack-install`（将在 3/3 结卡前执行完整 `pnpm verify`）

## Deviation Register

- none: 严格按源卡 2/3 范围执行，无偏离
