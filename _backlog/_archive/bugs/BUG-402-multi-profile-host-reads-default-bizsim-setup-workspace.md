---
status: 已修
opened: 2026-12-03
severity: P2
fix: home-profile-doctor-and-start-alignment
review: agent
reviewed: 2026-12-03
reviewer: subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46
review_note: PASS by subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46 on 416eb110; backlog:prove-red RED->GREEN PASS
---

# BUG-402: Host running a non-default profile reads bizsim setup workspace instead of its own profile entry in setup.json

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

在单个隔离 `DSH_HOME` 中 `setup.json` 分别注册了 `bizsim`（`ws-bizsim`）与 `custom-bizsim`（`ws-custom`）；未设 `BSIM_WORKSPACE` 启动真实 `dsh --profile custom-bizsim --port 0 --no-open` 后：
- `GET /bizsim/workspace` 返回 `{"workspace":".../ws-bizsim","source":"setup","exists":true}`（串读了 `bizsim` profile）。
- 宿主 `storages/workspace.json` 注册的默认工作区也是 `ws-bizsim`，`ws-custom` 完全未出现。

预期行为出处：`openspec/specs/platform/deployment/spec.md:59-66`（Multi-profile registries stay isolated）；`openspec/specs/platform/host-boundary/spec.md:59-71`。

## 根因

- **trigger**：同一 `DSH_HOME` 的 `setup.json` 登记多个 profile（如 `bizsim` 与 `custom-bizsim`），未设 `BSIM_WORKSPACE` 启动 `dsh --profile custom-bizsim`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/routes.mjs::workspaceRoute` 与 `packages/bizsim-pack/src/host/default-workspace.mjs::configuredStartupWorkspace` 均调用 `readSetup(home)` 未传入当前运行 profile，而 `readSetup` 在多记录下默认回退到 `DEFAULT_PROFILE ('bizsim')`，未读取 DSH 宿主在 `ctx.get('profileContext')` 提供的真实 `profileContext.name`。
- **symptom**：`custom-bizsim` 宿主在 `GET /bizsim/workspace` 与默认工作区 bootstrap 中串读并注册了 `bizsim` profile 的工作区。
- **boundary**：当无 `profileContext`（如纯单测 context）且未指定 `profile` 时，单条 `bizsim` 记录仍保持向后兼容解析；若 `profileContext.name` 存在但 `setup.json` 中无该 profile 条目，不得串读其他 profile。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/04-multiprofile-and-bsim-home-splitbrain.mjs
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/04-multiprofile-and-splitbrain.json`。

## 本该红的检查

- 缺少同 home 多 profile 活宿主启动的工作区隔离测试。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器契约）

## 修好判据

- 永久回归: tests/lib/host/host-default-workspace.spec.mjs :: multi-profile host reads its own profileContext setup workspace without cross-reading bizsim

## 红绿证据

- 先红: `node --test --test-name-pattern="multi-profile host reads its own profileContext setup workspace without cross-reading bizsim" tests/lib/host/host-default-workspace.spec.mjs` -> FAIL (`ws-bizsim !== ws-custom`)
- 后绿: 同一命令 -> pass (1/1); `tests/lib/host/host-default-workspace.spec.mjs` 8/8 pass
- 变异: `pnpm backlog:prove-red BUG-402-multi-profile-host-reads-default-bizsim-setup-workspace`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/default-workspace.mjs
+++ b/packages/bizsim-pack/src/host/default-workspace.mjs
@@ -180,7 +180,7 @@ export function resolveConfiguredStartupWorkspace(ctx, options = {}) {
     candidates.push({ raw: env.BSIM_WORKSPACE.trim(), source: 'env' });
   }
   try {
-    const record = readSetup(home, profile ?? undefined);
+    const record = readSetup(home);
     if (typeof record?.workspace?.path === 'string' && record.workspace.path.trim() !== '') {
       candidates.push({ raw: record.workspace.path.trim(), source: 'setup' });
     }
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`packages/bizsim-pack/src/host/default-workspace.mjs`、`packages/bizsim-pack/src/cockpit/routes.mjs`
- 回归测试：`tests/lib/host/host-default-workspace.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`resolveHostHomeAndProfile` 直接读取 DSH 宿主 `ctx.get('profileContext')?.name`，使 `bootstrapDefaultWorkspace` 与 `GET /bizsim/workspace` 均按当前 profile 隔离读取 `setup.json`。
