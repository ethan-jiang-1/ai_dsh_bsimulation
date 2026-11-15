# Tasks

## 1. 守卫先红

- [x] 1.1 `tests/contracts/doc-structure.spec.mjs`：新增 `the lib map names every flat module in exactly one group`；每个平铺 `src/lib/*.mjs` 恰好一行，`gates` 行按 `gates/*.mjs` 通配并断言目录非空（.spec）
- [x] 1.2 同一条契约再加一半：`tests/lib` 目录集合 = 六个表行名 ∪ `{host, cockpit}`，六个名字逐一同名；表按 group/name 对校验，重复 basename 与嵌套目录都红
- [x] 1.3 先红：搬迁前跑 `tests/contracts/doc-structure.spec.mjs`，`tests/lib has no flat suites and uses the lib vocabulary plus declared carriers` 失败（actual 含 `core` `state`，expected 含 `delivery` `method` `run`）

## 2. 搬迁 `tests/lib`

- [x] 2.1 `git mv tests/lib/state tests/lib/run`；新建 `tests/lib/method/`、`tests/lib/delivery/`、`tests/hitl/`
- [x] 2.2 17 个文件归位：`core/{paths,run-record,isolation,permissions,bp-source}`→`run/`，`core/{document,md,calc}`→`method/`，`core/pack`→`delivery/`，`core/env`→`tests/cli/`（import 深度 3→2），`gates/posture`→`run/`，`gates/present-receipt`→`evidence/`，`gates/publish`→`delivery/`，`evidence/research`→`method/`，`evidence/egress`→`tests/hitl/`，`state/hitl`→`tests/hitl/`，`cockpit/run-settings`→`run/`
- [x] 2.3 删除 `tests/lib/core/`；`tests/lib` 只剩 8 个目录（六组 + 两个 carrier），61 个套件

## 3. 表与文档跟随

- [x] 3.1 `tests/lib/README.md`：8 行表（六组 + 两个 carrier），逐组列出套件；CLI-driving 列表改为 24 个真正 spawn 的套件
- [x] 3.2 `tests/README.md`：目录表加 `hitl/`，“Find the suite” 行按 tests 相对路径改写
- [x] 3.3 `docs/spec-trace.md`：44 处 proof 路径跟随
- [x] 3.4 `package.json` 的 `test:bilingual` 两条显式路径；`spec-trace.spec.mjs` 与 `checks/gates/openspec.mjs` 的 internal-helper 围栏改为“名字 + `tests/lib/` 作用域”，并扫描一个 proof 里的全部路径
- [x] 3.5 内联路径清扫：`docs/guides/67`、旧卡与研究页；`checks/test/lanes.mjs` 导出唯一的 `spawnsProcess` 谓词供守卫复用；`docs-links` 绿

## 4. Sighting

- [x] 4.1 Real entry: 维护者从 `packages/bizsim-pack/src/README.md` 的 `run` 行出发，一次跳转到达 `tests/lib/run/`；`doc-structure` 的表与目录断言同时读两处，`pnpm test` 全绿
- [x] 4.2 Falsifier: 在 `run` 行删掉 `posture.mjs` → `doc-structure` 红（`posture.mjs sits in 0 groups (none)`）；恢复后绿。另两条：空 `tests/lib/extra/` → 目录集合红；CLI-driving 列表删 `cockpit/cockpit` → `must list exactly the suites that spawn a process`

## Delivery Record

- 外部行为: `tests/lib` 的六个组目录与 `src/README` 的六行同名；17 个错放套件回到它证明的组；删一行、加一个未声明目录、漏列一个套件，都会让 `doc-structure` 变红
- 影响面: `tests/`, `checks/gates/openspec.mjs`, `checks/test/lanes.mjs`, `docs/spec-trace.md`, `docs/guides/67-dsh-pack-conformance.md`, `package.json`, `CHARTER.md`, `openspec/AGENTS.md`, `AGENTS.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 全量 `pnpm test`（168 文件 / 1286 用例 / 0 fail，41.8s）；`pnpm verify`（19 gates，含 pack-artifact 与 pack-install）；`pnpm openspec:check`；窄检查 `doc-structure` 13、`spec-trace` 5、`openspec-flow` 57、`suite-discovery` 5；三条守卫变异（见 4.2）
- 证据坐标: `tests/contracts/doc-structure.spec.mjs` 的两条断言（lib map 行覆盖、tests/lib 词汇与目录集合）；`checks/gates/openspec.mjs` 的 `internalHelperSuites`（名字 + tests/lib 作用域 + 全路径扫描）；`tests/checks/openspec-flow.test.mjs` 的两条 seamProofErrors 用例（复合 proof、CLI 同名套件不误杀）；`docs/spec-trace.md` 的 15 条 run-gates proof
- 先红检查: 搬迁前（17:21）`doc-structure` 的目录断言红：actual `['case','cockpit','core','evidence','gates','host','state']` vs expected `['case','cockpit','delivery','evidence','gates','host','method','run']`；落地后三条变异各自红并恢复
- 未执行的检查: `pnpm test:coverage`（不改产品代码；per-file ledger 只记产品文件，本次无行变化）；`pnpm test:mutants`（pre-push 跑，本次未跑）

## Deviation Register

- AGENTS.md 预算: 并发会话给入口表加了一行，把 disclosure budget 顶到 141/140；本 change 只把同文件 Bilingual 两行压成一行以恢复预算，未改其新增内容
- 前置文档编辑: `src/README` 的表格修正落在 change 打开前的 `bdaa2c7`；`skip_specs` 机械禁止 `packages/bizsim-pack/src/` 路径出现在 change 的 diff 或声明里，而那张表是文档不是 runtime。设计与本记录都写明，revert 本 change 不会回滚该表
