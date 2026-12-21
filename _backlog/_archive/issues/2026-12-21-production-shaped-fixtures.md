---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:reviewer-producer-fixtures
review_note: 独立 review subagent:reviewer-producer-fixtures APPROVED (no blocking findings; provenance wording and 4 nits fixed); acceptance evidence itemized in 落地关联
---

# Issue: Fixture 用真实生产形状：session event 过 JSON 序列化，二进制样本留 golden 与反例

## 问题与期望结果

Round 1 最强的假绿来自 BUG-844：很多已有测试把 v4 `tool/call.data.arguments` 写成普通对象，所以 PEV anti-tamper 永远「看得见」；真实 DSH v4 发的是 JSON 字符串，Lead 篡改检测静默失明。BUG-852 的 YAML 双单引号与嵌套 `config.disabled`、BUG-855 的第二次 `request/header` 也说明：**fixture 如果不经过真实生产者序列化，就是在测想象中的协议。**

期望：session event 的共享 fixture 从真实 v4 JSONL（或同一 `JSON.stringify` 序列化）生成，`arguments` 永远是字符串，写盘读回后再喂 gate；ingest/archive/session-log 的二进制/结构化样本至少保留一份真实 golden 与一份反例；无法证明与生产者同形的 fixture 明确记为「假绿风险」。

这是 [Round 1 复盘](../../_archive/research/2026-12-20-round1-retro-early-prevention/README.md) §5.3 的候选，是 §6 最短行动单之外的「下一批」第一项。

## 当前情况

- BUG-844 的 Round 1 回归已散落使用 `arguments: JSON.stringify(...)`（如 `tests/lib/run/round1-protocol-evidence.spec.ts`、`tests/lib/run/round1-untrusted-input-containment.e2e.ts`），但 `tests/helpers/` 没有共享的 session-event builder 统一保证这一形状；新测试仍可随手写普通对象。
- `tests/fixtures/session/lead-l1.v4.jsonl` 是 synthetic session-log fixture，只服务 keyless trace reader（`tests/README.md`），没有证明它与 DSH v4 生产者同形。
- `tests/fixtures/ingest/` 只有 BP 文件（pptx/docx/pdf），没有 ingest/archive/session-log 的 golden/反例样本；`tests/fixtures/grammar/runtime/invalid` 是 grammar 的 invalid 样本。
- `tests/helpers/adversarial.ts` 有 shared adversarial world 与 `CORRUPT_JSON` 语料，但没有「producer-shaped session event」这层。

## 未决问题

1. 共享 builder 放 `tests/helpers/` 的哪个模块（新文件或并入现有 bundle helper）？优先复用现有 JSONL 读取/写盘 helper，不新建一套 session 模型。
2. 「真实 golden」的范围：先覆盖 session-log 的 zstd / JSONL 事件（含 `arguments` 字符串、重复 request/header），还是先做 YAML 双单引号 / 嵌套字段？建议先做 session event（844/855 的直接证据），其余按资产表逐一登记。
3. 现有 synthetic fixture 是否保留？保留但标注「reader-only, not producer-shaped」，不删。

## 下一步

1. 建一个共享的 session-event fixture builder：入参是语义对象，出参是 JSONL 行（`arguments` 为 JSON 字符串），测试统一走「写盘 → 读回 → 喂 gate」。
2. 用 builder 改写一条已证明的同形回归（844 的 v4 arguments 用例），保留现有行为断言。
3. 补一份真实 golden + 反例（至少 1 组：可读事件 / 坏 zstd 或坏 arguments 类型），并在 `tests/README.md` 的 fixture 表里点名。
4. 在 `tests/lib/README.md` 或 `docs/engineering/testing.md` 的测试地图登记「无法证明同形的 fixture = 假绿风险」。

## 方案与取舍

已查 `openspec:rejected/repo.md`：R-052 要求 proof 走公开 seam、不跳过测试；R-053 反对放松 baseline / 缓存 smoke；R-049 反对按文件切 change；R-057 反对在 chaos 测试里硬编码 gate/命令列表。本卡只加测试资产与 fixture builder，不改运行时代码、不新增 gate 文件、不放松 baseline。
优先把「生产者同形」收敛到一个共享 builder 与一条 golden，而不是补十个手工对象用例（研究 §5.3：改一个共享 fixture builder 的收益大于补十个用例）。不引入新的巨型 registry。

## 验收标准

- AC1: 新增/复用共享 session-event fixture builder，其生成的 `tool/call` 事件的 `data.arguments` 为 JSON 字符串；经写盘 → 读回 → 喂 gate 的路径至少有一条回归断言（844 的 anti-tamper 用例）。
- AC2: `tests/fixtures/` 至少点名一份 session-log golden 与一份反例（坏 zstd 或错误 arguments 形状），并在 `tests/README.md` 的 fixture 表说明来源/用途。
- AC3: 测试地图（`tests/lib/README.md` 或 `docs/engineering/testing.md`）写明「无法证明与生产者同形的 fixture = 假绿风险」及共享 builder 的入口。
- AC4: `pnpm verify`、`pnpm test:checks` 与所改 lane（`pnpm test:spec`）通过；无 vendor 改动、无运行时行为改动。

## Change map

- change_count: 1
- changes: 2026-12-21-production-shaped-fixtures
- why_this_many: 一个共享 fixture builder 与它的 golden/反例样本是同一测试资产契约，不拆。
- not_split_because: builder 与样本互为证据；拆开会让「同形」再次只剩口号。
- landing_order: 1/1

## 落地关联

- change: `2026-12-21-production-shaped-fixtures` (archived 2026-12-21)
- AC1: `tests/helpers/session-events.ts` 的 `toolCallEvent` 让 `data.arguments` 恒为 JSON 字符串；`tests/lib/run/round1-protocol-evidence.spec.ts` 的 BUG-844 PEV 回归改走 builder → 写盘 → 读回 → gate（测试标题不变）。
- AC2: `tests/fixtures/session/tool-call.golden.v4.jsonl`（authored snapshot 逐字 session+tool/call 行）、`tests/fixtures/session/tool-call.arguments-object.v4.jsonl` 反例、`tests/fixtures/session/README.md`；`tests/README.md` fixture 表点名来源/用途。
- AC3: `docs/engineering/testing.md` 新增 "Fixture provenance: producer-shaped or fake green" 段并指向 builder；`tests/helpers/README.md` 列 `session-events.ts`。
- AC4: `pnpm verify` 32 gates PASS；`pnpm test:checks` 104 files / 862 tests；`pnpm test:spec` 156 files / 1585 tests；无 vendor 改动、无运行时行为改动。
