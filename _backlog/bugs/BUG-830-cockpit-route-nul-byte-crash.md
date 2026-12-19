---
status: 修就绪
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-cockpit-route-input-boundary
family: cockpit-route-input-boundary
---

# BUG-830: Cockpit 路由未校验 `%00` / NUL 字节，导致未捕获 `ERR_INVALID_ARG_VALUE`

## 症状

HTTP 路由面对畸形路径应返回结构化 400 错误而非抛出未捕获异常。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`/bizsim/projection`、`/bizsim/final` 与 `POST /bizsim/case/accept-pack` 在路径进入 Node `fs`/`path` 前未拒绝 NUL 字节，直接抛 `TypeError [ERR_INVALID_ARG_VALUE]`；`/bizsim/cases` 亦将原始 Node 报错文本直出给客户端。

定位：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-21 [P0] errs={"proj":"THREW:ERR_INVALID_ARG_VALUE","final":"THREW:ERR_INVALID_ARG_VALUE","accept":"THREW:ERR_INVALID_ARG_VALUE"} casesBatch=400:{"error":"The argument 'path' must be a string, Uint8Array, or URL without null bytes. Received '/tmp/foo\\x00bar'","cod`。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every Cockpit route validates unsafe path input before touching the filesystem, returns a coded portable refusal without host paths or partial writes, and one bad workspace degrades only its own batch row.
- 同组: BUG-830-cockpit-route-nul-byte-crash, BUG-836-create-case-side-effect-and-cases-batch-abort
- 不并组: BUG-831 的 takeover 事务；BUG-832..835 的 projection 真值
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: cockpit read routes refuse NUL path inputs with coded responses
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: cockpit read routes refuse NUL path inputs with coded responses
