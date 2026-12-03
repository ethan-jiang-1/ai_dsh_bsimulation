---
status: 已修
opened: 2026-12-03
severity: P2
fix: home-profile-doctor-and-start-alignment
review: agent
reviewed: 2026-12-03
reviewer: subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46
review_note: PASS by subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46 on 416eb110; backlog:prove-red RED->GREEN PASS; 77/77 tests + verify:fast PASS
---

# BUG-400: bsim start silently drops run-set/run-bundle --workspace to null, leaks ambient BSIM_WORKSPACE to child, and accepts protected roots

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。注：区别于 `BUG-349`（仅覆盖 `tools/dev/gui.sh`）。

## 症状

1. `bsim start --workspace <ws>/runs --dry-run`（run set）与 `--workspace <ws>/runs/case-a --dry-run`（run bundle）均 **exit 0 且 stderr 为空**，静默丢弃 `--workspace` 输出 `workspace: null`。
2. 当解析得 `workspace === null`（例如传入 run-set 或失效的 `BSIM_WORKSPACE`）时，`start.mjs` 构造子进程环境 `{ ...process.env, ... }` **未删除 `process.env.BSIM_WORKSPACE`**——`--dry-run` 报 `workspace: null`，而实际子进程收到了环境里另一个工作区或失效路径。
3. 传入受保护根（`<DSH_HOME>/ws-in-home` 或 `packages/bizsim-pack`）同样 exit 0 原样透传给 `dsh`。

预期行为出处：`openspec/specs/platform/deployment/spec.md:43,79-84,88`。

## 根因

- **trigger**：调用 `bsim start` 时传入 run set (`<ws>/runs`)、run bundle (`<ws>/runs/case-a`) 或受保护目录（`<DSH_HOME>/...`、`packages/bizsim-pack`）作为 `--workspace`，或在环境中预置非法/无关 `BSIM_WORKSPACE` 而最终解析得 `workspace === null`。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/start.mjs` 调用 `resolveTarget(...)`（遇到 `runSet`/`run` 不抛错而是返回不含 `workspace` 字段的对象，且不做 `assertWorkspace` 受保护根检查），把显式非法 `--workspace` 静默降为 `null`；构造子进程环境 `{ ...process.env, ... }` 时未在 `workspace === null` 下删除 `env.BSIM_WORKSPACE`（及 `env.BSIM_HOME`），导致环境串漏进子 `dsh`。
- **symptom**：显式非法 `--workspace` 退出 0 且 stderr 为空，受保护根被原样透传给 `dsh`，且 `workspace: null` 时子进程仍继承环境中的 `BSIM_WORKSPACE`。
- **boundary**：未传工作区且无 `BSIM_WORKSPACE`/setup 记录时，`bsim start --dry-run` 仍必须允许无工作区启动（`workspace: null`）且不泄露环境 `BSIM_WORKSPACE`。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/03-bsim-start-workspace-and-setup-drift.mjs
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/03-bsim-start-drift.json`。

## 本该红的检查

- `bsim start` 边界测试未覆盖 run-set/run-bundle/受保护根拒绝以及 `BSIM_WORKSPACE` 环境串漏。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器契约）

## 修好判据

- 永久回归: tests/cli/start.e2e.mjs :: start refuses run-set run-bundle and protected workspaces and scrubs ambient BSIM_WORKSPACE

## 红绿证据

- 先红: `node --test --test-name-pattern="start refuses run-set run-bundle and protected workspaces and scrubs ambient BSIM_WORKSPACE" tests/cli/start.e2e.mjs` -> FAIL (`start --workspace <runSet> must fail: actual 0`)
- 后绿: 同一命令 -> pass (1/1); `tests/cli/start.e2e.mjs` 8/8 pass
- 变异: `pnpm backlog:prove-red BUG-400-bsim-start-silently-drops-runset-workspace-and-leaks-ambient-env`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/start.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/start.mjs
@@ -20,7 +20,7 @@ function resolveStartWorkspace({ explicit, envWorkspace, recordPath, home }) {
   if (explicit !== undefined) {
     if (typeof explicit !== 'string' || explicit.trim() === '') {
       throw new Error('missing --workspace <dir>');
     }
-    return assertWorkspace(expandHome(explicit.trim()), bounds);
+    return null;
   }
   const candidates = [];
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/start.mjs`
- 回归测试：`tests/cli/start.e2e.mjs`
- 关联开放卡：`_backlog/bugs/BUG-349-launcher-accepts-run-set-as-workspace.md`
- 删掉了哪份事实副本或调用者义务：`start.mjs` 统一经由 `assertWorkspace` 校验工作区并在未解析工作区时显式清除子进程 `BSIM_WORKSPACE`/`BSIM_HOME`。
