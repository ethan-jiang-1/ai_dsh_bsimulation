---
status: 已结
opened: 2026-12-28
type: Task
review: user
reviewed: 2026-12-28
reviewer: human:bowhead
review_note: AC1: pack-id.spec.ts + compat.e2e.ts (unpinned accept-pack matches, name persisted, repeat exits 2); AC2: compat.e2e.ts + routes-adversarial.spec.ts (terminal-case refusal CLI + HTTP 400); AC3: compat.e2e.ts + commands-errors.spec.ts (zero-write status, v14-only manual drift); AC4: compat.e2e.ts + failure-rerun.e2e.ts (v14-only migrate-case manuals, <9 rerun skips DECISION.template.json); AC5: brief.e2e.ts + brief-v13-crosscheck.e2e.ts (writeBrief and syncBriefFacts refuse terminal/blocked and non-v1 schema zero-write).
---

# Issue: 修复生命周期写动词安全守卫与历史兼容边界（Wave 2）

> 来源调研：[_backlog/_archive/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md](../research/2026-12-28-output-schema-compat-and-legacy-audit/README.md)

## 问题与期望结果

Wave 1 已恢复 `v2/v3` 摘要、两阶段 `readState` 与历史门禁分流；接下来需修复生命周期写动词与兼容恢复链路中的静默改盘、死循环与缺守卫问题：
1. `compareAgentPack` 对无 `agent_pack` 的 `v7..v9`/无版本老案无条件返回 `'unpinned'`，忽略已落盘的 `pack_accept`，导致 `bsim accept-pack` 可被重复执行并无限循环；`describeAgentPack` 把缺失的 `name`/`version` 拼成 `unknown@unknown`。
2. `acceptPackForRun`（及路由 `POST /bizsim/case/accept-pack`）未拒绝终态案件（`closed` / `superseded`），也未记录 `pack_accept.name`。
3. `bsim status` 无条件持锁并重写 `CURRENT.md`（破坏只读/终态/未接受漂移/超窗案的零改盘原则），且对 `<14` 老案输出无意义的 `describeManualDrift` 噪声。
4. `bsim migrate-case` 对 `<14` 源案仍用当前 `v14` 的 `scaffold/AGENTS.md` 与 `reference/*` 覆盖副本手册；`bsim rerun` 在 `<9` 案轮转模板时可能将 `v9+` `DECISION.template.json` 落入老案目录（同时须保持对 `v4+` 错误提示契约）。
5. `writeBrief` 缺少对终态/阻塞态（`closed` / `blocked` / `superseded` / `accepted_working_view` / `closed_unpublished`）的写拒绝；`syncBriefFacts` 漏拒 `blocked` 状态与非 `decision-brief/1` `raw.schema`。

安全边界保留：
- `bsim import` 对非原样 `RUN_CLI_SCRIPT` 的 `bin/bsim` 保持 `0o644` 无执行位（`tests/lib/run/round1-untrusted-input-containment.e2e.ts` 显式断言该不变量，不可改为统一 `0o755`）。

期望结果：
- 无 `agent_pack` 的历史案在 `accept-pack` 后能识别 `'accepted'` 并记录 `name`，二次执行返回 `already accepted`；终态案拒绝 `accept-pack`（含 HTTP 400 `terminal-case`）。
- `bsim status` 在终态、漂移、未钉住或超窗案上零写入（不碰 `CURRENT.md` 或 `.bsim.lock`），并仅在活跃 `v14` 案上检查手册漂移。
- `bsim migrate-case` 仅在 `v14` 源案刷新手册与 `reference/*`；`bsim rerun` 不把 `v9+` 模板文件注入 `<9` 历史案。
- `writeBrief` 拒绝终态与 `blocked` 案；`syncBriefFacts` 拒绝 `blocked` 案与非 `decision-brief/1` schema。

## 当前情况

Wave 1（commit `8b17571a`、`a9b98446`）已完成并归档；人类负责人 `human: bowhead` 已于 `2026-12-28` 批准推进 Wave 2（`class: protected`）。

## 未决问题

无。

## 下一步

按 `## Change map` 顺序依次创建并归档两个 `class: protected` OpenSpec 变更：`pack-compat-and-lifecycle-write-safety` → `brief-write-terminal-and-schema-guards`。

## 方案与取舍

- 已核查 `openspec/rejected/`：
  - `openspec/rejected/run.md`：`R-019`（单写者）、`R-024`（不绕过 `caseFiles`/`document.ts`）、`R-026`（保留审计 FAIL 记账）、`R-028`（不静默改盘历史案，写动词遵守版本与终态边界）。
  - `openspec/rejected/artifacts.md`：`R-034`（`DECISION.json` 为唯一简报真源）。
