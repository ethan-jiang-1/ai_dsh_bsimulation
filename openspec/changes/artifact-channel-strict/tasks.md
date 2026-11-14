# Tasks: artifact-channel-strict

## 1. Strict Artifact Grammar & Shared Write Channel

- [x] 1.1 先写失败测试（`tests/lib/core/document.spec.mjs`、`tests/lib/core/paths.spec.mjs`、`tests/lib/gates/artifact-gates.spec.mjs`、`tests/lib/gates/publish.spec.mjs`、`tests/lib/gates/brief.e2e.mjs`、`tests/checks/document-only.test.mjs`）：覆盖探针 P1–P4、`registerRows`/`tableRows`/顶层表/`headerValue`/`topHeaderValue` 对 `G4`/`G8`/`G11`–`G13`/`G15`–`G16` 必抛 `GrammarError`、`G17`–`G20` 路径/symlink/receipt/原子与事务回滚规则码、以及 `document-only` 全域扫描规则
- [x] 1.2 升级 `packages/bizsim-pack/src/lib/document.mjs`、`packages/bizsim-pack/src/lib/md.mjs` 与 `docs/design/85-artifact-grammar.md`：实现全查询 Fail-closed、顶层表 `G11`–`G13`、首节前顶格 `key: value`（`G14`）、跨节头部键拦截（`G16`）、`labeledLines`/`unfencedText`，删除 `md.has()` 与 `keyOf()`
- [x] 1.3 新建共享写入层 `packages/bizsim-pack/src/lib/write.mjs` 并联动 `packages/bizsim-pack/src/lib/paths.mjs`、`packages/bizsim-pack/src/lib/present-receipt.mjs`、`packages/bizsim-pack/src/lib/publish.mjs`、`packages/bizsim-pack/src/lib/brief-render.mjs`、`packages/bizsim-pack/src/lib/state.mjs`、`packages/bizsim-pack/src/lib/trace.mjs`、`packages/bizsim-pack/scripts/bsim/commands/calc.mjs`，兑现 `G17`–`G20` 规则标识（含悬挂 symlink 与未折叠路径段校验、原子回滚及回滚失败上报）；同步更新 `packages/bizsim-pack/src/README.md` 与 `checks/mutants/run.mjs`（M10 对准 `write.mjs`）
- [x] 1.4 清理 `packages/bizsim-pack/src/lib/` 全域野生结构解析与裸写（`gates/panel.mjs`、`gates/final.mjs`、`gates/pev.mjs`、`decisions.mjs`、`brief-readiness.mjs`、`brief-render.mjs`、`digest.mjs`、`research.mjs`、`ledger.mjs`、`navigation.mjs`、`pack.mjs`、`state.mjs`、`trace.mjs` 及 `FINAL.template.md` 重复标题清理），升级 `checks/gates/document-only.mjs` 扫描整个 `packages/bizsim-pack/src/lib/` 达成零白名单，并写入 `docs/decisions.md`（D139）

## 2. Sighting

- [x] 2.1 Real entry: 重跑探针 P1–P4（含 `c003ac6:gates/final.mjs` 原文件验证）确认全部拦截；运行 `pnpm test:coverage`（164 文件全绿，`document.mjs`/`md.mjs`/`paths.mjs`/`write.mjs` 均 100% 行覆盖）、`pnpm openspec:check`、`pnpm verify:fast` 与干净树 `pnpm test:mutants` 全部 PASS
- [x] 2.2 Falsifier: 在 `packages/bizsim-pack/src/lib/decisions.mjs` 临时注入 `.split('|')`，运行 `node checks/verify/verify.mjs --skip-pack` 观察 `document-only` 门禁以 exit 1 报 `table-row scan` 后恢复

## Delivery Record

- 外部行为: 所有公开产物结构查询（含 `sectionBody` 围栏过滤、`hasSection`/`hasLine`/`keyLines`/`labeledLines`、`headerOf` 头体双写拦截、单行无分隔符表 `G12`、跨父节同名子标题 `G8`）对 `G4`/`G8`/`G11`–`G13`/`G15`–`G16` 默认抛 `GrammarError`；路径越界、悬挂/内嵌 symlink 逃逸、混合新旧 receipt、原子与多文件事务回滚失败均产出 `G17`–`G20`；`document-only` 门禁零白名单覆盖整个 `packages/bizsim-pack/src/lib/`（含裸写拦截与 P4 正则检测）。
- 影响面: `checks/gates/document-only.mjs`, `checks/mutants/run.mjs`, `docs/decisions.md`, `docs/design/85-artifact-grammar.md`, `packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md`, `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/digest.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/md.mjs`, `packages/bizsim-pack/src/lib/navigation.mjs`, `packages/bizsim-pack/src/lib/pack.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/present-receipt.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/state.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/write.mjs`, `tests/checks/document-only.test.mjs`, `tests/helpers/brief.mjs`, `tests/lib/core/document.spec.mjs`, `tests/lib/core/pack.e2e.mjs`, `tests/lib/core/paths.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/gates/publish.spec.mjs`, `tests/lib/gates/sources.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/core/document.spec.mjs tests/lib/core/paths.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/publish.spec.mjs tests/lib/gates/brief.e2e.mjs tests/checks/document-only.test.mjs` (100/100 PASS), Probes P1–P4 script (`PROBES P1-P4: ALL FAIL-CLOSED PASS`), falsifier injection on `decisions.mjs` (`FALSIFIER_EXIT=1`, `FAIL document-only`), `pnpm test:coverage` (164 files PASS, 89 host files coverage PASS), `pnpm openspec:check` (PASS), `pnpm verify:fast` (16 gates PASS), `pnpm test:mutants` (10/10 killed)
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs` (`the artifact grammar fails runGate with its rule id on malformed artifacts`), `tests/lib/gates/publish.spec.mjs` (`G17/G18: publish rejects a cross-workspace receipt or escaping symlink receipt naming its rule id`), `tests/lib/gates/brief.e2e.mjs` (`a commit failure restores the previous documents and leaves no temp`), `tests/lib/core/document.spec.mjs`, `tests/lib/core/paths.spec.mjs`, `tests/checks/document-only.test.mjs`
- 先红检查: 实现前运行上述 6 个测试文件观察到 `document-only.test.mjs`、`document.spec.mjs`、`paths.spec.mjs`、`artifact-gates.spec.mjs`（2 项）、`brief.e2e.mjs`（1 项）、`publish.spec.mjs`（2 项）精准红灯失败；实现后 100/100 转绿（同时新 `G11` 顶层表校验自动捕获 `sources.spec.mjs:89` 原有 8 列夹具缺陷并修正）。
- 未执行的检查: `pack-artifact` 与 `pack-install`（将在 3/3 结卡前执行完整 `pnpm verify`）

## Deviation Register

- none: 严格按源卡 2/3 范围执行，无偏离
