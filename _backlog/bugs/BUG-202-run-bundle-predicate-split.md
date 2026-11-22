---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: none
---

# BUG-202: host and cockpit disagree on what a run bundle is

## 症状

同一个目录，`host/workspace.mjs` 的 `isRunDir` 与 `cockpit/projection.mjs` 的
`isRunDir` 给出不同答案：

- host: 只有 `state.json` 就算 run bundle；
- cockpit: 必须 `state.json` + `RUN_RECORD.md`（且走 containment reader）。

本轮已用最小复现确认：只有 `state.json` 的目录，`host.isRunDir` = true、
`projection.isRunDir` = false。后果：`POST /bizsim/session/enter` 把这种目录当案件挂接，
页面随后以 “not a BizSim run bundle” 失败；一个带无关 `state.json` 的项目目录会被
`resolveRunForSession` 判成 `legacy-cwd-is-run`。

## 根因

两个同名导出的 `isRunDir`，规则不同、owner 不同：`host/workspace.mjs` 自拼
`path.join(dir, 'state.json')` + 裸 `existsSync`；`cockpit/projection.mjs` 用
`caseFiles` 且要求两个文件。没有单一 owner，也没有测试断言两者一致。
boundary：完整 run 在所有入口仍是 run；半套目录不再被 bind；合法案件的 list/read 不变。

## 复现

1. `mkdir -p runs/case-half && echo '{}' > runs/case-half/state.json`；
2. `host.isRunDir` → true，`projection.isRunDir` → false；
3. `POST /bizsim/session/enter`（bound=case-half）→ 挂接成功，随后 projection 失败；
4. 期望：两个入口给出同一答案（半套目录不是 run bundle）。

## 本该红的检查

`tests/lib/host/host-workspace.spec.mjs` 只用完整 fixture；没有“两个谓词同答案”的断言。
`cockpit` 的 `isRunDir` 测试也没覆盖“只有 state.json”的反例。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-199/200/201（读 containment；本卡是谓词一致性）

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.mjs` :: `the host and the cockpit agree on what a run bundle is`
- boundary: 完整 run 在所有入口仍是 run；半套目录不再被 bind；合法案件的 list/read 不变；
  一个 owner 导出谓词（host/cockpit 共用）。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- 谓词 owner: 待定（建议 `packages/bizsim-pack/src/lib/read.mjs` 导出 `isRunDir`）
- 现两处: `packages/bizsim-pack/src/host/workspace.mjs`、`packages/bizsim-pack/src/cockpit/projection.mjs`
- 回归: `tests/lib/host/host-workspace.spec.mjs`
- change: 待编组（solo）
