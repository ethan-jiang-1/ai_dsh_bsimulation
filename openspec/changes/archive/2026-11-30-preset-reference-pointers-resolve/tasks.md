# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 `tests/contracts/presets.spec.mjs`：新增 "every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback"（扫五 persona + Lead skills + scaffold manuals 的 `reference/...` token：模板存在性 + Lead persona 的同行声明/回退标记）——实现前必红（Lead persona 裸指针）。

## 2. 实现

- [x] 2.1 `packages/bizsim-pack/presets/lead/preset.patch.yml`：persona 末句改为显式 run 相对声明 + H0 回退。
- [x] 2.2 delta：`specs/agent/orchestration/spec.md` ADDED requirement "Prompt-named reference files resolve for the phase that reads them" + 两场景。
- [x] 2.3 同步刷新：`BSIM_SNAPSHOT_REFRESH=1` 重写 `snapshots/session/lead-short/system-prompt.expected.md`（diff 人工过目：仅该句）；`pnpm surface:record` 重录 `assembled.json`（lead patchBytes 5420→5534/6200，totals 15637/16500）；`pnpm test:census`。

## 3. 卡与本变更过门

- [x] 3.1 BUG-327 卡：`## 红绿证据` + 反向补丁、`## 修复关联`；`pnpm backlog:prove-red BUG-327-communication-reference-before-case` 红→绿。
- [x] 3.2 本 `tasks.md` Delivery Record 三字段 + 影响面与 git diff 对账；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: 卡内 `## 症状`/`## 复现` 已记录 2026-11-30 真实 H0 的三次空搜索与"我自己造一张卡"自述；修复后 persona 文本由冻结 sidecar 逐字钉住（`recorded-turn-replay` 证明模型收到的就是这句）。
- [x] 4.2 Falsifier: 反向补丁把该句改回裸 `reference/COMMUNICATION.md` → 契约用例红（`pnpm backlog:prove-red` RED）；恢复 → 绿（GREEN）。

## Delivery Record

- 失败类: 提示契约漂移（prompt 点名的 reference 文件在读者阶段不可解析 → 模型现编检查点格式）＋ 冻结快照随 persona 演进（sidecar/上下文字节记账）
- 选层理由: preset 行的最低证据就是结构契约（testing.md "preset / skill / scaffold" 行）——spec 车道断言指针存在性与 Lead 前案回退标记即可红绿；"模型真的收到这句话"由既有 rung-5 冻结面（recorded-turn-replay 逐字断言 sidecar）承载，无需新造更高车道
- 台阶: 2（行为 spec：preset 结构契约；rung-5 replay 同步刷新为旁证）
- 外部行为: persona 末句显式声明"建案后读当前 run 的 reference/COMMUNICATION.md；H0 未建案时用 `start` 技能第 4 步的 H0 卡骨架"；注入提示随 sidecar 逐字变化；建案后 run 内 `reference/` 语义不变
- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `tests/contracts/presets.spec.mjs`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-327-communication-reference-before-case.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 实现前红——`node --import ./checks/test/preload.mjs --test --test-name-pattern "every reference" tests/contracts/presets.spec.mjs` → not ok（"presets/lead/preset.patch.yml must declare reference/COMMUNICATION.md as the run's file for after the case exists"）；实现后同用例绿；`pnpm test:spec`（surface 快照红 → `pnpm surface:record` 后全绿）；`BSIM_SNAPSHOT_REFRESH=1` 重写 lead-short sidecar；`pnpm test:census`；`pnpm test` 全车道；`pnpm backlog:prove-red BUG-327-…` RED→GREEN
- 证据坐标: `tests/contracts/presets.spec.mjs :: every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback`；`snapshots/session/lead-short/system-prompt.expected.md` 的一句话 diff；BUG-327 卡 `## 红绿证据`
- 先红检查: 实现前 `not ok 1 - every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback`（Lead persona 裸指针缺 run 相对声明）
- 未执行的检查: 修复后未再实跑一次 live H0 会话——模型是否照新句行事属 live 行为，不在确定性证据范围（冻结 sidecar 保证模型收到的文本，行为由真实使用回归）；`snapshots/session/lead-short` 其余 sidecar（tool-schemas/skill-catalog）无 diff，未重复记录

## Deviation Register

- none: 范围与卡一致；`scaffold/question-patterns.md` 的搬迁指针经核查在 run 上下文可解，被新用例锁住即绿，未改其文本
