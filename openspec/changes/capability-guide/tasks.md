# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 新建 `tests/contracts/capability-guide.spec.mjs`：六块结构、新建程序可判定（4 信号/命名/Purpose/同 change 行）、catalog 与 `openspec/specs/` 1:1、entry chain ≤2 跳可达、布线文件零旧引用——实现前 5/5 红。
- [x] 1.2 `tests/checks/gates/repo-gates.test.mjs`：catalog fixtures 全量改写到新锚点（2 列 legacy、5 列嵌套、坏行 fail-closed、active delta 补行、缺行消息 `/CAPABILITIES\.md capability map missing/`）。

## 2. 实现

- [x] 2.1 新建 `openspec/CAPABILITIES.md`（六块；17 行 catalog 与演进 9 步自 issues-to-ops 迁入；新建程序成文）。
- [x] 2.2 布线：根 `AGENTS.md` entry chain、`openspec/AGENTS.md`（What lives here + Pointers）、`openspec/methods/README.md` Reference 行、issues-to-ops Step 2 薄指针、`config.yaml` ×3、`schema.yaml`、`new-change.mjs`。
- [x] 2.3 `checks/gates/process.mjs`：`parseCapabilityCatalog` 改读 `openspec/CAPABILITIES.md` 的 `## Capability Catalog`；错误消息换文件名；`checkProcess` 新增 missing-file 分支。
- [x] 2.4 决策登记：D152 行 + D150 home 改指 `CAPABILITIES.md` + decision-homes 两行；`docs/glossary.md` governance 指针补 `openspec/CAPABILITIES.md`（capability 裁决：上游术语，不入词表）。
- [x] 2.5 `tests/contracts/README.md` 计数 42→43 + 新用例行；`pnpm test:census`。

## 3. 门与记录

- [x] 3.1 `pnpm openspec:check` 绿；`pnpm verify:fast` 绿；spec 车道 + checks 车道绿；`pnpm verify` + `pnpm test` 绿。
- [x] 3.2 本 `tasks.md` Delivery Record 三字段 + 影响面与 git diff 对账。

## 4. Sighting

- [x] 4.1 Real entry: 根 `AGENTS.md` entry chain 一跳直达 `openspec/CAPABILITIES.md`（测试断言）；`ls openspec/` 可见（顶层文件）；`process` 门在真实树实跑 PASS（1:1 保持）。
- [x] 4.2 Falsifier: 删 `openspec/CAPABILITIES.md` → capability-guide 5 用例红 + `process` 门红（missing file）；catalog 删一行 → `process` 门红（`CAPABILITIES.md capability map missing`）；恢复 → 全绿。

## Delivery Record

- 外部行为: 无产品行为变化——纯治理文档与闸门锚点。fresh agent 从根 entry chain 一跳到达 capability 选择与新建程序；17 行 catalog 唯一家在 `openspec/CAPABILITIES.md`；`pnpm verify` 的 `process` 门在新锚点保持 1:1 fail-closed；旧位置变薄指针，无死链
- 影响面: `_backlog/issues/2026-11-30-capability-guide.md`, `openspec/CAPABILITIES.md`, `AGENTS.md`, `openspec/AGENTS.md`, `openspec/methods/README.md`, `openspec/methods/issues-to-openspec.md`, `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, `tools/openspec/new-change.mjs`, `checks/gates/process.mjs`, `tests/checks/gates/repo-gates.test.mjs`, `tests/contracts/capability-guide.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/README.md`, `checks/test/suite-census.json`, `docs/glossary.md`, `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `docs/reference/spec-trace.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 治理文档漂移（catalog 两份/死链/新工程入口不可达）＋ 闸门锚点断（`process` 门读错文件 → 1:1 失效或永远绿）
- 选层理由: 全部影响面是仓库内文档与闸门，in-process 可确定性验证；spec 车道覆盖结构/可达性/无旧引用，checks 车道覆盖闸门 fail-closed 语义；真实 `dsh` 运行时与浏览器对本变更无可见性
- 台阶: 1（结构/一致性检查——无行为面）
- 实际跑了什么: 实现前红——`node --import ./checks/test/preload.mjs --test tests/contracts/capability-guide.spec.mjs` → `not ok` ×5（文件不存在）；实现后 5/5 绿；repo-gates 48/48 绿（fixtures 改写后，含新增 missing-guide 断言）；真实树 `checkProcess` 实跑 PASS；`pnpm test:census`（224 suites）；`tests/contracts/doc-structure.spec.mjs` words map 补 `forty-three` 后该用例绿；spec 车道 915 用例全绿（103 文件）；`pnpm openspec:check`、`pnpm verify:fast` 绿；独立审查（subagent:a0bf41df）APPROVE，3 nits 修于归档前（D152 行序、missing-guide fixture、D152 home 链接归档时改指 archive 路径）；`pnpm verify` + `pnpm test` 收口前再跑
- 证据坐标: `tests/contracts/capability-guide.spec.mjs`（5 用例）；`tests/checks/gates/repo-gates.test.mjs :: process gate checks the capability table in both directions` 等改写后 fixtures；`checks/gates/process.mjs :: parseCapabilityCatalog` 新锚点
- 先红检查: 实现前 `not ok 1..5`（`openspec/CAPABILITIES.md` ENOENT——六块/程序/1:1/可达/无旧引用全红）
- 未执行的检查: 真实浏览器/DSH 运行时入口未跑——本变更不触达它们（无产品行为面）；`openspec` CLI 的上游行为未验——`CAPABILITIES.md` 不是 CLI 输入

## Deviation Register

- none: 范围与卡一致；glossary 未决小项按 design Decisions 裁决落地（上游术语不入词表，governance 指针更新）
