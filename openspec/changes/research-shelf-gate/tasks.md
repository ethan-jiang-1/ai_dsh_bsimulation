# Tasks

## 1. 失败夹具先红

- [ ] 1.1 新建 `tests/checks/research-shape.test.mjs`：五类失败各一条——shelf 根平铺 `.md`、题目录缺 `README.md`、题名页缺三行头、索引漏登一个题目录、题名页漏点名一份材料；每条断言错误信息点名文件与规则。
- [ ] 1.2 同一文件加正例：活跃区与归档区各一个合规 shelf（含一个 `candidates/` 目录和一个未点名的二进制资产），断言零错误。
- [ ] 1.3 跑 `node --test tests/checks/research-shape.test.mjs` 确认红（模块尚不存在）。

## 2. 规则与接线

- [ ] 2.1 新建 `checks/gates/research.mjs`，导出 `checkResearchShape(root)` 与 shelf 常量；五条规则按 design 决策 1–5 实现，错误信息带 shelf 相对路径。
- [ ] 2.2 在 `checks/gates/openspec.mjs` 的 `checkOpenSpec()` 末尾接线：`checkResearchShape` 的错误进 `errors`。
- [ ] 2.3 更新 `checkOpenSpec` 的文档串，说明它同时拥有 `_backlog` 卡形状与研究 shelf 形状。
- [ ] 2.4 跑 `node --test tests/checks/research-shape.test.mjs` 转绿。

## 3. 文档指向门禁

- [ ] 3.1 `_backlog/research/README.md`：把「形状本身仍靠人守」改成门禁语义，链接 change/卡。
- [ ] 3.2 `_backlog/README.md`：在 rules 或 research 行写清 shelf 形状由 `pnpm openspec:check` 校验。
- [ ] 3.3 确认没有第二份规则文本：两份 README 只描述规则意图，不与实现逐条重复。

## 4. 门禁与归档

- [ ] 4.1 `pnpm verify`：13 门 PASS，且对真实仓库零告警（活跃 1 题 + 归档 37 题）。
- [ ] 4.2 `pnpm test`：全绿，含新增用例。
- [ ] 4.3 `pnpm openspec:check` PASS；`pnpm openspec:archive research-shelf-gate --skip-specs --issue 2026-10-30-research-thread-shape-gate --close`。
- [ ] 4.4 归档后 `pnpm verify` 再跑一次，确认卡搬入 `_archive/issues/` 后链接未断。

## Delivery Record

- 外部行为: 尚未执行（change 刚开，规则与夹具未写）
- 影响面: 尚未执行（计划：`checks/gates/research.mjs`、`checks/gates/openspec.mjs` 接线、`tests/checks/research-shape.test.mjs`、两份 README）
- 实际跑了什么: 尚未执行
- 未执行的检查: `pnpm verify`、`pnpm test`、`pnpm openspec:check` 待实现后补

## Deviation Register

- none: 待实现后回填
