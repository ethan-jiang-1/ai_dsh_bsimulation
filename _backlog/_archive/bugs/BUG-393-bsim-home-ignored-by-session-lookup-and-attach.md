---
status: 已修
opened: 2026-12-03
severity: P2
fix: session-log-resilience-and-bsim-home
review: agent
reviewed: 2026-12-02
reviewer: subagent:b99fcc3d-271d-4447-a8b7-42375fdb621b
review_note: independent review PASS; backlog:prove-red BUG-393 RED then GREEN
---

# BUG-393: sessionsRoot/describeSessionLookup/checkValidatorEvidence ignore BSIM_HOME causing trace split-brain and letting bsim session attach nonexistent IDs

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C3（`runtime/explore/c3-r2-2026-12-02/`）。

## 症状

在 `BSIM_HOME=<valid-home>` 且 `DSH_HOME=""` 时，`configuredSessionsRoot()` 遵循 `BSIM_HOME || DSH_HOME`，但 `sessionsRoot`、`describeSessionLookup` 与 `gates/pev.mjs::checkValidatorEvidence` 仅读 `DSH_HOME`、完全忽略 `BSIM_HOME`，导致：
1. **单次 `bsim trace --json` 内部脑裂**：`lookup.home: null, summary: null`，同时 `childSessions` 却发现 1 个子会话。
2. **`bsim check --gate trace` 自相矛盾**：报 `DSH_HOME is unset; cannot resolve session <leadId>`，同时却从 `BSIM_HOME` 发现了 `analyst` 子会话。
3. **`bsim trace --orphans --json` 以 exit 2 失败**（`DSH_HOME is required`）。
4. **`bsim session <run> --id <nonexistent>` 绕过全部日志核验**：`DSH_HOME=<home>` 时拒绝（exit 2）；改为 `BSIM_HOME=<home>` + `DSH_HOME=""` 时返回 **exit 0** 并将不存在的 `session-deadbeef-...` 写入 `state.json`！

预期行为出处：`openspec/specs/platform/deployment/spec.md`（规范优先级：`--home` > `BSIM_HOME` > `DSH_HOME` > `~/.dsh`）；`packages/bizsim-pack/src/lib/session-log.mjs`（`configuredSessionsRoot`）。

## 根因

- **trigger**：仅设置 `BSIM_HOME=<valid-home>` 且 `DSH_HOME` 为空或未设置时，调用 `traceFacts`、`findWorkspaceSessions`、`attachSession`、`checkTrace` 或 `checkPev`。
- **mechanism**：`packages/bizsim-pack/src/lib/session-log.mjs::configuredSessionsRoot` 读取 `BSIM_HOME || DSH_HOME`，但同文件的 `sessionsRoot` 与 `describeSessionLookup` 以及 `packages/bizsim-pack/src/lib/gates/pev.mjs::checkValidatorEvidence` 仅读 `process.env.DSH_HOME` 且未 `.trim()`，形成同一模块内的双事实源脑裂。
- **symptom**：单次 `traceFacts` 中 `lookup.home === null` 却发现 `childSessions`；`findWorkspaceSessions` 报 `DSH_HOME is required`；`attachSession` 因 `lookup.home === null` 跳过全部日志核验而将不存在的 session ID 写入 `state.json`；`checkPev` 漏验 validator 子会话。

## 复现

```sh
node --test --test-name-pattern="BSIM_HOME without DSH_HOME is honored consistently across lookup, trace, orphans, attach, and pev gate" tests/lib/evidence/session-log.spec.mjs
# 未修前：BSIM_HOME-only 时 describeSessionLookup 返回 home=null，attachSession 接受不存在的 session ID，findWorkspaceSessions 抛 DSH_HOME is required
```

## 本该红的检查

- 缺少仅设置 `BSIM_HOME`（不设 `DSH_HOME`）场景下的 `trace`/`session`/`pev` 契约测试。

## 修复编组

- 编组: cluster
- 共同契约: 会话存储查找与流式解析层（`session-log.mjs`、`trace.mjs`）必须统一遵循 `BSIM_HOME > DSH_HOME`、正确处理跨帧/无尾换行/目录遮挡，并对不可读或损坏的 sessions root/group 局部降级而不崩溃
- 同组: BUG-392, BUG-396, BUG-356
- 不并组: BUG-345 (contract delta on legacy bucket fallback, held for user approval), BUG-346, BUG-347, BUG-394, BUG-395 (bounded head reads & hot-path throttling, handled in C4b)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log.spec.mjs :: BSIM_HOME without DSH_HOME is honored consistently across lookup, trace, orphans, attach, and pev gate`
- 边界条件: 在 `BSIM_HOME=<tmpHome>` 且 `DSH_HOME=""` 下，断言 `describeSessionLookup` 与 `sessionsRoot` 命中 `BSIM_HOME`、`attachSession` 拒绝不存在的 `session-deadbeef`（绝不写入 `state.json`）、`findWorkspaceSessions` 正常返回该 home 的会话、`checkPev` 识别 `BSIM_HOME` 中的 validator 子会话且对空白 `DSH_HOME="   "` 按未设置处理。

## 红绿证据

- 先红: `node --test --test-name-pattern="BSIM_HOME without DSH_HOME is honored consistently across lookup, trace, orphans, attach, and pev gate" tests/lib/evidence/session-log.spec.mjs` -> FAIL (`Error: DSH_HOME is required to read DSH session logs` at `session-log.mjs::sessionsRoot`)
- 后绿: 同一命令 -> pass (1/1); evidence/publish/PEV 套件 98/98 pass
- 变异: `pnpm backlog:prove-red BUG-393-bsim-home-ignored-by-session-lookup-and-attach`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/session-log.mjs
+++ b/packages/bizsim-pack/src/lib/session-log.mjs
@@ -35,6 +35,6 @@ function isProbeFsError(error) {
 
 export function sessionsRoot() {
-  const home = configuredHome();
-  if (home === '') throw new Error('DSH_HOME is required to read DSH session logs');
+  const home = process.env.DSH_HOME;
+  if (typeof home !== 'string' || home.trim() === '') throw new Error('DSH_HOME is required to read DSH session logs');
   return path.resolve(home, 'sessions');
 }
```

## 修复关联

- 修复 change：`session-log-resilience-and-bsim-home`
- 落地系统路径：`packages/bizsim-pack/src/lib/session-log.mjs`、`packages/bizsim-pack/src/lib/gates/pev.mjs`
- 回归测试：`tests/lib/evidence/session-log.spec.mjs`
- 删掉了哪份事实副本或调用者义务：以 `configuredHome()`（`BSIM_HOME || DSH_HOME` 去空白）统一 `sessionsRoot`/`describeSessionLookup`/`configuredSessionsRoot` 与 `gates/pev.mjs::checkValidatorEvidence`，消除仅设 `BSIM_HOME` 时的脑裂与 `attachSession` 核验绕过。
