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

# BUG-403: tools/dev/env.sh overrides DSH_HOME without unsetting BSIM_HOME, bypassing dev-home isolation and causing cross-home host split-brain

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

1. `tools/dev/env.sh` 覆写了 `DSH_HOME=<repo>/runtime/harness-home` 却未 `unset BSIM_HOME`，而 `bsim` CLI 与宿主插件均以 `BSIM_HOME` 优先于 `DSH_HOME`；在含 `BSIM_HOME=<other-home>` 的 bash/zsh 中 `source tools/dev/env.sh` 后，`bsim start --dry-run` 仍解析 `<other-home>`，绕过 dev-home 隔离。
2. 真实宿主同时见到 `DSH_HOME=home-a` 与 `BSIM_HOME=home-b` 时发生跨 home 脑裂：DSH 宿主写 `home-a/storages/workspace.json`，BizSim 插件却从 `home-b/bizsim/setup.json` 读出 `ws-b` 并写进 `home-a/storages/workspace.json`。

预期行为出处：`docs/engineering/dev-environment.md:16-20`、`tools/dev/env.sh:15-21`。

## 根因

- **trigger**：shell 环境中已存在 `BSIM_HOME=<other-home>` 时执行 `source tools/dev/env.sh`，或在真实宿主进程中同时存在 `DSH_HOME=home-a` 与 `BSIM_HOME=home-b`。
- **mechanism**：(1) `tools/dev/env.sh` 仅覆写 `DSH_HOME` 未 `unset BSIM_HOME`，而 CLI 以 `BSIM_HOME > DSH_HOME` 解析 home，导致隔离被绕过；(2) 宿主侧 `default-workspace.mjs::effectiveHome`、`routes.mjs::workspaceRoute` 与 `routes.mjs::workspaceOfRequest` 按 `BSIM_HOME > DSH_HOME` 读取 `setup.json` 与 home 边界，未优先读取 DSH 宿主权威 `ctx.get('profileContext')?.home` / `DSH_HOME`。
- **symptom**：`source tools/dev/env.sh` 后 CLI 仍指向 `BSIM_HOME`；宿主出现跨 home 脑裂（DSH 写 `home-a/storages/workspace.json`，BizSim 插件读 `home-b/bizsim/setup.json`）。
- **boundary**：独立 CLI 在未 source `env.sh` 时仍支持显式 `BSIM_HOME`；`tools/dev/env.sh` 在 `bash`/`zsh`（含 `set -u`）下必须保持干净且不污染调用者 shell flags。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/04-multiprofile-and-bsim-home-splitbrain.mjs
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/04-multiprofile-and-splitbrain.json`。

## 本该红的检查

- `tools/dev/env.sh` 测试未在预置 `BSIM_HOME` 的环境中验证隔离。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器契约）

## 修好判据

- 永久回归: tests/checks/dev/fresh-start.test.mjs :: dev env.sh unsets BSIM_HOME and host home resolution avoids cross-home split-brain

## 红绿证据

- 先红: `node --test --test-name-pattern="dev env\.sh unsets BSIM_HOME and host home resolution avoids cross-home split-brain" tests/checks/dev/fresh-start.test.mjs` -> FAIL (`bash env.sh must override DSH_HOME and unset BSIM_HOME`)
- 后绿: 同一命令 -> pass (1/1); `tests/checks/dev/fresh-start.test.mjs` 12/12 pass
- 变异: `pnpm backlog:prove-red BUG-403-dev-env-sh-leaves-bsim-home-set-bypassing-dev-home-isolation`（反向补丁见下）

```diff
--- a/tools/dev/env.sh
+++ b/tools/dev/env.sh
@@ -17,9 +17,5 @@
 if [ -n "${DSH_HOME:-}" ] && [ "${DSH_HOME:-}" != "$_repo_root/runtime/harness-home" ]; then
   echo "tools/dev/env.sh: overriding DSH_HOME (${DSH_HOME:-} -> runtime/harness-home)" >&2
 fi
-if [ -n "${BSIM_HOME:-}" ]; then
-  echo "tools/dev/env.sh: unsetting BSIM_HOME (${BSIM_HOME:-}) so runtime/harness-home stays isolated" >&2
-fi
-unset BSIM_HOME
 export DSH_HOME="$_repo_root/runtime/harness-home"
 mkdir -p "$DSH_HOME"
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`tools/dev/env.sh`、`packages/bizsim-pack/src/host/default-workspace.mjs`、`packages/bizsim-pack/src/cockpit/routes.mjs`
- 回归测试：`tests/checks/dev/fresh-start.test.mjs`
- 删掉了哪份事实副本或调用者义务：`tools/dev/env.sh` 显式 `unset BSIM_HOME`；宿主 `resolveHostHomeAndProfile` 以 `profileContext.home`/`DSH_HOME` 优先于环境 `BSIM_HOME`，消除跨 home 脑裂。