- 已核查 `openspec/triggers.md`：`T-011`（pack 兼容语义与身份元组）、`T-028`（`SUPPORTED_SCHEMA_MIN` 上调留待最终退场变更）。
- 取舍：
  - 保留 `bsim import` 对被篡改 `bin/bsim` 去掉执行位（`0o644`）的安全不变量。
  - `bsim status` 仅在支持版本、非终态、pack 为 `'match'` 或 `'accepted'` 时继续派生刷新 `CURRENT.md`（满足 `tests/cli/commands.spec.ts`）。
  - `bsim state.ts` 仅做纯类型扩充（`PackAcceptRecord.name?`），不增减运行时导出。
  - `bsim rerun` 保留 `/v4\+/` 错误提示文本（满足 `tests/lib/run/failure-rerun.e2e.ts`）。

## OpenSpec 落点

- capability: `openspec/specs/run/lifecycle`, `openspec/specs/run/protocol`, `openspec/specs/artifacts/decision-brief`
- 入口: `bsim accept-pack`, `POST /bizsim/case/accept-pack`, `bsim status`, `bsim migrate-case`, `bsim rerun`, `bsim brief --write`, `bsim brief --sync-facts`
- 看到: 老案 `accept-pack` 不再无限循环且拒绝终态，`status` 对终态/漂移/超窗案零写入，`migrate-case` 不篡改 `<14` 副本手册，`writeBrief`/`syncBriefFacts` 拒绝终态/阻塞态与错 schema 写入
- 反例: 若在 `pack-id.ts` 跳过 `acceptedMatches` 检查、在 `lifecycle.ts` 移除 `canRefreshCompass`、或在 `brief-render.ts`/`brief-crosscheck.ts` 移除终态/阻塞态/schema 守卫，对应单测与 E2E 立即转红
- 证据面: `tests/lib/case/pack-id.spec.ts`, `tests/lib/case/compat.e2e.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`
- 明确不做: 不改 `bsim import` 的 `0o644` 安全权限、不建统一 Schema 注册表（Wave 3）、不改 Cockpit 过程页/UI 组件（Wave 4）、不上调 `SUPPORTED_SCHEMA_MIN`（最终 `T-028` 退场变更）

## 验收标准

- AC1: `compareAgentPack(undefined, current, accepted)` 返回 `'accepted'`，`describeAgentPack` 对缺失名称/版本输出 `unpinned` 而非 `unknown@unknown`；`accept-pack` 写入 `pack_accept.name`，二次执行退出 2（`already accepted`）。
- AC2: `acceptPackForRun` 拒绝 `closed`/`superseded` 并抛出 `terminal-case`（`POST /bizsim/case/accept-pack` 返回 HTTP 400）；终态案 `state.json` 字节不变。
- AC3: `bsim status` 对终态、超窗、未钉住或漂移案不持锁、不写 `CURRENT.md`；仅在非终态 `v14` 案输出 `describeManualDrift`。
- AC4: `bsim migrate-case` 仅在源案有效版本为当前 `v14` 时覆盖手册与 `reference/*`；`bsim rerun` 在 `<9` 案轮转时跳过 `v9+` 独有的 `DECISION.template.json`，且保留 `/v4\+/` 提示。
- AC5: `writeBrief` 拒绝 `closed`/`blocked`/`superseded`/`accepted_working_view`/`closed_unpublished` 并在落盘前返回错误；`syncBriefFacts` 拒绝 `blocked` 与非 `decision-brief/1` `raw.schema` 并在落盘前返回错误。

## Change map
- change_count: 2
- changes: pack-compat-and-lifecycle-write-safety, brief-write-terminal-and-schema-guards
- why_this_many: 按 OpenSpec 能力边界拆为两步：先修 pack 兼容与生命周期命令写守卫（`run/lifecycle` + `run/protocol`），再修简报写入口终态/阻塞态与 schema 守卫（`artifacts/decision-brief`）
- not_split_because: 同一变更内相关守卫共享测试夹具与契约边界，避免碎片化
- landing_order: 1. pack-compat-and-lifecycle-write-safety -> 2. brief-write-terminal-and-schema-guards

## 落地关联

- change: `pack-compat-and-lifecycle-write-safety` (archived 2026-12-28)
- change: `brief-write-terminal-and-schema-guards` (archived 2026-12-28)
