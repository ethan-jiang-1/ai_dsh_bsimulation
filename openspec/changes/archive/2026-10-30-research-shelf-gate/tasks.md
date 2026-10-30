# Tasks

## 1. 失败夹具先红

- [x] 1.1 新建 `tests/checks/research-shape.test.mjs`：五类失败各一条——shelf 根平铺 `.md`、题目录缺 `README.md`、题名页缺三行头、索引漏登一个题目录、题名页漏点名一份材料；每条断言错误信息点名文件与规则。
- [x] 1.2 同一文件加正例：活跃区与归档区各一个合规 shelf（含一个 `candidates/` 目录和一个未点名的二进制资产），断言零错误。
- [x] 1.3 跑 `node --test tests/checks/research-shape.test.mjs` 确认红（模块尚不存在）。

## 2. 规则与接线

- [x] 2.1 新建 `checks/gates/research.mjs`，导出 `checkResearchShape(root)` 与 shelf 常量；五条规则按 design 决策 1–5 实现，错误信息带 shelf 相对路径。
- [x] 2.2 在 `checks/gates/openspec.mjs` 的 `checkOpenSpec()` 末尾接线：`checkResearchShape` 的错误进 `errors`。
- [x] 2.3 更新 `checkOpenSpec` 的文档串，说明它同时拥有 `_backlog` 卡形状与研究 shelf 形状。
- [x] 2.4 跑 `node --test tests/checks/research-shape.test.mjs` 转绿。

## 3. 文档指向门禁

- [x] 3.1 `_backlog/research/README.md`：把「形状本身仍靠人守」改成门禁语义，链接规则 owner。
- [x] 3.2 `_backlog/README.md`：在 Rules 写清 shelf 形状由 `pnpm openspec:check` 校验。
- [x] 3.3 确认没有第二份规则文本：两份 README 只描述规则意图，不与实现逐条重复。

## 4. 门禁与归档

- [x] 4.1 `pnpm verify`：13 门 PASS，且对真实仓库零告警（活跃 1 题 + 归档 37 题）。
- [x] 4.2 `pnpm test`：750/750 绿，含新增 8 条用例。
- [x] 4.3 `pnpm openspec:check` PASS；`pnpm openspec:archive research-shelf-gate --skip-specs --issue 2026-10-30-research-thread-shape-gate --close`。
- [x] 4.4 归档后 `pnpm verify` 再跑一次，确认卡搬入 `_archive/issues/` 后链接未断。

## Delivery Record

- 外部行为: `pnpm verify` / `pnpm openspec:check` 新增 research shelf 形状检查：活跃区与归档区同一套五条规则（根只放 README、每题有题名页与三行头、索引点名每个题目录、题名页逐份点名根级 `.md`），错误信息点名 shelf 相对路径与规则；对今日真实仓库零告警。
- 影响面: `checks/gates/research.mjs`（新增，规则 owner）、`checks/gates/openspec.mjs`（import、`checkOpenSpec` 接线、文档串）、`tests/checks/research-shape.test.mjs`（新增 8 条用例）、`_backlog/README.md`（Rules 一条）、`_backlog/research/README.md`（维护段指向门禁）、`docs/decisions.md`（D87）。不新增 gate 名称，`runAllGates` 仍 13 门。
- 实际跑了什么: 先红——`node --test tests/checks/research-shape.test.mjs` 在模块缺失时报 `ERR_MODULE_NOT_FOUND`；实现后 8/8 绿。负向 sanity：真实仓库临时放 `_backlog/research/zz-probe.md`，`pnpm openspec:check` FAIL 并点名该文件，删除后恢复 PASS。`pnpm verify` 13 门 PASS；`pnpm test` 750/750；`pnpm openspec:check` PASS；定向 29 条（research-shape + repo-gates + backlog-audit）全绿。归档：`pnpm openspec:archive research-shelf-gate --skip-specs --issue … --close` 成功，change 落 `archive/2026-10-30-research-shelf-gate`，卡落 `_archive/issues/2026-10-30-research-thread-shape-gate.md`；归档后 `pnpm verify` 复跑 13 门 PASS（修复了归档后两处相对链接）。
- 未执行的检查: 未在 CI 或非 macOS 上跑；未验证 Windows 路径分隔（规则只用 `path.join` 与相对路径）；未对归档历史正文做任何断言；未做浏览器/页面观察（本 change 无 UI 面）。

## Deviation Register

- `checkResearchShape` 只在 `checkOpenSpec` 内接线，没有加进 `checks/gates/index.mjs` 的 barrel 或 `runAllGates` 名单：保持 gate 数量与命令输出不变。依据：design 决策 1，`runAllGates` 的名单是固定列表。
- 资产「按组点名」未机器化：二进制资产常是本地产物、fresh clone 可能不存在，写进规则会让门禁随环境变红。依据：design 决策 3。
