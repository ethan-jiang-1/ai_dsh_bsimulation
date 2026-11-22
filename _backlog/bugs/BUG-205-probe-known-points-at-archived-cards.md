---
status: 修就绪
opened: 2026-11-22
severity: P2
fix: none
---

# BUG-205: the e2e probe keeps KNOWN rows for archived bugs

## 症状

`probes/e2e/journey.mjs` 用 `known(result, label, ok, bug)` 标“已知缺陷”。本轮 J1–J19 全跑后：

- J17 的 `known(..., 'BUG-198')` 仍然触发：它要求 `GET /bizsim/projection` 对 escaping brief
  返回 **400 + G18**，但实际返回 **200**，body 是 `not_ready` 投影（`brief:null` + `errors[]`）。
  cockpit spec “An unreadable brief is named as unreadable” 明确要求 200 + `brief:null` +
  `errors[]`，所以探针的断言与契约相反，`--strict` 会因此失败。
- 其余 `known(..., 'BUG-192/193/194/197')` 在各自的修复后已经通过，但 `KNOWN` 行仍指着
  **已归档**的卡；一旦回归，报告会写成“known”而不是失败，等于把已修缺陷的检查降级为静默。

这是证据系统的缺陷（探针断言 + 指针对照），不是产品行为缺陷。

## 根因

`probes/e2e/journey.mjs` 的 `known()` 把被检查项分成 `check` 与 `known` 两桶；
`KNOWN` 行是手写的 `bug` 字符串，没有“卡必须还活着”的校验。J17 的期望写于 BUG-198
修复前的旧路由行为（400），W2 定稿为 200 + errors 后没有同步探针。探针没有 gate
（`probes/` 不是 `checks/`），所以这条漂移不会被 `pnpm verify` 抓到。
boundary：修复后 J17 仍必须断言“不跟随外部 brief 且错误可见”；其它已修卡的 KNOWN 行为
应转为真实检查（回归即 FAIL），不是删除检查。

## 复现

1. dev GUI + CDP 起好后，`node probes/e2e/journey.mjs --only J17 ...`；
2. 输出 `KNOWN BUG-198: symlinked brief is refused`，报告 `J17.ok=true`；
3. `--strict` 运行 → 退出码 1。

## 本该红的检查

`KNOWN` 的卡指针没有校验；探针不在任何 gate 的扫描面里。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-199..204、206（产品缺陷）；本卡是证据系统

## 修好判据

- 永久回归: `tests/checks/probes/journey-known.test.mjs` :: `every KNOWN row names a live bug and the fixed probe checks are real checks`
  （`tests/checks/**/*.test.mjs` 规则扫描 `probes/e2e/journey.mjs`：`known(..., 'BUG-xxx')` 的卡必须在
  `_backlog/bugs/` 活着；J17 的期望改为 200 + `brief:null` + `errors[]` 含 G18 语义，且不再走 `known`）
- boundary: 探针的 J1–J19 语义不变；`--strict` 在无真实 known 时应通过；其它 `checks` 套件不受影响。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- owner: `probes/e2e/journey.mjs`（`known()` 与 J17）
- guard: `checks/` 新规则 + `tests/checks/` 套件（或 `checks/gates/` 的既有规则扩展）
- 回归: `tests/checks/probes/journey-known.test.mjs`
