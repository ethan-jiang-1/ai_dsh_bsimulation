# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 `tests/lib/evidence/trajectory-diagnose.spec.mjs`：新增 "a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean"（三条现场式命令 → `host-home-fishing`；仅附件/工作区读写 → 干净；包内 `ls` 不再 `source-tree-fishing`）——实现前必红。
- [x] 1.2 `tests/lib/host/host-trace-log.spec.mjs`：运行时观察路径的同谓词用例（home 扫描事件 → `bizsim:runtime` smell 行；包内读取 → 无行；包内 `src/` 仍入账）——实现前必红。
- [x] 1.3 `tests/contracts/presets.spec.mjs`：start 技能缺材料分支的结构断言（列缺项 + 问路径 + 不搜索）——实现前必红。

## 2. 实现

- [x] 2.1 `packages/bizsim-pack/src/host/trace-log.mjs`：导出 `isSourceTreeFishing`（掩包路径）与 `isHomeFishingBash`；`detectRuntimeToolSmells` 接 `homeRoot`/`allowedRoots`；观察器贯穿 cwd/run/packRoot/DSH_HOME。
- [x] 2.2 `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`：`detectSessionSmells` 改用共享谓词；session 捕获 `cwd`；两个入口贯穿 allowedRoots。
- [x] 2.3 `presets/lead/preset.patch.yml` 启动路由行加边界声明；`skills/start/SKILL.md` 第 1 步后加材料缺失分支。
- [x] 2.4 deltas：`agent/orchestration` ADDED（边界 + 缺材料先问）；`run/evidence` MODIFIED（smell 类点名）。
- [x] 2.5 `BSIM_SNAPSHOT_REFRESH=1` 刷 lead-short sidecar（diff 过目：仅启动路由一句）；`pnpm surface:record`（lead patchBytes 5534→5645/6200，totals 15748/16500）；`pnpm test:census`。

## 3. 卡与本变更过门

- [x] 3.1 BUG-326 卡：`## 红绿证据` + 反向补丁、`## 修复关联`；`pnpm backlog:prove-red BUG-326-lead-fishes-host-home-for-missing-bp` 红→绿。
- [x] 3.2 本 `tasks.md` Delivery Record 三字段 + 影响面与 git diff 对账；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: 卡内 `## 症状` 已记录 2026-11-30 实测的三条命令与 76 秒时间线；修复后行为面由冻结 sidecar + presets.spec 结构断言承载，检测面由 trajectory-diagnose 的录制回合用例承载。
- [x] 4.2 Falsifier: 反向补丁（谓词回退 + 技能/persona 句删除）→ 1.1/1.2/1.3 全红（`pnpm backlog:prove-red` RED）；恢复 → 绿（GREEN）。

## Delivery Record

- 失败类: 规则漂移（smell 谓词双拷贝 + 宿主 home 扫描盲区 + 包内资产误报）＋ 提示契约缺边界句/技能缺分支
- 选层理由: smell 谓词是纯函数（命令字符串 → 布尔），spec 车道 in-process 即可红绿；行为侧（persona/技能）按 testing.md "preset / skill / scaffold" 行取结构契约 + 冻结 sidecar 逐字面，不需要更高车道
- 台阶: 2（行为 spec：纯谓词 + 录制回合诊断；模型收到边界句由 rung-5 冻结面承载）
- 外部行为: 运行时观察与事后诊断对"宿主 home 树内、已知根之外"的 shell 搜索记 `host-home-fishing` warn；读包内自带资产（`node_modules/dsh-bizsim-pack` 非 `src/`）不再记 `source-tree-fishing`；Lead persona 声明搜索/读取边界与"缺材料先问人"；`start` 技能缺材料时列缺项并请用户提供文件/显式路径
- 影响面: `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/contracts/presets.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-326-lead-fishes-host-home-for-missing-bp.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 实现前三用例各红 1 条（diagnose：`expected three host-home-fishing smells`；host：谓词未定义行为缺失；presets：分支缺句）；实现后三用例绿；`pnpm test:spec` 全绿；`BSIM_SNAPSHOT_REFRESH=1` replay 重写 sidecar；`pnpm surface:record`；`pnpm test:census`；`pnpm verify`（typecheck JSDoc 修正后）与 `pnpm test` 全绿（artifact 重切后）；`pnpm backlog:prove-red BUG-326-…` RED→GREEN
- 证据坐标: `tests/lib/evidence/trajectory-diagnose.spec.mjs :: a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean`；`snapshots/session/lead-short/system-prompt.expected.md` 的启动路由一句 diff；BUG-326 卡 `## 红绿证据`
- 先红检查: 实现前 `not ok 1 - a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean`、`not ok 1 - detectRuntimeToolSmells flags host-home searches and spares the pack's own shipped files`、`not ok 1 - the start skill asks for missing BP material instead of scanning the filesystem`
- 未执行的检查: 修复后未再实跑一次 live 缺材料会话（模型是否照新句行事属 live 行为，不在确定性证据面内——同 BUG-327 的处理）；read 工具对越界绝对路径不入账（无法机械区分人类显式路径，boundary 明确保留）

## Deviation Register

- none: 范围与卡一致；`isHomeFishingBash` 只覆盖 shell 搜索原语（find/grep/rg/fd/ag），read 工具的绝对路径读取按 boundary 保留给行为层与人类显式路径豁免
