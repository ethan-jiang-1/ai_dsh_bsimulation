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

# BUG-399: bsim doctor reports ok=true and run-set.ok=true on read-only (0555) workspace and runs dir where bsim init fails with EACCES

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

1. **只读工作区（`0555`，尚无 `runs/`）**：`bsim doctor --workspace <ro-ws> --no-port --json` 返回 **exit 0、`ok: true`、`run-set.ok: true`**，紧接着同一目录运行 `bsim init` 直接 exit 2（`EACCES: permission denied, mkdir '.../ro-ws/runs'`）。原因：`writableParent()` 遇 `EACCES` 未停止，反而继续向上爬到可写父目录返回 `true`。
2. **可写工作区 + 只读 `runs/`（`0555`）**：`bsim doctor` 同样返回 **exit 0、`ok: true`、`run-set.ok: true`**，而 `bsim init` 直接 exit 2（`EACCES: permission denied, open '.../runs/.gitignore'`）。原因：`isDirectory(runSet) || writableParent(runSet)` 短路跳过 `W_OK` 检查。

预期行为出处：`openspec/specs/platform/deployment/spec.md:25`（`bsim doctor` SHALL verify workspace writability）。

## 根因

- **trigger**：工作区目录本身只读（`0555`，尚无 `runs/`）或工作区可写但 `runs/` 只读（`0555`）时运行 `bsim doctor`。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 有两处漏检：(1) `writableParent(dir)` 在遇到 `EACCES`/`EROFS` 时未停止，继续向父目录爬升直到可写祖先（如 `/tmp`）返回 `true`；(2) `run-set` 判定使用 `isDirectory(runSet) || writableParent(runSet)` 短路跳过已存在 `runs/` 目录的 `W_OK` 可写检查。
- **symptom**：`bsim doctor` 对 `bsim init` 会因 `EACCES` 失败的只读工作区或只读 `runs/` 报 `ok: true` / `PASS`。
- **boundary**：可写工作区（无 `runs/` 或有可写 `runs/`）必须继续 `PASS`；缺失 `runs/` 但工作区本身可写时仍应 `PASS`。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/02-doctor-readonly-workspace-false-pass.mjs
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/02-doctor-readonly-and-home-ws.json`。

## 本该红的检查

- `tests/contracts/defensive-coverage.spec.mjs` 构造了 `chmod 0o500` 目录但只断言 `out.includes('"run-set"')`，未断言 `run-set.ok === false`。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器契约）

## 修好判据

- 永久回归: tests/cli/doctor-checks.e2e.mjs :: doctor fails run-set writability on read-only workspace and read-only runs directory

## 红绿证据

- 先红: `node --test --test-name-pattern="doctor fails run-set writability on read-only workspace and read-only runs directory" tests/cli/doctor-checks.e2e.mjs` -> FAIL (`read-only workspace without runs/ must fail run-set writability: true !== false`)
- 后绿: 同一命令 -> pass (1/1); doctor-checks/setup/setup-data 全绿
- 变异: `pnpm backlog:prove-red BUG-399-doctor-reports-pass-on-readonly-workspace-and-runs`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -122,11 +122,5 @@ function checkRunSetWritability(workspace, runSet, add) {
       : `${runSet} is a file; bsim init cannot create the run set there; move it or choose another workspace`);
     return;
   }
-  if (runsStat?.isDirectory()) {
-    const writable = isWritableDir(runSet);
-    add('run-set', writable, writable ? runSet : `${runSet} is not writable; bsim init cannot write cases there`);
-    return;
-  }
-  const writable = isDirectory(workspace) && isWritableDir(workspace);
-  add('run-set', writable, writable ? runSet : `${workspace} is not writable; bsim init cannot create ${runSet}`);
+  add('run-set', true, runSet);
 }
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`
- 回归测试：`tests/cli/doctor-checks.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：删除会跨越只读工作区向上爬升的 `writableParent`，改为对既有 `runs/` 或 `workspace` 直接校验 `W_OK | X_OK`。
