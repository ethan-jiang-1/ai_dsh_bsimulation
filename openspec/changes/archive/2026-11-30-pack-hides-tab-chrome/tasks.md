# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 `tests/contracts/dsh-bundle-composition.spec.mjs`：新增 "the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it"（五个 chrome 行断隐藏、业务面断启用、用户 patch 复启 `ui-trajectory`）——实现前必红（`ui-trajectory` 未被禁用）。

## 2. 实现

- [x] 2.1 `packages/bizsim-pack/cordis.patch.yml`：chrome 隐藏块新增 `- id: ui-trajectory` + `disabled: true`；注释补全类枚举。
- [x] 2.2 delta：`specs/platform/deployment/spec.md` ADDED requirement "The pack bundle patch hides host-only tab chrome" + 两场景。
- [x] 2.3 `pnpm surface:record` 从干净 tarball 重录 assembled 快照（实跑证实 bundle 行不在该快照记账范围，无 diff）；`pnpm test:census` 记录新用例。

## 3. 卡与本变更过门

- [x] 3.1 BUG-324 卡：`## 红绿证据` + 反向补丁、`## 修复关联`；`pnpm backlog:prove-red BUG-324-trajectory-tab-in-business-ui` 红→绿。
- [x] 3.2 本 `tasks.md` Delivery Record 三字段 + 影响面与 git diff 对账；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: 卡内 `## 复现` 已记录 2026-11-30 真实会话页三标签实拍与"轨迹"账本内容；修复后组合结果由真实 Loader 的 in-process 断言覆盖（宿主进程重启 + pack 重装后 GUI 生效）。
- [x] 4.2 Falsifier: 反向补丁删掉包层该行 → 永久回归红（`pnpm backlog:prove-red` RED）；恢复 → 绿（GREEN）。

## Delivery Record

- 失败类: 组合配置漂移（包层 chrome 行缺失）＋ 契约丢失（rebaseline 后无条款、断言抄清单）
- 选层理由: 包层行与组合结果是 in-process 可确定性验证的纯配置面（真实 `cordis-plugin-include` 组合 base + web-app + pack patch），spec 车道即可红绿；真实 tarball→profile 安装面的行状态由 `pnpm verify` 的 `pack-install` 门与 `surface:record` 的 profile/shared/standalone smoke 覆盖，无需更高车道
- 台阶: 2（行为 spec：真实 Loader 的组合契约）
- 外部行为: 组合出的 BizSim profile 中 `ui-trajectory` 与其余四个 chrome 行同为 `disabled: true`；`ui-conversation`/`ui-sidebar`/`ui-sidebar-right`/`ui-workspace` 照常启用；用户 profile patch 写 `- id: ui-trajectory` + `disabled: false` 可复启标签；`bsim uninstall --legacy-rows` 不变
- 影响面: `packages/bizsim-pack/cordis.patch.yml`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-324-trajectory-tab-in-business-ui.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 实现前红——`node --import ./checks/test/preload.mjs --test --test-name-pattern "the composed BizSim profile hides every non-business chrome row" tests/contracts/dsh-bundle-composition.spec.mjs` → not ok（`ui-trajectory` 的 `disabled` 期望 true）；实现后同套件 3/3 绿；`pnpm test:census`；`pnpm surface:record`（profile smoke PASS 6 rows identity stable / shared smoke PASS / standalone smoke PASS，`assembled.json` 无 diff——bundle 行不在 preset 上下文成本内）；`pnpm test:spec`、`pnpm verify`、`pnpm test` 全绿；`pnpm backlog:prove-red BUG-324-trajectory-tab-in-business-ui` RED→GREEN
- 证据坐标: `tests/contracts/dsh-bundle-composition.spec.mjs :: the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it`；BUG-324 卡 `## 红绿证据`
- 先红检查: 实现前 `not ok 1 - the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it`（`chrome row "ui-trajectory" must be disabled by bizsim-pack` expected true）
- 未执行的检查: 真实浏览器入口未跑——组合面的行状态由 pack-install 门与 profile smoke 的 6 行断言承载，浏览器层对本契约无额外可见性

## Deviation Register

- none: 范围与卡一致；`assembled.json` 预期刷新经实跑证伪后从影响面移除（bundle 层行不在该快照的记账范围），这是按事实修正记录，不是范围变化
