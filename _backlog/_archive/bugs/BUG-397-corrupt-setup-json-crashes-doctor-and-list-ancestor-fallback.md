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

# BUG-397: Corrupt, unreadable, or directory setup.json crashes bsim doctor --json (exit 2 empty stdout) and bsim list --json inside a valid workspace

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C3（`runtime/explore/c3-r2-2026-12-02/`）。

## 症状

当 `$DSH_HOME/bizsim/setup.json` 为截断 JSON、`chmod 000`（`EACCES`）或目录（`EISDIR`）时：
1. **`bsim doctor --no-port --json --home <h> --workspace <ws>`**：直接 exit 2 且 **stdout 为空**（`stderr: bsim: invalid setup.json at ...`），未能输出结构化 `--json` 与其余健康项（对比损坏 `package.json` / symlink `.credentials.yaml` / `chmod 000` manifest 均能正常输出结构化 `FAIL` JSON）。
2. **`bsim list --json`（从合法工作区 `cwd = <ws>` 运行）**：exit 2 崩溃而不回退到祖先工作区！`packages/bizsim-pack/scripts/bsim/commands/runs.mjs:38-42` 已显式用 `try/catch` 兜住了 `setupProfiles(home)`，但紧接着第 46 行又在 `try/catch` 外再次调用 `readSetup(home)`（内部再次调用 `setupProfiles(home)`）导致白兜底。

预期行为出处：`openspec/specs/platform/deployment/spec.md` §Doctor reports environment readiness；`packages/bizsim-pack/scripts/bsim/commands/runs.mjs`（祖先工作区回退设计）。

## 根因

- **trigger**：`$DSH_HOME/bizsim/setup.json` 为截断 JSON、不可读（`chmod 000` / `EACCES`）或目录（`EISDIR`）时运行 `bsim doctor --json` 或从合法工作区内运行 `bsim list`。
- **mechanism**：(1) `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 在顶层无捕获地调用 `readSetup(home)` / `resolveSetupProfile(home)` / `setupProfiles(home)`，导致 CLI 直接异常退出 2 且 stdout 为空，未输出结构化 JSON 与其余检查项；(2) `packages/bizsim-pack/scripts/bsim/commands/runs.mjs::resolveWorkspace` 虽用 `try/catch` 包住 `setupProfiles(home)`，但紧接着在 `try` 外调用 `readSetup(home)`，再次触发同一异常而阻断祖先工作区回退。
- **symptom**：`bsim doctor --no-port --json` 退出 2 且 stdout 为空；合法工作区内的 `bsim list --json` 退出 2 而非回退到祖先工作区。
- **boundary**：当 `cwd` 不在任何合法工作区内且 `setup.json` 损坏时，`bsim list` 仍必须退出 2 并报告 `invalid setup.json`（保持 `tests/cli/setup-data.e2e.mjs` 契约）；多 profile 冲突与旧 `casesRoot` 仍必须报错。

## 复现

```sh
node runtime/explore/c3-r2-2026-12-02/repro/unit4-doctor-list-hostile-home.mjs
# 实际：truncated/chmod000/dir setup.json 下 doctor --no-port --json 与 list --json (cwd=ws) 均 exit 2 且 stdout 为空
```

证据：`runtime/explore/c3-r2-2026-12-02/evidence/unit4-doctor-list-results.json`。

## 本该红的检查

- 缺少损坏/不可读 `setup.json` 下 `bsim list` 祖先工作区回退与 `bsim doctor --json` 结构化输出的测试（注意核对 C4 提到的既有 `doctor` 退 2 预期测试是否冲突）。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器进程/日志/状态契约，独立拆分为 C6b）

## 修好判据

- 永久回归: tests/cli/doctor-checks.e2e.mjs :: corrupt unreadable or directory setup.json reports structured doctor JSON FAIL and allows list ancestor fallback

## 红绿证据

- 先红: `node --test --test-name-pattern="corrupt unreadable or directory setup\.json reports structured doctor JSON FAIL and allows list ancestor fallback" tests/cli/doctor-checks.e2e.mjs` -> FAIL (`doctor truncated must exit 1 with structured JSON, got 2`)
- 后绿: 同一命令 -> pass (1/1); doctor-checks/setup/setup-data 全绿
- 变异: `pnpm backlog:prove-red BUG-397-corrupt-setup-json-crashes-doctor-and-list-ancestor-fallback`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -199,16 +199,8 @@ export const doctor = {
   async run({ flags }) {
     validateFlags(flags, doctor.flags);
     const home = resolveHome(flags);
-    let setup = null;
-    let allProfiles = [];
-    let setupError = null;
-    let profile = flags.profile ?? DEFAULT_PROFILE;
-    try {
-      setup = readSetup(home, flags.profile);
-      profile = flags.profile ?? setup?.profile ?? resolveSetupProfile(home, null) ?? DEFAULT_PROFILE;
-      allProfiles = setupProfiles(home);
-    } catch (error) {
-      setupError = error.message;
-    }
+    const setup = readSetup(home, flags.profile);
+    const profile = flags.profile ?? setup?.profile ?? resolveSetupProfile(home, null) ?? DEFAULT_PROFILE;
+    const allProfiles = setupProfiles(home);
     const checks = [];
     const add = (id, ok, detail, level = 'error') => checks.push({ id, ok, detail, level });
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`、`packages/bizsim-pack/scripts/bsim/commands/runs.mjs`
- 回归测试：`tests/cli/doctor-checks.e2e.mjs`、`tests/cli/setup.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：`doctor` 将 `setup.json` 异常结构化为 `setup-record` 错误项而非崩溃；`runs.mjs::resolveWorkspace` 仅在一次 `try/catch` 中读 setup 并在存在合法祖先工作区时平滑回退。
