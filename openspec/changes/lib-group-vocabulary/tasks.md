# Tasks

## 1. 守卫先红

- [ ] 1.1 `tests/contracts/doc-structure.spec.mjs` 的 src map 断言从“提到过”改为“每个平铺 `src/lib/*.mjs` 恰好出现在 6 行之一”；`gates` 行按 `gates/*.mjs` 通配并断言目录非空（.spec）
- [ ] 1.2 同一条契约再加一半：`tests/lib` 目录集合 = 六个表行名 ∪ `{host, cockpit}`，六个名字逐一同名
- [ ] 1.3 先红：在搬迁前跑 `tests/contracts/doc-structure.spec.mjs`，记录它因 `state`/`core` 与目录集合不符而失败

## 2. 搬迁 `tests/lib`

- [ ] 2.1 `git mv tests/lib/state tests/lib/run`；新建 `tests/lib/method/`、`tests/lib/delivery/`、`tests/hitl/`
- [ ] 2.2 17 个文件归位：`core/{paths,run-record,isolation,permissions,bp-source}`→`run/`，`core/{document,md,calc}`→`method/`，`core/pack`→`delivery/`，`core/env`→`tests/cli/`（改 import 深度），`gates/{posture}`→`run/`，`gates/{present-receipt}`→`evidence/`，`gates/{publish}`→`delivery/`，`evidence/{research}`→`method/`，`evidence/{egress}`→`tests/hitl/`，`state/{hitl}`→`tests/hitl/`，`cockpit/{run-settings}`→`run/`
- [ ] 2.3 删除空的 `tests/lib/core/`；确认没有套件停留在旧目录

## 3. 表与文档跟随

- [ ] 3.1 `tests/lib/README.md`：8 行表（六组 + 两个 carrier），逐组列出套件；CLI-driving 列表跟随
- [ ] 3.2 `tests/README.md`：目录表、“Find the suite” 行、lane 表里的路径
- [ ] 3.3 `docs/spec-trace.md`：每个 `tests/lib/...` proof 路径指向新位置
- [ ] 3.4 `package.json` 的 `test:bilingual` 七条显式路径；`tests/contracts/spec-trace.spec.mjs` 的 internal-unit 围栏改为新的内部目录
- [ ] 3.5 全仓 `tests/lib/{state,core,evidence,...}` 内联路径清扫（`docs-links` 会逐条报红）

## 4. Sighting

- [ ] 4.1 Real entry: 维护者从 `src/README` 的 `run` 行出发，一次跳转到达 `tests/lib/run/`；记录 `doc-structure` 与 `pnpm test` 的输出
- [ ] 4.2 Falsifier: 在 `src/README` 的 `run` 行删掉 `posture.mjs`；`doc-structure` 必须变红；恢复

## Delivery Record

- 外部行为: 待填
- 影响面: `tests/lib/`, `tests/hitl/`, `tests/cli/`, `tests/contracts/doc-structure.spec.mjs`, `tests/README.md`, `docs/spec-trace.md`, `package.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 待填
- 证据坐标: 待填
- 先红检查: 待填
- 未执行的检查: 待填

## Deviation Register

- none: 暂无
