# Tasks

## 1. 契约测试（red first）

- [x] 1.1 新增 `tests/contracts/executive-language.test.mjs`：断言 5 个 preset 含中文输出规则、`reference/COMMUNICATION.md` 含 5 行模板与三类卡片、Lead 引用该文件
- [x] 1.2 跑该测试确认 red（3 fail），记录失败输出

## 2. 实现

- [x] 2.1 `presets/lead|analyst|critic|panelist|validator/preset.patch.yml` 各加一条输出语言规则
- [x] 2.2 新增 `workspace/templates/run/reference/COMMUNICATION.md`（5 行简报、H0/H1/H2 卡片、异常/收尾、禁用词）
- [x] 2.3 Lead persona 引用 `reference/COMMUNICATION.md`；`workspace/AGENTS.md` detail 索引与 case `README.md` 路径映射跟随
- [x] 2.4 跑 1.1 转绿（3 pass）

## 3. 文档与决策

- [x] 3.1 更新 `docs/design/45-cockpit-copy.md` 的语言边界（模型正文也在范围内）
- [x] 3.2 归档时把 3 条 requirement 写入 `openspec/specs/run-protocol/spec.md`，并在 `docs/design/15-run-protocol-map.md` 各出现一次
- [x] 3.3 `docs/spec-trace.md` 为 3 条 requirement 各加一行 proof
- [x] 3.4 `docs/decisions.md` 加 D79：管理者沟通规范与输出语言边界

## 4. 验证与走查

- [x] 4.1a 单 turn 真实 Lead turn 抽查 5 行模板（2026-10-28，证据 `_backlog/_archive/research/evidence/2026-10-28-executive-ux-live/README.md`）
- [x] 4.1b 完整 H0–H2 的三张卡走查移交 issue 后置人工验收（本 change 不声称已执行）
- [x] 4.2 跑 `pnpm test`（674 pass）、`pnpm verify`（13 gates PASS）、`pnpm openspec:check`（PASS）
- [x] 4.3 更新 Delivery Record（只写实际跑过的）

## Delivery Record

- 外部行为: 5 个 preset 与 case 的 `reference/COMMUNICATION.md` 携带中文输出规则、5 行阶段简报与 H0/H1/H2 决策卡模板；旧案件保留原 reference，不迁移
- 影响面: 5 个 preset 的 persona 文本、case reference 新增一个文件、`workspace/AGENTS.md` 索引与 case `README.md` 路径映射；无状态与 schema 变更
- 实际跑了什么: `node --test tests/contracts/executive-language.test.mjs`（3 pass）；`pnpm test`（674 pass）；`pnpm verify`（13 gates PASS，含 git add 后的 pack-artifact）；`pnpm openspec:check`（PASS）；一次真实 Lead turn（`lead-turn-probe`，5 行中文简报，`systemHasBizSim: true`）
- 未执行的检查: 完整 H0–H2 的三张卡对话对照（移交 issue 后置人工验收；单 turn 只证明 5 行格式，不证明三张卡）

## Deviation Register

- none: 尚无偏差
